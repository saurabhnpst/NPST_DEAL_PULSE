import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';

import { Document as DocumentEntity } from '../entities/document.entity';
import { DocumentAttachment } from '../entities/document-attachment.entity';
import { AttachDocumentDto } from '../dto/attach-document.dto';
import {
  DEFAULT_LINK_END_REASON,
  EndEntityLinksDto,
} from '../dto/end-entity-links.dto';

export interface EndLinkContext {
  readonly reason?: string;
  readonly endedBy?: string;
}

export interface EndEntityLinksResult {
  readonly entityType: string;
  readonly entityId: string;
  readonly endedCount: number;
}

/**
 * Owns document ↔ entity links. A link is never hard-deleted: ending it keeps
 * the row with endedAt / endedBy / endReason so the history stays on record.
 */
@Injectable()
export class AttachmentsService {
  constructor(
    @InjectRepository(DocumentEntity)
    private readonly documentRepository: Repository<DocumentEntity>,
    @InjectRepository(DocumentAttachment)
    private readonly attachmentRepository: Repository<DocumentAttachment>,
  ) {}

  async attach(documentId: string, dto: AttachDocumentDto) {
    await this.assertDocumentExists(documentId);
    const relationshipType = dto.relationshipType ?? 'ATTACHMENT';
    const existing = await this.attachmentRepository.findOne({
      where: {
        documentId,
        entityType: dto.entityType,
        entityId: dto.entityId,
        relationshipType,
        endedAt: IsNull(),
      },
    });
    if (existing) {
      throw new ConflictException('Document is already attached to this entity');
    }

    const attachment = this.attachmentRepository.create({
      documentId,
      entityType: dto.entityType,
      entityId: dto.entityId,
      relationshipType,
    });
    const saved = await this.attachmentRepository.save(attachment);
    return {
      message: 'Document attached successfully',
      attachment: saved,
    };
  }

  async getAttachment(documentId: string, attachmentId: string): Promise<DocumentAttachment> {
    const attachment = await this.attachmentRepository.findOne({
      where: { id: attachmentId, documentId },
    });
    if (!attachment) {
      throw new NotFoundException('Attachment not found');
    }
    return attachment;
  }

  /** Ends one link (soft delete). Ending an already-ended link is a no-op. */
  async detach(documentId: string, attachmentId: string, context: EndLinkContext = {}) {
    const attachment = await this.getAttachment(documentId, attachmentId);
    if (!attachment.endedAt) {
      await this.attachmentRepository.update(attachment.id, this.endValues(context));
    }
    return {
      message: 'Document detached successfully',
      attachmentId,
      documentId,
    };
  }

  /** Ends every active link of an entity (optionally only for one document). Idempotent. */
  async endLinksForEntity(
    dto: EndEntityLinksDto,
    endedBy?: string,
  ): Promise<EndEntityLinksResult> {
    const result = await this.attachmentRepository.update(
      {
        entityType: dto.entityType,
        entityId: dto.entityId,
        endedAt: IsNull(),
        ...(dto.documentId ? { documentId: dto.documentId } : {}),
        ...(dto.relationshipType ? { relationshipType: dto.relationshipType } : {}),
      },
      this.endValues({ reason: dto.reason, endedBy }),
    );
    return {
      entityType: dto.entityType,
      entityId: dto.entityId,
      endedCount: result.affected ?? 0,
    };
  }

  /** Active links by default; `includeEnded` also returns ended links (history). */
  async listDocumentAttachments(documentId: string, includeEnded = false) {
    await this.assertDocumentExists(documentId);
    return this.attachmentRepository.find({
      where: includeEnded ? { documentId } : { documentId, endedAt: IsNull() },
      order: { createdAt: 'DESC' },
    });
  }

  private endValues(context: EndLinkContext): Partial<DocumentAttachment> {
    return {
      endedAt: new Date(),
      endedBy: context.endedBy?.trim().slice(0, 100) || null,
      endReason: context.reason ?? DEFAULT_LINK_END_REASON,
    };
  }

  private async assertDocumentExists(documentId: string): Promise<void> {
    const document = await this.documentRepository.findOne({
      where: { id: documentId },
    });
    if (!document) {
      throw new NotFoundException('Document not found');
    }
  }
}
