import { Logger } from '@nestjs/common';
import { CLAIM_HEADERS, IDENTITY_HEADER, InternalIdentity, internalAuthSecret, pathOf, verifyIdentity } from './internal-identity';

type HeaderValue = string | string[] | undefined;

export interface IdentityRequest {
  method?: string;
  url?: string;
  originalUrl?: string;
  headers: Record<string, HeaderValue>;
  /** Set once the signature is verified. */
  dealpulseIdentity?: InternalIdentity;
}

export interface MinimalResponse {
  statusCode: number;
  setHeader(name: string, value: string): unknown;
  end(body: string): unknown;
}

export interface RequireIdentityOptions {
  /** Paths that need no signature (health checks, API docs). */
  exempt?: RegExp[];
  /** When set, only these paths need a signature (Auth Service: its internal user lookup). */
  only?: RegExp[];
  /** Defaults to INTERNAL_AUTH_SECRET; read once, at startup. */
  secret?: string;
}

/** Health checks and API docs. */
export const DEFAULT_EXEMPT_PATHS: RegExp[] = [/^\/(api\/v1\/)?health(\/|$)/, /^\/api\/docs(-json)?(\/|$)/];

const headerText = (value: HeaderValue): string | undefined => (Array.isArray(value) ? value[0] : value)?.trim() || undefined;

/** Browser calls: who the caller is comes from the gateway's signed session, never from the caller's own headers. */
function applyIdentity(req: IdentityRequest, identity: InternalIdentity): void {
  if (identity.kind === 'user') {
    for (const name of CLAIM_HEADERS) delete req.headers[name];
    req.headers['x-user-id'] = identity.sub;
    req.headers['x-changed-by'] = identity.sub;
    req.headers['x-reviewer-id'] = identity.sub;
    if (identity.actor) req.headers['x-actor-id'] = identity.actor;
  }
  req.dealpulseIdentity = identity;
}

function refuse(res: MinimalResponse): void {
  res.statusCode = 401;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify({ statusCode: 401, error: 'Unauthorized', message: 'Call DealPulse through the API Gateway after signing in' }));
}

/**
 * Express middleware for every DealPulse service: refuses (401) any request without a valid
 * signed identity from the gateway or another service. Throws at startup when the secret is missing.
 */
export function requireInternalIdentity(options: RequireIdentityOptions = {}) {
  const secret = options.secret ?? internalAuthSecret();
  const exempt = options.exempt ?? DEFAULT_EXEMPT_PATHS;
  const logger = new Logger('InternalIdentity');
  return (req: IdentityRequest, res: MinimalResponse, next: () => void): void => {
    const path = pathOf(req.originalUrl ?? req.url ?? '/');
    const needed = options.only ? options.only.some((r) => r.test(path)) : !exempt.some((r) => r.test(path));
    if (!needed || req.method === 'OPTIONS') return next();
    const token = headerText(req.headers[IDENTITY_HEADER]);
    const identity = token ? verifyIdentity(token, req.method ?? 'GET', path, secret) : null;
    if (!identity) {
      logger.warn(`Refused ${req.method ?? 'GET'} ${path}: ${token ? 'invalid or expired' : 'no'} signed identity`);
      return refuse(res);
    }
    applyIdentity(req, identity);
    next();
  };
}

/** Address services listen on: this machine only, unless BIND_HOST says otherwise (e.g. 0.0.0.0 in containers). */
export function bindHost(env: NodeJS.ProcessEnv = process.env): string {
  return env.BIND_HOST?.trim() || '127.0.0.1';
}
