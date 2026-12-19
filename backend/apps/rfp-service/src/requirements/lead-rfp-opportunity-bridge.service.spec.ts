import { LeadRfpOpportunityBridgeService } from './lead-rfp-opportunity-bridge.service';

describe('LeadRfpOpportunityBridgeService', () => {
  it('sets opportunityId on unlinked RFPS for the lead', async () => {
    const rfps = [
      { id: 'r1', leadId: 'l1', opportunityId: null },
      { id: 'r2', leadId: 'l1', opportunityId: 'OPP-2026-00001' },
    ];
    const repo = {
      find: jest.fn().mockResolvedValue(rfps),
      save: jest.fn(async (x) => x),
      findOne: jest.fn(),
    };
    const svc = new LeadRfpOpportunityBridgeService(repo as never);
    const n = await svc.attachOpportunityToLeadRfps('l1', 'opp-2026-00042');
    expect(n).toBe(1);
    expect(repo.save).toHaveBeenCalledWith(expect.objectContaining({ id: 'r1', opportunityId: 'OPP-2026-00042' }));
  });
});