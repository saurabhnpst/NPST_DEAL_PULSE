import { BadRequestException } from '@nestjs/common';
import { Lead } from '../entities/lead.entity';
import { LeadLifecycleService } from './lead-lifecycle.service';

describe('LeadLifecycleService.moveToWorking', () => {
  const svc = new LeadLifecycleService({} as never);
  const lead = (p: Partial<Lead>) => ({ status: 'New', approvalStage: 'None', ...p }) as Lead;

  it('moves a new or nurturing lead to Working', () => {
    const l = lead({ status: 'Nurturing' });
    svc.moveToWorking(l);
    expect(l.status).toBe('Working');
  });

  it('refuses a converted / approved lead (would create a duplicate opportunity on re-approval)', () => {
    expect(() => svc.moveToWorking(lead({ status: 'Qualified', approvalStage: 'Approved', convertedOpportunityId: 'OPP-2026-00001' }))).toThrow(BadRequestException);
    expect(() => svc.moveToWorking(lead({ status: 'Qualified', approvalStage: 'Approved' }))).toThrow(BadRequestException);
  });

  it('refuses a lead that is pending approval', () => {
    expect(() => svc.moveToWorking(lead({ status: 'Working', approvalStage: 'Pending' }))).toThrow(BadRequestException);
  });
});

describe('LeadLifecycleService.assessNeed', () => {
  it('a need puts the lead in Pending without calling another service (the portal creates the one approval request)', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch');
    const l = { status: 'Working', approvalStage: 'None' } as Lead;
    await new LeadLifecycleService({} as never).assessNeed(l, true, {});
    expect(l).toMatchObject({ status: 'Working', approvalStage: 'Pending' });
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});
