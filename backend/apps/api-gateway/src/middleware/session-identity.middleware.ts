import type { IncomingMessage, ServerResponse } from 'http';
import { Logger } from '@nestjs/common';
import {
  CLAIM_HEADERS,
  IDENTITY_HEADER,
  internalAuthSecret,
  pathOf,
  signIdentity,
} from '../../../../libs/common/src/auth/internal-identity';

const TIMEOUT_MS = 5_000;

export interface SessionUser {
  id: string;
  roles: string[];
  approvalActorId: string | null;
}

type SessionLookup = SessionUser | 'signed-out' | 'unavailable';

/** Narrows the Auth Service /api/me body; null when it has no usable id. */
export function parseSessionUser(body: unknown): SessionUser | null {
  const me = body as { id?: unknown; roles?: unknown; approvalActorId?: unknown } | null;
  const id = typeof me?.id === 'string' || typeof me?.id === 'number' ? String(me.id).trim() : '';
  if (!id) return null;
  const roles = Array.isArray(me?.roles) ? me.roles.filter((r): r is string => typeof r === 'string') : [];
  const actor = typeof me?.approvalActorId === 'string' && me.approvalActorId.trim() ? me.approvalActorId.trim() : null;
  return { id, roles, approvalActorId: actor };
}

async function lookupSession(authUrl: string, cookie: string | undefined, logger: Logger): Promise<SessionLookup> {
  if (!cookie) return 'signed-out';
  let res: Response;
  try {
    res = await fetch(`${authUrl}/api/me`, { headers: { cookie, accept: 'application/json' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    logger.warn('Auth Service unreachable while checking the session');
    return 'unavailable';
  }
  if (res.status === 401 || res.status === 403) return 'signed-out';
  if (!res.ok) {
    logger.warn(`Auth Service /api/me returned ${res.status}`);
    return 'unavailable';
  }
  return parseSessionUser(await res.json().catch(() => null)) ?? 'signed-out';
}

function answer(res: ServerResponse, status: 401 | 503, message: string): void {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ statusCode: status, error: status === 401 ? 'Unauthorized' : 'Service Unavailable', message }));
}

/** Replaces any identity the browser sent with the signed-in user's, signed for this one request. */
function bindUser(req: IncomingMessage, user: SessionUser, secret: string): void {
  for (const name of [...CLAIM_HEADERS, IDENTITY_HEADER]) delete req.headers[name];
  req.headers['x-user-id'] = user.id;
  req.headers['x-changed-by'] = user.id;
  if (user.approvalActorId) req.headers['x-actor-id'] = user.approvalActorId;
  const claims = { kind: 'user' as const, sub: user.id, roles: user.roles, actor: user.approvalActorId };
  req.headers[IDENTITY_HEADER] = signIdentity(claims, req.method ?? 'GET', req.url ?? '/', secret);
}

/**
 * Business API calls need a signed-in session (checked with the Auth Service on every call).
 * `isBusinessPath` says which paths go to a DealPulse service; others (sign-in, health, docs) pass through.
 */
export function sessionIdentityMiddleware(authUrl: string | undefined, isBusinessPath: (path: string) => boolean) {
  const secret = internalAuthSecret();
  const base = authUrl?.trim().replace(/\/$/, '');
  const logger = new Logger('GatewaySession');
  return async (req: IncomingMessage, res: ServerResponse, next: () => void): Promise<void> => {
    if (req.method === 'OPTIONS' || !isBusinessPath(pathOf(req.url ?? '/'))) return next();
    if (!base) return answer(res, 503, 'Sign-in is not configured (IAM_API_URL)');
    const cookie = typeof req.headers.cookie === 'string' ? req.headers.cookie : undefined;
    const user = await lookupSession(base, cookie, logger);
    if (user === 'signed-out') return answer(res, 401, 'Sign in to continue');
    if (user === 'unavailable') return answer(res, 503, 'Sign-in could not be checked; try again shortly');
    bindUser(req, user, secret);
    next();
  };
}
