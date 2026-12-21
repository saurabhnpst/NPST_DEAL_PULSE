import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { serviceAuthHeaders } from '../../../../libs/common/src/auth/internal-identity';

/** Reason stored on the ended links in Document Service. */
export const LEAD_DELETED_REASON = 'LEAD_DELETED';
const TIMEOUT_MS = 5000;

/**
 * Talks to Document Service over HTTP (Lead Service never touches document_db).
 * Deleting a lead ends its document links there; the links stay as history and
 * the files stay available to every other record they are linked to.
 */
@Injectable()
export class DocumentIntegration {
  private readonly logger = new Logger(DocumentIntegration.name);

  constructor(private readonly config: ConfigService) {}

  /** Never throws: the lead is already soft-deleted, a link problem is only logged. */
  async endLeadLinks(leadId: string, changedBy?: string): Promise<void> {
    const url = `${this.baseUrl()}/api/v1/entity-documents/end-links`;
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(changedBy?.trim() ? { 'x-user-id': changedBy.trim() } : {}),
          ...serviceAuthHeaders('lead-service', 'POST', url, changedBy),
        },
        body: JSON.stringify({ entityType: 'LEAD', entityId: leadId, reason: LEAD_DELETED_REASON }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) {
        this.logger.warn(`Ending document links failed leadId=${leadId} status=${res.status}`);
      }
    } catch (err) {
      const name = err instanceof Error ? err.name : 'Error';
      this.logger.warn(`Document Service unreachable while ending links leadId=${leadId} (${name})`);
    }
  }

  private baseUrl(): string {
    return (
      this.config.get<string>('DOCUMENT_SERVICE_URL')?.replace(/\/$/, '') ||
      'http://localhost:3005'
    );
  }
}
