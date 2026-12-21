import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { serviceAuthHeaders } from '../../../../libs/common/src/auth/internal-identity';

export interface LeadApprovalRequestPayload {
  leadId: string;
  requestedBy?: string;
  productVertical?: string;
  teamId?: string;
  territoryId?: string;
  idempotencyKey?: string;
  nextApproverId?: string;
}

/**
 * Submits lead approval requests to Approval Service (HTTP; no shared database).
 * The UI may also call Approval Service directly; this path supports server-side assess-need flows.
 */
@Injectable()
export class ApprovalIntegration {
  private readonly logger = new Logger(ApprovalIntegration.name);

  constructor(private readonly config: ConfigService) {}

  private baseUrl(): string {
    return (this.config.get<string>('APPROVAL_SERVICE_URL') || 'http://localhost:3006').replace(/\/$/, '');
  }

  async submitLeadForApproval(payload: LeadApprovalRequestPayload): Promise<void> {
    const url = `${this.baseUrl()}/api/v1/approvals`;
    const body = {
      leadId: payload.leadId,
      creatorId: payload.requestedBy ?? 'system',
      creatorRole: 'SALES_MANAGER',
      productVertical: payload.productVertical ?? 'TSP',
      teamId: payload.teamId ?? 'default',
      territoryId: payload.territoryId ?? 'default',
      idempotencyKey: payload.idempotencyKey ?? `lead-${payload.leadId}-${Date.now()}`,
      ...(payload.nextApproverId ? { nextApproverId: payload.nextApproverId } : {}),
    };
    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(payload.requestedBy ? { 'x-user-id': payload.requestedBy, 'x-changed-by': payload.requestedBy } : {}),
          ...serviceAuthHeaders('lead-service', 'POST', url, payload.requestedBy),
        },
        body: JSON.stringify(body),
      });
    } catch (err) {
      this.logger.warn(`Approval Service unreachable: ${err instanceof Error ? err.message : String(err)}`);
      throw new ServiceUnavailableException('Approval Service is unreachable; submit approval from the lead UI or retry later.');
    }
    if (res.status === 409) {
      this.logger.log(`Approval already active for lead ${payload.leadId}`);
      return;
    }
    if (!res.ok) {
      const text = await res.text();
      this.logger.warn(`Approval submit failed (${res.status}): ${text.slice(0, 200)}`);
      throw new ServiceUnavailableException(`Approval submit failed (${res.status})`);
    }
  }
}