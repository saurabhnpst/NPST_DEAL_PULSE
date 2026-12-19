import { Injectable } from '@nestjs/common';
import { SalesManagerGuard } from './sales-manager.guard';

/**
 * Same signed-in-session check as SalesManagerGuard, for the other two business
 * roles. Role names are the Auth Service ones (`pl_head`, `presales`).
 */

/** P&L decision (Proceed / Reject). */
@Injectable()
export class PnlHeadGuard extends SalesManagerGuard {
  protected readonly actorLabel: string = 'the P&L Head';

  protected allowedRoles(): string[] {
    return ['pl_head'];
  }
}

/**
 * Closing a deal (Closed Won / Closed Lost / No Bid): the `sales` role only, as decided on 2026-12-18.
 * Fixed role list: unlike SalesManagerGuard it does not widen with SALES_MANAGER_ROLES.
 */
@Injectable()
export class SalesGuard extends SalesManagerGuard {
  protected readonly actorLabel: string = 'Sales';

  protected allowedRoles(): string[] {
    return ['sales'];
  }
}

/** Pre-Sales / Solution decision on an RFP synopsis (accept / return). */
@Injectable()
export class PresalesGuard extends SalesManagerGuard {
  protected readonly actorLabel: string = 'Pre-Sales / Solution';

  protected allowedRoles(): string[] {
    return ['presales'];
  }
}
