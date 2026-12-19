import { ForbiddenException, Injectable, Logger, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { InternalIdentity, serviceAuthHeaders } from '../../../../libs/common/src/auth/internal-identity';
import { isOwningSalesOrAdmin } from '../../../../libs/common/src/auth/record-owner';

const TIMEOUT_MS = 5_000;

/** Where each kind of linked record lives, and its owner field. Other kinds have no owner here: admins only. */
const OWNER_SOURCES: Record<string, { envKey: string; fallback: string; path: string; field: string } | undefined> = {
  LEAD: { envKey: 'LEAD_SERVICE_URL', fallback: 'http://localhost:3002', path: 'leads', field: 'ownerId' },
  RFP: { envKey: 'RFP_SERVICE_URL', fallback: 'http://localhost:3004', path: 'rfps', field: 'ownerId' },
  OPPORTUNITY: { envKey: 'OPPORTUNITY_SERVICE_URL', fallback: 'http://localhost:3003', path: 'opportunities', field: 'ownerUserId' },
};

/** Unlinking a file: the Sales user who owns the record it is linked to, or an admin. */
@Injectable()
export class UnlinkPermissionService {
  private readonly logger = new Logger(UnlinkPermissionService.name);

  constructor(private readonly config: ConfigService) {}

  async assertMayUnlink(identity: InternalIdentity | undefined, link: { entityType: string; entityId: string }): Promise<void> {
    if (!identity) throw new UnauthorizedException('Sign in to continue');
    if (identity.kind === 'service' || isOwningSalesOrAdmin(identity, null)) return;
    const isSales = (identity.roles ?? []).some((r) => r.toLowerCase() === 'sales');
    const owner = isSales ? await this.ownerOf(link) : null;
    if (!isOwningSalesOrAdmin(identity, owner)) {
      throw new ForbiddenException('Only the Sales user who owns this record, or an admin, can unlink its files');
    }
  }

  /** Owner id of the linked record; null when it has none or no longer exists. Refuses (503) when it cannot be checked. */
  private async ownerOf(link: { entityType: string; entityId: string }): Promise<string | null> {
    const source = OWNER_SOURCES[link.entityType.toUpperCase()];
    if (!source) return null;
    const base = (this.config.get<string>(source.envKey) || source.fallback).replace(/\/$/, '');
    const url = `${base}/api/v1/${source.path}/${encodeURIComponent(link.entityId)}`;
    const res = await this.read(url);
    if (res.status === 404) return null;
    const body: unknown = res.ok ? await res.json().catch(() => null) : null;
    if (!body || typeof body !== 'object') {
      this.logger.warn(`Owner lookup failed for ${source.path}: status ${res.status}`);
      throw new ServiceUnavailableException('The record owner could not be checked; try again shortly');
    }
    const record = ('data' in body && body.data && typeof body.data === 'object' ? body.data : body) as Record<string, unknown>;
    const owner = record[source.field];
    return typeof owner === 'string' || typeof owner === 'number' ? String(owner) : null;
  }

  private async read(url: string): Promise<Response> {
    try {
      return await fetch(url, { headers: serviceAuthHeaders('document-service', 'GET', url), signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch {
      this.logger.warn('Owner lookup failed: service unreachable');
      throw new ServiceUnavailableException('The record owner could not be checked; try again shortly');
    }
  }
}
