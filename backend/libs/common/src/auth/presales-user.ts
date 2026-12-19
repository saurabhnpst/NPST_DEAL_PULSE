import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { serviceAuthHeaders } from './internal-identity';

export interface PresalesUser {
  id: string;
  name: string;
}

const TIMEOUT_MS = 5_000;

/** Narrows the Auth Service user lookup; null when the person is not active Pre-Sales. */
function asPresales(body: unknown): PresalesUser | null {
  const user = body as { id?: unknown; name?: unknown; active?: unknown; roles?: unknown } | null;
  const roles = Array.isArray(user?.roles) ? user.roles.map((r) => String(r).toLowerCase()) : [];
  if (user?.id == null || user.active === false || !roles.includes('presales')) return null;
  return { id: String(user.id), name: typeof user.name === 'string' ? user.name : `User ${String(user.id)}` };
}

/**
 * Looks a person up in the Auth Service and returns them only if they are active Pre-Sales.
 * 400 when they are not; 503 when the Auth Service cannot answer (never assumed to be fine).
 */
export async function requirePresalesUser(callingService: string, userId: string | number): Promise<PresalesUser> {
  const base = process.env.AUTH_SERVICE_URL?.trim().replace(/\/$/, '');
  if (!base) throw new ServiceUnavailableException('The Pre-Sales person could not be checked (AUTH_SERVICE_URL is not set)');
  const url = `${base}/api/v1/users/${encodeURIComponent(String(userId))}`;
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { accept: 'application/json', ...serviceAuthHeaders(callingService, 'GET', url) },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new ServiceUnavailableException('The Pre-Sales person could not be checked; try again shortly');
  }
  if (res.status !== 404 && !res.ok) throw new ServiceUnavailableException('The Pre-Sales person could not be checked; try again shortly');
  const user = res.ok ? asPresales(await res.json().catch(() => null)) : null;
  if (!user) throw new BadRequestException('Choose a person from the Pre-Sales team');
  return user;
}
