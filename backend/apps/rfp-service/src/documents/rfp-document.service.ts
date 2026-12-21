import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  DocumentEndLinksPayload,
  DocumentEntityLinkPayload,
  DocumentRequestAuth,
  DocumentServiceClient,
  DownloadedDocument,
} from '../clients/document-service.client';
import {
  InvalidPdfError,
  RfpDocumentAccessDeniedError,
} from '../common/exceptions/document.errors';
import { RfpDocumentAssociation } from '../entities/rfp-document-association.entity';
import { Rfp } from '../entities/rfp.entity';

const PDF_MAGIC = Buffer.from('%PDF-');

/** Relationship type the RFP flow uses for every link it creates in Document Service. */
const RFP_RELATIONSHIP = 'RFP';
/** Reason codes stored on ended links in Document Service. */
const REASON_MOVED = 'RFP_MOVED_TO_OTHER_LEAD';
const REASON_RFP_DELETED = 'RFP_DELETED';

export interface RfpDownloadResult extends DownloadedDocument {}

@Injectable()
export class RfpDocumentService {
  private readonly logger = new Logger(RfpDocumentService.name);

  constructor(
    @InjectRepository(Rfp)
    private readonly rfpRepo: Repository<Rfp>,
    @InjectRepository(RfpDocumentAssociation)
    private readonly associationRepo: Repository<RfpDocumentAssociation>,
    private readonly documentServiceClient: DocumentServiceClient,
  ) {}

  async downloadForRfp(
    rfpId: string,
    documentId: string,
    auth?: DocumentRequestAuth,
  ): Promise<RfpDownloadResult> {
    this.logger.log(
      `Document retrieval initiated rfpId=${rfpId} documentId=${documentId}`,
    );

    await this.assertRfpDocumentAccess(rfpId, documentId);

    const downloaded = await this.documentServiceClient.downloadDocument(
      documentId,
      auth,
    );
    this.assertValidPdf(downloaded.data);

    this.logger.log(
      `Document retrieval successful rfpId=${rfpId} documentId=${documentId} bytes=${downloaded.data.length}`,
    );

    return downloaded;
  }

  async syncAssociationForRfp(
    rfp: Rfp,
    documentId: string,
    auth?: DocumentRequestAuth,
  ): Promise<RfpDocumentAssociation> {
    const metadata = await this.documentServiceClient.getDocumentMetadata(
      documentId,
      auth,
    );

    const association = await this.upsertAssociation(rfp, metadata);
    await this.linkToRfpEntities(rfp, documentId, auth);

    this.logger.log(
      `Document association created rfpId=${rfp.id} documentId=${documentId} leadId=${rfp.leadId ?? 'n/a'}`,
    );

    return association;
  }

  async upsertAssociationFromRfp(
    rfp: Rfp,
    auth?: DocumentRequestAuth,
  ): Promise<RfpDocumentAssociation | undefined> {
    if (!rfp.documentId) {
      return undefined;
    }
    return this.syncAssociationForRfp(rfp, rfp.documentId, auth);
  }

  /**
   * The RFP moved from `previousLeadId` to its current lead: end the old lead's
   * RFP links (kept as history in Document Service) and link the new lead, for
   * every document of the RFP (initial and amendments).
   */
  async moveLeadLinks(
    rfp: Rfp,
    previousLeadId: string,
    auth?: DocumentRequestAuth,
    actorId?: string,
  ): Promise<void> {
    for (const documentId of await this.documentIdsOf(rfp)) {
      await this.endRemoteLinks(
        { entityType: 'lead', entityId: previousLeadId, documentId, relationshipType: RFP_RELATIONSHIP, reason: REASON_MOVED },
        auth,
        actorId,
      );
      if (rfp.leadId) {
        await this.syncRemoteLink(documentId, { entityType: 'lead', entityId: rfp.leadId }, auth);
      }
    }
  }

  /** Links every document of an accepted RFP to its opportunity (idempotent; safe to re-run). */
  async linkDocumentsToOpportunity(rfp: Rfp, auth?: DocumentRequestAuth): Promise<void> {
    if (!rfp.opportunityId) return;
    for (const documentId of await this.documentIdsOf(rfp)) {
      await this.syncRemoteLink(documentId, { entityType: 'opportunity', entityId: rfp.opportunityId }, auth);
    }
  }

  /** The RFP was soft-deleted: end its RFP links in Document Service (kept there as history). */
  async endLinksForDeletedRfp(rfpId: string, auth?: DocumentRequestAuth, actorId?: string): Promise<void> {
    await this.endRemoteLinks({ entityType: 'rfp', entityId: rfpId, reason: REASON_RFP_DELETED }, auth, actorId);
  }

