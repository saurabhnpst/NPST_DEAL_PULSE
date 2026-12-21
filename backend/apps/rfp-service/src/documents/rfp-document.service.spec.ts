import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import {
  DocumentForbiddenError,
  DocumentNotFoundError,
  InvalidPdfError,
  RfpDocumentAccessDeniedError,
} from '../common/exceptions/document.errors';
import { DocumentServiceClient } from '../clients/document-service.client';
import { RfpDocumentAssociation } from '../entities/rfp-document-association.entity';
import { Rfp } from '../entities/rfp.entity';
import { RfpDocumentService } from './rfp-document.service';

const PDF_BYTES = Buffer.from('%PDF-1.4 sample');

describe('RfpDocumentService', () => {
  let service: RfpDocumentService;
  const rfpRepo = {
    findOne: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
  };
  const associationRepo = {
    findOne: jest.fn(),
    find: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
  };
  const documentClient = {
    downloadDocument: jest.fn(),
    getDocumentMetadata: jest.fn(),
    createDocumentLink: jest.fn(),
    endEntityLinks: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RfpDocumentService,
        { provide: getRepositoryToken(Rfp), useValue: rfpRepo },
        {
          provide: getRepositoryToken(RfpDocumentAssociation),
          useValue: associationRepo,
        },
        { provide: DocumentServiceClient, useValue: documentClient },
      ],
    }).compile();

    service = module.get(RfpDocumentService);
    jest.clearAllMocks();
  });

  it('downloads when RFP stores the document id', async () => {
    rfpRepo.findOne.mockResolvedValue({
      id: 'aaaa0001-0000-4000-8000-000000000001',
      documentId: 'bbbb0001-0000-4000-8000-000000000001',
    });
    associationRepo.findOne.mockResolvedValue(null);
    documentClient.downloadDocument.mockResolvedValue({
      data: PDF_BYTES,
      fileName: 'document.pdf',
      mimeType: 'application/pdf',
    });

    const result = await service.downloadForRfp(
      'aaaa0001-0000-4000-8000-000000000001',
      'bbbb0001-0000-4000-8000-000000000001',
    );
    expect(result.data.equals(PDF_BYTES)).toBe(true);
  });

  it('downloads when association table contains the link', async () => {
    rfpRepo.findOne.mockResolvedValue({
      id: 'aaaa0001-0000-4000-8000-000000000001',
      documentId: undefined,
    });
    associationRepo.findOne.mockResolvedValue({
      rfpId: 'aaaa0001-0000-4000-8000-000000000001',
      documentId: 'bbbb0001-0000-4000-8000-000000000001',
    });
    documentClient.downloadDocument.mockResolvedValue({
      data: PDF_BYTES,
      fileName: 'document.pdf',
      mimeType: 'application/pdf',
    });

    await expect(
      service.downloadForRfp(
        'aaaa0001-0000-4000-8000-000000000001',
        'bbbb0001-0000-4000-8000-000000000001',
      ),
    ).resolves.toBeDefined();
  });

  it('rejects unauthorized document download for unrelated documents', async () => {
    rfpRepo.findOne.mockResolvedValue({
      id: 'aaaa0001-0000-4000-8000-000000000001',
      documentId: 'other-doc',
    });
    associationRepo.findOne.mockResolvedValue(null);

    await expect(
      service.downloadForRfp(
        'aaaa0001-0000-4000-8000-000000000001',
        'bbbb0001-0000-4000-8000-000000000001',
      ),
    ).rejects.toBeInstanceOf(RfpDocumentAccessDeniedError);
  });

  it('throws when the RFP is missing', async () => {
    rfpRepo.findOne.mockResolvedValue(null);
    await expect(
      service.downloadForRfp(
        'aaaa0001-0000-4000-8000-000000000001',
        'bbbb0001-0000-4000-8000-000000000001',
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects invalid PDF bytes', async () => {
    rfpRepo.findOne.mockResolvedValue({
      id: 'aaaa0001-0000-4000-8000-000000000001',
      documentId: 'bbbb0001-0000-4000-8000-000000000001',
    });
    associationRepo.findOne.mockResolvedValue(null);
    documentClient.downloadDocument.mockResolvedValue({
      data: Buffer.from('not-a-pdf'),
      fileName: 'bad.bin',
      mimeType: 'application/octet-stream',
    });

    await expect(
      service.downloadForRfp(
        'aaaa0001-0000-4000-8000-000000000001',
        'bbbb0001-0000-4000-8000-000000000001',
      ),
    ).rejects.toBeInstanceOf(InvalidPdfError);
  });

  it('propagates document service failures', async () => {
    rfpRepo.findOne.mockResolvedValue({
      id: 'aaaa0001-0000-4000-8000-000000000001',
      documentId: 'bbbb0001-0000-4000-8000-000000000001',
    });
    associationRepo.findOne.mockResolvedValue(null);
    documentClient.downloadDocument.mockRejectedValue(
      new DocumentNotFoundError('bbbb0001-0000-4000-8000-000000000001'),
    );

    await expect(
      service.downloadForRfp(
        'aaaa0001-0000-4000-8000-000000000001',
        'bbbb0001-0000-4000-8000-000000000001',
      ),
    ).rejects.toBeInstanceOf(DocumentNotFoundError);
  });

  it('creates an association with lead id', async () => {
    const rfp = {
      id: 'aaaa0001-0000-4000-8000-000000000001',
      leadId: 'cccc0001-0000-4000-8000-000000000001',
      documentId: 'bbbb0001-0000-4000-8000-000000000001',
    } as Rfp;

    documentClient.getDocumentMetadata.mockResolvedValue({
      id: 'bbbb0001-0000-4000-8000-000000000001',
      fileName: 'RFP.pdf',
      documentType: 'rfp',
      uploadedAt: '2026-02-01T00:00:00.000Z',
    });
    associationRepo.findOne.mockResolvedValue(null);
    associationRepo.create.mockImplementation((value) => value);
    associationRepo.save.mockImplementation(async (value) => ({
      id: 'dddd0001-0000-4000-8000-000000000001',
      ...value,
    }));
    documentClient.createDocumentLink.mockResolvedValue(undefined);

    const association = await service.syncAssociationForRfp(
      rfp,
      'bbbb0001-0000-4000-8000-000000000001',
    );

    expect(association.leadId).toBe(rfp.leadId);
    expect(documentClient.createDocumentLink).toHaveBeenCalledTimes(2);
    expect(documentClient.createDocumentLink).toHaveBeenCalledWith(
      'bbbb0001-0000-4000-8000-000000000001',
      { entityType: 'rfp', entityId: rfp.id },
      undefined,
    );
    expect(documentClient.createDocumentLink).toHaveBeenCalledWith(
      'bbbb0001-0000-4000-8000-000000000001',
      { entityType: 'lead', entityId: rfp.leadId },
      undefined,
    );
  });

  it('links the document back to the RFP even when the RFP has no lead', async () => {
    const rfp = {
      id: 'aaaa0001-0000-4000-8000-000000000001',
      documentId: 'bbbb0001-0000-4000-8000-000000000001',
    } as Rfp;
    documentClient.getDocumentMetadata.mockResolvedValue({
      id: 'bbbb0001-0000-4000-8000-000000000001',
      fileName: 'RFP.pdf',
    });
    associationRepo.findOne.mockResolvedValue(null);
    associationRepo.create.mockImplementation((value) => value);
    associationRepo.save.mockImplementation(async (value) => value);
    documentClient.createDocumentLink.mockResolvedValue(undefined);

    await service.syncAssociationForRfp(rfp, 'bbbb0001-0000-4000-8000-000000000001');

    expect(documentClient.createDocumentLink).toHaveBeenCalledTimes(1);
    expect(documentClient.createDocumentLink).toHaveBeenCalledWith(
      'bbbb0001-0000-4000-8000-000000000001',
      { entityType: 'rfp', entityId: rfp.id },
      undefined,
    );
  });

  it('keeps the local association when the remote link fails', async () => {
    const rfp = {
      id: 'aaaa0001-0000-4000-8000-000000000001',
      leadId: 'cccc0001-0000-4000-8000-000000000001',
      documentId: 'bbbb0001-0000-4000-8000-000000000001',
    } as Rfp;
    documentClient.getDocumentMetadata.mockResolvedValue({
      id: 'bbbb0001-0000-4000-8000-000000000001',
      fileName: 'RFP.pdf',
    });
    associationRepo.findOne.mockResolvedValue(null);
    associationRepo.create.mockImplementation((value) => value);
    associationRepo.save.mockImplementation(async (value) => value);
    documentClient.createDocumentLink.mockRejectedValue(new Error('down'));

    const association = await service.syncAssociationForRfp(
      rfp,
      'bbbb0001-0000-4000-8000-000000000001',
    );

    expect(association.rfpId).toBe(rfp.id);
    expect(documentClient.createDocumentLink).toHaveBeenCalledTimes(2);
  });

  it('maps permission failures from metadata calls', async () => {
    const rfp = {
      id: 'aaaa0001-0000-4000-8000-000000000001',
      leadId: 'cccc0001-0000-4000-8000-000000000001',
    } as Rfp;
    documentClient.getDocumentMetadata.mockRejectedValue(
      new DocumentForbiddenError(),
    );

    await expect(
      service.syncAssociationForRfp(
        rfp,
        'bbbb0001-0000-4000-8000-000000000001',
      ),
    ).rejects.toBeInstanceOf(DocumentForbiddenError);
  });

  describe('document link lifecycle', () => {
    const RFP_ID = 'aaaa0001-0000-4000-8000-000000000001';
    const DOC_INITIAL = 'bbbb0001-0000-4000-8000-000000000001';
    const DOC_AMENDMENT = 'bbbb0002-0000-4000-8000-000000000002';
    const OLD_LEAD = 'cccc0001-0000-4000-8000-000000000001';
    const NEW_LEAD = 'cccc0002-0000-4000-8000-000000000002';

    beforeEach(() => {
      associationRepo.find.mockResolvedValue([
        { documentId: DOC_INITIAL },
        { documentId: DOC_AMENDMENT },
      ]);
      documentClient.createDocumentLink.mockResolvedValue(undefined);
      documentClient.endEntityLinks.mockResolvedValue(1);
    });

    it('moving the RFP ends the old lead RFP links and links the new lead, for every document', async () => {
      const rfp = { id: RFP_ID, leadId: NEW_LEAD, documentId: DOC_INITIAL } as Rfp;

      await service.moveLeadLinks(rfp, OLD_LEAD, undefined, '7');

      for (const documentId of [DOC_INITIAL, DOC_AMENDMENT]) {
        expect(documentClient.endEntityLinks).toHaveBeenCalledWith(
          {
            entityType: 'lead',
            entityId: OLD_LEAD,
            documentId,
            relationshipType: 'RFP',
            reason: 'RFP_MOVED_TO_OTHER_LEAD',
          },
          undefined,
          '7',
        );
        expect(documentClient.createDocumentLink).toHaveBeenCalledWith(
          documentId,
          { entityType: 'lead', entityId: NEW_LEAD },
          undefined,
        );
      }
    });

    it('unlinking the lead only ends the old links', async () => {
      const rfp = { id: RFP_ID, documentId: DOC_INITIAL } as Rfp;

      await service.moveLeadLinks(rfp, OLD_LEAD);

      expect(documentClient.endEntityLinks).toHaveBeenCalledTimes(2);
      expect(documentClient.createDocumentLink).not.toHaveBeenCalled();
    });

    it('a deleted RFP ends its RFP links with a reason', async () => {
      await service.endLinksForDeletedRfp(RFP_ID, undefined, '7');

      expect(documentClient.endEntityLinks).toHaveBeenCalledWith(
        { entityType: 'rfp', entityId: RFP_ID, reason: 'RFP_DELETED' },
        undefined,
        '7',
      );
    });

    it('ending links never throws when Document Service is down', async () => {
      documentClient.endEntityLinks.mockRejectedValue(new Error('down'));

      await expect(service.endLinksForDeletedRfp(RFP_ID)).resolves.toBeUndefined();
    });

    it('links every document of an accepted RFP to its opportunity', async () => {
      const rfp = { id: RFP_ID, documentId: DOC_INITIAL, opportunityId: 'OPP-2026-00042' } as Rfp;

      await service.linkDocumentsToOpportunity(rfp);

      expect(documentClient.createDocumentLink).toHaveBeenCalledTimes(2);
      expect(documentClient.createDocumentLink).toHaveBeenCalledWith(
        DOC_AMENDMENT,
        { entityType: 'opportunity', entityId: 'OPP-2026-00042' },
        undefined,
      );
    });

    it('does nothing for an RFP without an opportunity', async () => {
      await service.linkDocumentsToOpportunity({ id: RFP_ID, documentId: DOC_INITIAL } as Rfp);

      expect(documentClient.createDocumentLink).not.toHaveBeenCalled();
    });

    it('a document added after acceptance is also linked to the opportunity', async () => {
      const rfp = { id: RFP_ID, documentId: DOC_AMENDMENT, opportunityId: 'OPP-2026-00042' } as Rfp;
      documentClient.getDocumentMetadata.mockResolvedValue({ id: DOC_AMENDMENT, fileName: 'amendment.pdf' });
      associationRepo.findOne.mockResolvedValue(null);
      associationRepo.create.mockImplementation((value) => value);
      associationRepo.save.mockImplementation(async (value) => value);

      await service.syncAssociationForRfp(rfp, DOC_AMENDMENT);

      expect(documentClient.createDocumentLink).toHaveBeenCalledWith(
        DOC_AMENDMENT,
        { entityType: 'opportunity', entityId: 'OPP-2026-00042' },
        undefined,
      );
    });
  });
});
