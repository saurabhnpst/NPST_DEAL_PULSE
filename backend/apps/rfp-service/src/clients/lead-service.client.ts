import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { serviceAuthHeaders } from '../../../../libs/common/src/auth/internal-identity';

export interface LeadSnapshot {
  id: string;
  ownerId?: string | null;
  convertedOpportunityId?: string | null;
  productTsp?: string | null;
  productTsp2?: string | null;
  productTsp3?: string | null;
  productTsp4?: string | null;
  rfpInvolved?: boolean;
}

@Injectable()
export class LeadServiceClient {
  constructor(private readonly config: ConfigService) {}

  private baseUrl(): string {
    return (this.config.get<string>('LEAD_SERVICE_URL') || 'http://localhost:3002').replace(/\/$/, '');
  }

  async getLead(leadId: string): Promise<LeadSnapshot | null> {
    const res = await this.fetch(`${this.baseUrl()}/api/v1/leads/${leadId}`);
    if (res.status === 404) return null;
    if (!res.ok) throw new ServiceUnavailableException(`Lead Service error (${res.status})`);
    const body = (await res.json()) as LeadSnapshot;
    return body;
  }

  async patchLead(leadId: string, patch: Record<string, unknown>, actorId?: string): Promise<LeadSnapshot> {
    const res = await this.fetch(`${this.baseUrl()}/api/v1/leads/${leadId}`, {
      method: 'PATCH',
      headers: this.headers(actorId),
      body: JSON.stringify(patch),
    });
    if (!res.ok) throw new ServiceUnavailableException(`Lead patch failed (${res.status})`);
    return (await res.json()) as LeadSnapshot;
  }

  private headers(actorId?: string): Record<string, string> {
    const h: Record<string, string> = { 'Content-Type': 'application/json' };
    if (actorId) {
      h['x-user-id'] = actorId;
      h['x-changed-by'] = actorId;
    }
    return h;
  }

  private async fetch(url: string, init?: RequestInit): Promise<Response> {
    try {
      const headers = { ...(init?.headers as Record<string, string> | undefined), ...serviceAuthHeaders('rfp-service', init?.method ?? 'GET', url) };
      return await fetch(url, { ...init, headers });
    } catch {
      throw new ServiceUnavailableException(`Lead Service unreachable: ${url}`);
    }
  }
}