import { existsSync, readFileSync } from 'fs';
import { resolve } from 'path';
import { ROLES, ServiceUser, UsersClient } from './users.client';

export interface PlaceholderTechLead {
  id: number;
  name: string;
}

export interface TechLeadConfig {
  /** Product name → user id of its default Tech Lead (a real user or a placeholder). */
  productTechLeads: Record<string, number>;
  placeholders: PlaceholderTechLead[];
}

const DEFAULT_FILE = 'apps/assignment-service/config/tech-leads.json';
const isId = (value: unknown): value is number => Number.isInteger(value) && Number(value) > 0;

export function parseTechLeadConfig(raw: unknown): TechLeadConfig {
  const config = raw as { productTechLeads?: unknown; placeholders?: unknown } | null;
  const placeholders = Array.isArray(config?.placeholders) ? (config.placeholders as Partial<PlaceholderTechLead>[]) : [];
  const products = (config?.productTechLeads ?? {}) as Record<string, unknown>;
  if (placeholders.some((p) => !isId(p?.id) || typeof p.name !== 'string' || !p.name.trim())) {
    throw new Error('Tech Lead config: every placeholder needs a whole-number id and a name');
  }
  if (Object.values(products).some((id) => !isId(id))) {
    throw new Error('Tech Lead config: every product needs a user id (whole number)');
  }
  return { placeholders: placeholders as PlaceholderTechLead[], productTechLeads: products as Record<string, number> };
}

/** Reads TECH_LEADS_FILE (default apps/assignment-service/config/tech-leads.json); no file means no placeholders. */
export function loadTechLeadConfig(file = process.env.TECH_LEADS_FILE?.trim() || DEFAULT_FILE): TechLeadConfig {
  const path = resolve(process.cwd(), file);
  if (!existsSync(path)) return { placeholders: [], productTechLeads: {} };
  return parseTechLeadConfig(JSON.parse(readFileSync(path, 'utf8')));
}

/**
 * User lookup that also knows the placeholder Tech Leads ("Tech Lead – UPI"), used until real people are named.
 * They exist only here: no Auth Service account, so nobody can sign in as one.
 */
export class UsersWithPlaceholders extends UsersClient {
  readonly mode: 'mock' | 'real';

  constructor(
    private readonly users: UsersClient,
    private readonly placeholders: PlaceholderTechLead[],
  ) {
    super();
    this.mode = users.mode;
  }

  async getUser(userId: string | number): Promise<ServiceUser | null> {
    const placeholder = this.placeholders.find((p) => String(p.id) === String(userId));
    if (!placeholder) return this.users.getUser(userId);
    return { id: String(placeholder.id), name: placeholder.name, active: true, roles: [ROLES.TECH_LEAD] };
  }
}
