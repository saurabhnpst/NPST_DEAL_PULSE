import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { OppProductSlot } from '../requirements/apply-product-merge';
import { serviceAuthHeaders } from '../../../../libs/common/src/auth/internal-identity';

export interface OpportunitySnapshot {
  publicId: string;
  products?: OppProductSlot[];
}

@Injectable()
export class OpportunityServiceClient {
  constructor(private readonly config: ConfigService) {}

  private baseUrl(): string {
    return (this.config.get<string>('OPPORTUNITY_SERVICE_URL') || 'http://localhost:3003').replace(/\/$/, '');
  }

  async getOpportunity(publicId: string): Promise<OpportunitySnapshot | null> {
    const res = await this.fetch(`${this.baseUrl()}/api/v1/opportunities/${encodeURIComponent(publicId)}`);
    if (res.status === 404) return null;
    if (!res.ok) throw new ServiceUnavailableException(`Opportunity Service error (${res.status})`);
    const wrapped = (await res.json()) as { data?: OpportunitySnapshot };
    return wrapped.data ?? (wrapped as unknown as OpportunitySnapshot);
  }

  async patchProducts(publicId: string, products: OppProductSlot[], actorId?: string): Promise<void> {
    const res = await this.fetch(`${this.baseUrl()}/api/v1/opportunities/${encodeURIComponent(publicId)}`, {
      method: 'PATCH',
      headers: this.headers(actorId),
      body: JSON.stringify({ products }),
    });
    if (!res.ok) throw new ServiceUnavailableException(`Opportunity patch failed (${res.status})`);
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
      throw new ServiceUnavailableException(`Opportunity Service unreachable: ${url}`);
    }
  }
}