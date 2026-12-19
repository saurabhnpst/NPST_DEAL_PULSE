import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { isOwningSalesOrAdmin } from '../../../../libs/common/src/auth/record-owner';
import type { IdentityRequest } from '../../../../libs/common/src/auth/require-internal-identity';
import { LeadsService } from './leads.service';

/**
 * Editing a lead: its owning Sales user or an admin. Reads the lead id from `:id` or `:leadId`.
 * Other DealPulse services (approval outcome, RFP products) check their own callers.
 */
@Injectable()
export class LeadOwnerGuard implements CanActivate {
  constructor(private readonly leads: LeadsService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<IdentityRequest & { params: Record<string, string | undefined> }>();
    const identity = req.dealpulseIdentity;
    if (!identity) throw new UnauthorizedException('Sign in to continue');
    if (identity.kind === 'service') return true;
    const id = req.params.id ?? req.params.leadId ?? '';
    if (!/^[0-9a-f-]{36}$/i.test(id)) return true; // the route answers 400
    const lead = await this.leads.findOne(id); // 404 when missing
    if (!isOwningSalesOrAdmin(identity, lead.ownerId)) {
      throw new ForbiddenException('Only the Sales user who owns this lead, or an admin, can edit it');
    }
    return true;
  }
}
