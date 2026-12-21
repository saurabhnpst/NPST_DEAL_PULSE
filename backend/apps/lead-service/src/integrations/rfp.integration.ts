import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { serviceAuthHeaders } from '../../../../libs/common/src/auth/internal-identity';

/**
 * Notifies RFP Service when a lead gains an opportunity so linked RFPS inherit the same id.
 */
@Injectable()
export class RfpIntegration {
  private readonly logger = new Logger(RfpIntegration.name);

  constructor(private readonly config: ConfigService) {}

  private baseUrl(): string {
    return (this.config.get<string>('RFP_SERVICE_URL') || 'http://localhost:3004').replace(/\/$/, '');
  }

  async attachOpportunityToLeadRfps(leadId: string, opportunityId: string, changedBy?: string): Promise<void> {
    const url = `${this.baseUrl()}/api/v1/rfps/lead/${leadId}/attach-opportunity`;
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(changedBy ? { 'x-user-id': changedBy, 'x-changed-by': changedBy } : {}),
          ...serviceAuthHeaders('lead-service', 'POST', url, changedBy),
        },
        body: JSON.stringify({ opportunityId }),
      });
      if (!res.ok) {
        this.logger.warn(`RFP attach-opportunity failed (${res.status}) lead=${leadId} opp=${opportunityId}`);
      }
    } catch (err) {
      this.logger.warn(
        `RFP attach-opportunity unreachable lead=${leadId} opp=${opportunityId}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }
}