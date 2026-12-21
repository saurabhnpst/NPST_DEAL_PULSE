import { Injectable, Logger } from '@nestjs/common';
import { cappedString, objectArray } from '../llm/evidence';
import { serviceAuthHeaders } from '../../../../libs/common/src/auth/internal-identity';

export interface CatalogueModule {
  id: string;
  name: string;
  description: string | null;
  active: boolean;
}

export interface CatalogueProduct {
  id: string;
  name: string;
  description: string | null;
  active: boolean;
  modules: CatalogueModule[];
}

export class CatalogueUnavailableError extends Error {
  readonly code = 'CATALOGUE_UNAVAILABLE';
  constructor(detail: string) {
    super(`Product catalogue unavailable: ${detail}`);
    this.name = 'CatalogueUnavailableError';
  }
}

const TIMEOUT_MS = 10_000;

const idOf = (value: unknown): string | undefined =>
  typeof value === 'number' && Number.isFinite(value) ? String(value) : cappedString(value, 32);

function toModule(raw: Record<string, unknown>): CatalogueModule | null {
  const id = idOf(raw.id);
  const name = cappedString(raw.name, 128);
  if (!id || !name) return null;
  return { id, name, description: cappedString(raw.description, 2_000) ?? null, active: raw.active !== false };
}

/** Narrows the Assignment Service catalogue payload; malformed entries are skipped. */
export function parseCatalogue(body: unknown): CatalogueProduct[] {
  const products: CatalogueProduct[] = [];
  for (const raw of objectArray(body, 'data')) {
    const id = idOf(raw.id);
    const name = cappedString(raw.name, 128);
    if (!id || !name) continue;
    const modules = objectArray(raw, 'modules').map(toModule).filter((m): m is CatalogueModule => m !== null);
    products.push({ id, name, description: cappedString(raw.description, 2_000) ?? null, active: raw.active !== false, modules });
  }
  return products;
}

/**
 * Reads the configurable product catalogue from Assignment Service (owner of the
 * catalogue). Called live for every mapping run and decision, so catalogue edits
 * apply without a redeploy. rfp-service never writes the catalogue.
 */
@Injectable()
export class CatalogueClient {
  private readonly logger = new Logger(CatalogueClient.name);

  private baseUrl(): string {
    return (process.env.ASSIGNMENT_SERVICE_URL?.trim() || 'http://localhost:3007').replace(/\/$/, '');
  }

  /** Active products with only their active modules. */
  async activeCatalogue(): Promise<CatalogueProduct[]> {
    const url = `${this.baseUrl()}/api/v1/product-verticals/catalogue?status=active`;
    let response: Response;
    try {
      response = await fetch(url, { headers: { Accept: 'application/json', ...serviceAuthHeaders('rfp-service', 'GET', url) }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch (error) {
      const name = error instanceof Error ? error.name : 'Error';
      this.logger.warn(`Catalogue request failed (${name})`);
      throw new CatalogueUnavailableError(name === 'TimeoutError' ? 'timeout' : 'unreachable');
    }
    if (!response.ok) {
      this.logger.warn(`Catalogue request failed status=${response.status}`);
      throw new CatalogueUnavailableError(`HTTP ${response.status}`);
    }
    const body: unknown = await response.json().catch(() => null);
    return parseCatalogue(body).filter((p) => p.active).map((p) => ({ ...p, modules: p.modules.filter((m) => m.active) }));
  }
}
