import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm'; // mocked via jest-setup
import { Lead } from '../entities/lead.entity';
import { HistoryService } from '../history/history.service';
import { DocumentIntegration } from '../integrations/document.integration';
import { RfpIntegration } from '../integrations/rfp.integration';
import { LeadLifecycleService } from './lead-lifecycle.service';
import { LeadsService } from './leads.service';

describe('LeadsService', () => {
  let service: LeadsService;
  const leadRepo = {
    create: jest.fn(),
    save: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
    softRemove: jest.fn(),
  };
  const historyService = {
    record: jest.fn(),
  };
  const lifecycleService = {
    ensureDefaultStage: jest.fn(),
    moveToWorking: jest.fn(),
    assessNeed: jest.fn(),
    markQualifiedAfterApproval: jest.fn(),
  };
  const documentIntegration = { endLeadLinks: jest.fn() };
  const rfpIntegration = { attachOpportunityToLeadRfps: jest.fn().mockResolvedValue(undefined) };

  beforeEach(async () => {
    jest.resetAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        LeadsService,
        { provide: getRepositoryToken(Lead), useValue: leadRepo },
        { provide: HistoryService, useValue: historyService },
        { provide: LeadLifecycleService, useValue: lifecycleService },
        { provide: DocumentIntegration, useValue: documentIntegration },
        { provide: RfpIntegration, useValue: rfpIntegration },
      ],
    }).compile();
    service = module.get(LeadsService);
  });

  it('creates a lead and writes history', async () => {
    const dto = { firstName: 'Asha', company: 'Acme' };
    leadRepo.create.mockReturnValue(dto);
    leadRepo.save.mockResolvedValue({ id: 'lead-1', company: 'Acme' });
    historyService.record.mockResolvedValue({});
    const result = await service.create(dto, 'user-1');
    expect(result.id).toBe('lead-1');
    expect(historyService.record).toHaveBeenCalledWith(
      'lead-1',
      'LEAD_CREATED',
      null,
      expect.any(Object),
      'user-1',
    );
  });

  it('whoever creates the lead owns it, whatever owner was sent', async () => {
    leadRepo.create.mockImplementation((x) => x);
    leadRepo.save.mockImplementation(async (x) => ({ id: 'lead-1', ...x }));
    expect((await service.create({ firstName: 'Asha', company: 'Acme', ownerId: '4' }, '1')).ownerId).toBe('1');
  });

  it('never takes approval fields or Qualified from create / PATCH', async () => {
    leadRepo.create.mockImplementation((x) => x);
    leadRepo.save.mockImplementation(async (x) => ({ id: 'lead-1', ...x }));
    await service.create({ firstName: 'Asha', company: 'Acme', approvalStage: 'Approved', approved: true }, 'u1');
    expect(leadRepo.create).toHaveBeenCalledWith(expect.not.objectContaining({ approvalStage: 'Approved' }));
    await expect(service.create({ firstName: 'Asha', company: 'Acme', status: 'Qualified' })).rejects.toBeInstanceOf(BadRequestException);

    leadRepo.findOne.mockResolvedValue({ id: 'lead-1', status: 'Working', approvalStage: 'None' });
    await expect(service.update('lead-1', { status: 'Qualified' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('blocks status changes while approval is pending or after conversion', async () => {
    leadRepo.findOne.mockResolvedValue({ id: 'lead-1', status: 'Working', approvalStage: 'Pending' });
    await expect(service.update('lead-1', { status: 'Unqualified' })).rejects.toBeInstanceOf(BadRequestException);
    leadRepo.findOne.mockResolvedValue({ id: 'lead-1', status: 'Qualified', approvalStage: 'Approved', convertedOpportunityId: 'OPP-2026-00001' });
    await expect(service.update('lead-1', { status: 'Working' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('allows a detail edit that keeps the same status while pending', async () => {
    leadRepo.findOne.mockResolvedValue({ id: 'lead-1', status: 'Working', approvalStage: 'Pending' });
    leadRepo.save.mockImplementation(async (x) => x);
    await expect(service.update('lead-1', { status: 'Working', city: 'Pune' })).resolves.toMatchObject({ city: 'Pune' });
  });

  it('throws when lead missing', async () => {
    leadRepo.findOne.mockResolvedValue(null);
    await expect(service.findOne('00000000-0000-4000-8000-000000000001')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('lists leads ordered by createdAt', async () => {
    leadRepo.find.mockResolvedValue([]);
    await service.findAll();
    expect(leadRepo.find).toHaveBeenCalledWith(
      expect.objectContaining({ order: { createdAt: 'DESC' } }),
    );
  });

  it('soft deletes a lead', async () => {
    const lead = { id: 'lead-1', company: 'Acme' };
    leadRepo.findOne.mockResolvedValue(lead);
    await service.remove('lead-1', '7');
    expect(leadRepo.softRemove).toHaveBeenCalledWith(lead);
    expect(documentIntegration.endLeadLinks).toHaveBeenCalledWith('lead-1', '7');
  });
});