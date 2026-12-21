import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { ApplyFinalSelectionsService } from './apply-final-selections.service';

describe('Applying RFP products to a lead: its owner only', () => {
  const rfpRepo = { findOne: jest.fn(), save: jest.fn() };
  const leads = { getLead: jest.fn(), patchLead: jest.fn() };
  const review = { finalSelections: jest.fn().mockResolvedValue([{ productName: 'UPI', modules: [] }]) };
  const service = new ApplyFinalSelectionsService(rfpRepo as never, review as never, {} as never, leads as never, {} as never);

  beforeEach(() => {
    jest.clearAllMocks();
    rfpRepo.findOne.mockResolvedValue({ id: 'r1', leadId: 'l1' });
    leads.getLead.mockResolvedValue({ id: 'l1', ownerId: '1' });
  });

  it('the owner can', async () => {
    await service.applyAsLeadOwner('r1', '1');
    expect(leads.patchLead).toHaveBeenCalledWith('l1', expect.objectContaining({ productTsp: 'UPI' }), '1');
  });

  it.each([['another Sales user', '4', '1'], ['an unknown caller', undefined, '1'], ['anyone, when the lead has no owner', '1', null]])(
    '%s cannot, and nothing changes',
    async (_name, actor, ownerId) => {
      leads.getLead.mockResolvedValue({ id: 'l1', ownerId });
      await expect(service.applyAsLeadOwner('r1', actor)).rejects.toBeInstanceOf(ForbiddenException);
      expect(rfpRepo.save).not.toHaveBeenCalled();
      expect(leads.patchLead).not.toHaveBeenCalled();
    },
  );

  it('Pre-Sales accepting the synopsis still updates the lead', async () => {
    await service.apply('r1', '3');
    expect(leads.patchLead).toHaveBeenCalled();
  });

  it('a missing RFP is 404', async () => {
    rfpRepo.findOne.mockResolvedValue(null);
    await expect(service.applyAsLeadOwner('r1', '1')).rejects.toBeInstanceOf(NotFoundException);
  });
});
