import {
  applyDecorators,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
  SetMetadata,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { IdentityRequest } from '../../../../libs/common/src/auth/require-internal-identity';
import { OpportunitiesService } from '../opportunities/opportunities.service';
import { DealForRoles, isRfpDeal, OpportunityAction, refusalMessage, rolesFor } from './opportunity-roles';

type DealRequest = IdentityRequest & { params?: Record<string, string>; body?: unknown };

const ACTION_KEY = 'dealpulse:opportunity-action';

/** Limits a route to the roles in `rolesFor(action)`, using the signed identity from the gateway. */
export const OpportunityRole = (action: OpportunityAction) =>
  applyDecorators(SetMetadata(ACTION_KEY, action), UseGuards(OpportunityRoleGuard));

@Injectable()
export class OpportunityRoleGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly opportunities: OpportunitiesService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const action = this.reflector.get<OpportunityAction | undefined>(ACTION_KEY, context.getHandler());
    if (!action) return true;
    const req = context.switchToHttp().getRequest<DealRequest>();
    const identity = req.dealpulseIdentity;
    if (!identity) throw new UnauthorizedException('Sign in to continue');
    if (identity.kind === 'service') return true;
    const deal = action === 'edit' ? await this.findDeal(req.params?.id) : undefined;
    if (action === 'edit' && !deal) return true; // the handler answers 404
    const allowed = rolesFor(action, deal ?? undefined);
    if (!(identity.roles ?? []).some((r) => allowed.includes(r.toLowerCase()))) {
      throw new ForbiddenException(refusalMessage(action, allowed, deal ?? undefined));
    }
    if (deal) this.assertPresalesTagKept(req.body, deal, identity.roles ?? []);
    return true;
  }

  /** The Pre-Sales person is Sales' choice, made through `contributors/presales-owner`; a normal edit may not change it. */
  private assertPresalesTagKept(body: unknown, deal: DealForRoles, roles: string[]): void {
    const sent = (body ?? {}) as { presalesUserId?: unknown; presalesName?: unknown };
    const changed = (next: unknown, now: string | null | undefined) => next !== undefined && String(next ?? '') !== String(now ?? '');
    const person = changed(sent.presalesUserId, deal.presalesUserId);
    const sales = roles.some((r) => r.toLowerCase() === 'sales');
    const name = changed(sent.presalesName, deal.presalesName) && (isRfpDeal(deal) || !sales);
    if (person || name) {
      throw new ForbiddenException('Only Sales can change the Pre-Sales person, with "Change Pre-Sales person" on the deal');
    }
  }

  /** The deal's stage and RFP flag; null when it does not exist (the handler then answers 404). */
  private async findDeal(id: string | undefined): Promise<DealForRoles | null> {
    if (!id) return null;
    try {
      const deal = await this.opportunities.findOne(id);
      return { stage: deal.stage, presalesUserId: deal.presalesUserId ?? null, presalesName: deal.presalesName ?? null, tender: deal.tender ?? null };
    } catch (err) {
      if (err instanceof NotFoundException) return null;
      throw err;
    }
  }
}
