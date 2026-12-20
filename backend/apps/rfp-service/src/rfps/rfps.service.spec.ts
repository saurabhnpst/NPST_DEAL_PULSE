import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Rfp } from '../entities/rfp.entity';
import { RfpDocumentService } from '../documents/rfp-document.service';
import { AiFieldReviewService } from '../information-extraction/ai-field-review.service';
import { RfpsService } from './rfps.service';

jest.mock('../../../../libs/common/src/auth/presales-user', () => ({ requirePresalesUser: jest.fn() }));
import { requirePresalesUser } from '../../../../libs/common/src/auth/presales-user';

describe('RfpsService', () => {
  let service: RfpsService;
  const rfpDocuments = {
    upsertAssociationFromRfp: jest.fn(),
    moveLeadLinks: jest.fn(),
    endLinksForDeletedRfp: jest.fn(),
  };
  const aiReview = { assertReviewed: jest.fn() };
  const repo = {
    create: jest.fn(),
    save: jest.fn(),
    findOne: jest.fn(),
    find: jest.fn(),
    softRemove: jest.fn(),
    createQueryBuilder: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RfpsService,
        { provide: getRepositoryToken(Rfp), useValue: repo },
        {
          provide: RfpDocumentService,
          useValue: rfpDocuments,
        },
        { provide: AiFieldReviewService, useValue: aiReview },
      ],
    }).compile();

    service = module.get(RfpsService);
    jest.clearAllMocks();
    aiReview.assertReviewed.mockReset().mockResolvedValue(undefined);
    rfpDocuments.upsertAssociationFromRfp.mockResolvedValue(undefined);
    rfpDocuments.moveLeadLinks.mockResolvedValue(undefined);
    rfpDocuments.endLinksForDeletedRfp.mockResolvedValue(undefined);
  });

  it('a synopsis is not submitted while AI-filled fields wait for Sales; a draft can still be saved', async () => {
    repo.findOne.mockImplementation(async () => ({ id: 'r1', synopsisStatus: 'Draft', presalesOwnerId: '3' }));
    repo.save.mockImplementation(async (row: unknown) => row);
    aiReview.assertReviewed.mockRejectedValue(new ConflictException('Accept or clear the AI-filled fields'));
    await expect(service.update('r1', { synopsisStatus: 'Submitted' })).rejects.toBeInstanceOf(ConflictException);
    expect(repo.save).not.toHaveBeenCalled();
    await expect(service.update('r1', { synopsisStatus: 'Draft', title: 'x' })).resolves.toMatchObject({ title: 'x' });
  });

  it('an accepted synopsis cannot be moved back to Draft / Submitted or relinked by PATCH', async () => {
    repo.findOne.mockResolvedValue({ id: 'r1', synopsisStatus: 'Accepted', opportunityId: 'OPP-2026-00009' });
    await expect(service.update('r1', { synopsisStatus: 'Draft' })).rejects.toBeInstanceOf(ConflictException);
    await expect(service.update('r1', { opportunityId: 'OPP-2026-00010' })).rejects.toBeInstanceOf(ConflictException);
  });

  it('Sales must name a Pre-Sales person to submit a synopsis; a draft needs none', async () => {
    const check = requirePresalesUser as jest.Mock;
    check.mockResolvedValue({ id: '3', name: 'P' });
    repo.save.mockImplementation(async (x: unknown) => x);
    repo.findOne.mockImplementation(async () => ({ id: 'r1', synopsisStatus: 'Draft' }));
    await expect(service.update('r1', { synopsisStatus: 'Submitted' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.update('r1', { synopsisStatus: 'Draft' })).resolves.toMatchObject({ synopsisStatus: 'Draft' });
    expect(check).not.toHaveBeenCalled();
    await expect(service.update('r1', { synopsisStatus: 'Submitted', presalesOwnerId: '3' })).resolves.toMatchObject({ synopsisStatus: 'Submitted' });
    expect(check).toHaveBeenCalledWith('rfp-service', '3');
    check.mockRejectedValueOnce(new BadRequestException('Choose a person from the Pre-Sales team'));
    await expect(service.update('r1', { synopsisStatus: 'Submitted', presalesOwnerId: '1' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('a submitted synopsis cannot lose its Pre-Sales person, and an accepted one changes it on the deal', async () => {
    repo.findOne.mockImplementation(async () => ({ id: 'r1', synopsisStatus: 'Submitted', presalesOwnerId: '3' }));
    await expect(service.update('r1', { presalesOwnerId: null as unknown as undefined })).rejects.toBeInstanceOf(BadRequestException);
    repo.findOne.mockImplementation(async () => ({ id: 'r1', synopsisStatus: 'Accepted', presalesOwnerId: '3' }));
    await expect(service.update('r1', { presalesOwnerId: '8' })).rejects.toBeInstanceOf(ConflictException);
  });

  it('creates an RFP with default status', async () => {
    repo.create.mockReturnValue({ title: 'Test RFP' });
    repo.save.mockResolvedValue({
      id: '00000000-0000-4000-8000-000000000001',
      title: 'Test RFP',
      status: 'Draft',
    });

    const result = await service.create({ title: 'Test RFP' });
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Test RFP', status: 'Draft' }),
    );
    expect(result.status).toBe('Draft');
  });

  it('whoever uploads the RFP owns it, and an edit never takes ownership over', async () => {
    repo.create.mockImplementation((x) => x);
    repo.save.mockImplementation(async (x) => ({ id: 'r1', ...x }));
    expect((await service.create({ title: 'T', ownerId: '4' }, undefined, '1')).ownerId).toBe('1');
    repo.findOne.mockResolvedValue({ id: 'r1', ownerId: '1' });
    expect((await service.update('r1', { ownerId: '4', title: 'New' })).ownerId).toBe('1');
  });

  it('throws when RFP is not found', async () => {
    repo.findOne.mockResolvedValue(null);
    await expect(
      service.findOne('00000000-0000-4000-8000-000000000099'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('soft-deletes an existing RFP', async () => {
    const rfp = {
      id: '00000000-0000-4000-8000-000000000001',
      title: 'To delete',
    };
    repo.findOne.mockResolvedValue(rfp);
    repo.softRemove.mockResolvedValue(rfp);

    await service.remove(rfp.id, undefined, '7');
    expect(repo.softRemove).toHaveBeenCalledWith(rfp);
    expect(rfpDocuments.endLinksForDeletedRfp).toHaveBeenCalledWith(rfp.id, undefined, '7');
  });

  it('moving an RFP to another lead moves its document links (old ones kept as history)', async () => {
    repo.findOne.mockResolvedValue({ id: 'r1', leadId: 'lead-old', documentId: 'd1' });
    repo.save.mockImplementation(async (x) => x);

    await service.update('r1', { leadId: 'lead-new' }, undefined, '7');

    expect(rfpDocuments.moveLeadLinks).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'r1', leadId: 'lead-new' }),
      'lead-old',
      undefined,
      '7',
    );
  });

  it('an update that keeps the lead does not touch lead links', async () => {
    repo.findOne.mockResolvedValue({ id: 'r1', leadId: 'lead-old' });
    repo.save.mockImplementation(async (x) => x);

    await service.update('r1', { title: 'Renamed' });

    expect(rfpDocuments.moveLeadLinks).not.toHaveBeenCalled();
  });

  it('a failed link move never fails the saved update', async () => {
    repo.findOne.mockResolvedValue({ id: 'r1', leadId: 'lead-old' });
    repo.save.mockImplementation(async (x) => x);
    rfpDocuments.moveLeadLinks.mockRejectedValue(new Error('down'));

    await expect(service.update('r1', { leadId: 'lead-new' })).resolves.toMatchObject({ leadId: 'lead-new' });
  });

  it('paginates list queries', async () => {
    const qb = {
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([[{ id: '1' }], 1]),
    };
    repo.createQueryBuilder.mockReturnValue(qb);

    const result = await service.findAll({ page: 1, limit: 10 });
    expect(result.meta.total).toBe(1);
    expect(result.data).toHaveLength(1);
  });
});