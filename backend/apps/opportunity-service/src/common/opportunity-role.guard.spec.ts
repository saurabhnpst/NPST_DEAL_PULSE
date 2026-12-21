import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { OpportunitiesService } from '../opportunities/opportunities.service';
import { OpportunityRoleGuard } from './opportunity-role.guard';

describe('OpportunityRoleGuard: the Pre-Sales person', () => {
  const deal = { stage: 'Qualification', presalesUserId: '3', presalesName: 'P', tender: 'RFP' };
  const check = (role: string, body: unknown, over: Partial<typeof deal> | { presalesUserId: null } = {}, kind = 'user') => {
    const reflector = { get: () => 'edit' } as unknown as Reflector;
    const deals = { findOne: async () => ({ ...deal, ...over }) } as unknown as OpportunitiesService;
    const req = { dealpulseIdentity: { kind, sub: '1', roles: [role] }, params: { id: '9' }, body };
    const context = { getHandler: () => null, switchToHttp: () => ({ getRequest: () => req }) } as unknown as ExecutionContext;
    return new OpportunityRoleGuard(reflector, deals).canActivate(context);
  };

  it('Pre-Sales edits the deal but not its Pre-Sales person', async () => {
    await expect(check('presales', { notes: 'x', presalesUserId: 3, presalesName: 'P' })).resolves.toBe(true);
    await expect(check('presales', { presalesUserId: 8 })).rejects.toBeInstanceOf(ForbiddenException);
    await expect(check('presales', { presalesUserId: null })).rejects.toBeInstanceOf(ForbiddenException);
    await expect(check('presales', { presalesName: 'Other' })).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('Sales uses the dedicated action, and may fill the contact name on a non-RFP deal', async () => {
    const nonRfp = { tender: 'Non RFP', presalesUserId: null };
    await expect(check('sales', { presalesUserId: 3 }, nonRfp)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(check('sales', { presalesName: 'Other' }, nonRfp)).resolves.toBe(true);
  });

  it('other DealPulse services (an accepted support request) pass', async () => {
    await expect(check('', { presalesUserId: 8 }, {}, 'service')).resolves.toBe(true);
  });
});
