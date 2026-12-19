import { Injectable } from '@nestjs/common';
import { LookupService } from '../common/lookup.service';
import { ROLES, ServiceUser } from '../integrations/users.client';

/**
 * Who may change the product catalogue: users with the existing `admin` role
 * (Auth Service). P&L owners and Sales do not get catalogue rights from their roles.
 */
@Injectable()
export class CatalogueAccessService {
  constructor(private readonly lookup: LookupService) {}

  requireAdmin(actorUserId: number | undefined): Promise<ServiceUser> {
    return this.lookup.requireRole(actorUserId, ROLES.ADMIN, 'change the product catalogue');
  }
}