  async assertDocumentLinkedToRfp(
    rfpId: string,
    documentId: string,
  ): Promise<Rfp> {
    return this.assertRfpDocumentAccess(rfpId, documentId);
  }

  private async assertRfpDocumentAccess(
    rfpId: string,
    documentId: string,
  ): Promise<Rfp> {
    const rfp = await this.rfpRepo.findOne({ where: { id: rfpId } });
    if (!rfp) {
      throw new NotFoundException(`RFP ${rfpId} not found`);
    }

    const association = await this.associationRepo.findOne({
      where: { rfpId, documentId },
    });

    const linkedOnRfp = rfp.documentId === documentId;
    if (!association && !linkedOnRfp) {
      this.logger.warn(
        `Document access denied rfpId=${rfpId} documentId=${documentId}`,
      );
      throw new RfpDocumentAccessDeniedError(rfpId, documentId);
    }

    return rfp;
  }

  private async upsertAssociation(
    rfp: Rfp,
    metadata: {
      id: string;
      fileName?: string;
      documentType?: string;
      uploadedAt?: string;
    },
  ): Promise<RfpDocumentAssociation> {
    let association = await this.associationRepo.findOne({
      where: { rfpId: rfp.id, documentId: metadata.id },
    });

    const uploadedAt = metadata.uploadedAt
      ? new Date(metadata.uploadedAt)
      : undefined;

    if (!association) {
      association = this.associationRepo.create({
        rfpId: rfp.id,
        documentId: metadata.id,
        leadId: rfp.leadId,
        documentName: metadata.fileName,
        documentType: metadata.documentType,
        uploadedAt,
      });
    } else {
      association.leadId = rfp.leadId ?? association.leadId;
      association.documentName = metadata.fileName ?? association.documentName;
      association.documentType =
        metadata.documentType ?? association.documentType;
      association.uploadedAt = uploadedAt ?? association.uploadedAt;
    }

    return this.associationRepo.save(association);
  }

  /**
   * Mirrors the link into Document Service `document_attachments` so the
   * document side can answer "which RFP / lead is this file for?".
   * Idempotent: Document Service returns 409 for an existing link, which the
   * client treats as success. Failure is logged and never blocks the RFP flow.
   */
  private async syncRemoteLink(
    documentId: string,
    link: DocumentEntityLinkPayload,
    auth?: DocumentRequestAuth,
  ): Promise<void> {
    try {
      await this.documentServiceClient.createDocumentLink(documentId, link, auth);
    } catch {
      this.logger.warn(
        `Remote ${link.entityType} link sync failed documentId=${documentId} entityId=${link.entityId}`,
      );
    }
  }

  /** Links one document to the RFP and, when set, to its lead and opportunity. */
  private async linkToRfpEntities(
    rfp: Rfp,
    documentId: string,
    auth?: DocumentRequestAuth,
  ): Promise<void> {
    await this.syncRemoteLink(documentId, { entityType: 'rfp', entityId: rfp.id }, auth);
    if (rfp.leadId) {
      await this.syncRemoteLink(documentId, { entityType: 'lead', entityId: rfp.leadId }, auth);
    }
    if (rfp.opportunityId) {
      await this.syncRemoteLink(documentId, { entityType: 'opportunity', entityId: rfp.opportunityId }, auth);
    }
  }

  /** Ends links in Document Service; failure is logged and never blocks the RFP flow. */
  private async endRemoteLinks(
    payload: DocumentEndLinksPayload,
    auth?: DocumentRequestAuth,
    actorId?: string,
  ): Promise<void> {
    try {
      await this.documentServiceClient.endEntityLinks(payload, auth, actorId);
    } catch {
      this.logger.warn(
        `Ending ${payload.entityType} links failed entityId=${payload.entityId} reason=${payload.reason}`,
      );
    }
  }

  /** Every document of the RFP: all associations plus the current main document. */
  private async documentIdsOf(rfp: Rfp): Promise<string[]> {
    const associations = await this.associationRepo.find({
      where: { rfpId: rfp.id },
      select: ['documentId'],
    });
    const ids = new Set(associations.map((row) => row.documentId));
    if (rfp.documentId) ids.add(rfp.documentId);
    return [...ids];
  }

  private assertValidPdf(buffer: Buffer): void {
    if (buffer.length < PDF_MAGIC.length) {
      throw new InvalidPdfError();
    }
    if (!buffer.subarray(0, PDF_MAGIC.length).equals(PDF_MAGIC)) {
      throw new InvalidPdfError();
    }
  }
}