import { createHmac, timingSafeEqual } from 'crypto';

/**
 * Signed identity passed between DealPulse processes.
 *
 * The API Gateway checks the browser session and signs who the caller is; another service
 * signs its own calls. Every service refuses requests without a valid signature, so a
 * caller cannot claim to be someone else by sending `x-user-id` or `x-actor-id` itself.
 *
 * Config: INTERNAL_AUTH_SECRET (same value in the gateway and every service, ≥ 32 characters).
 */
export const IDENTITY_HEADER = 'x-dealpulse-identity';
/** Headers services read the acting user from. Rebuilt from the signed identity for browser calls. */
export const CLAIM_HEADERS = ['x-user-id', 'x-changed-by', 'x-reviewer-id', 'x-actor-id', 'x-mock-token', 'authorization'] as const;
/** A token is good for one request: this method and path, for one minute. */
export const IDENTITY_TTL_MS = 60_000;
/**
 * How far the signer's clock may run ahead of the service's. Processes on one machine can differ by a
 * few ms; without this, a service with a slightly slower clock refuses valid calls. Does not extend expiry.
 */
export const CLOCK_SKEW_MS = 5_000;
const MIN_SECRET_LENGTH = 32;
const VERSION = 'v1';

export interface InternalIdentity {
  /** `user`: a signed-in person, signed by the gateway. `service`: a call from another DealPulse service. */
  kind: 'user' | 'service';
  /** Business user id; for a service call, the user it acts for (if any). */
  sub?: string;
  /** Auth Service roles of the user (`user` only). */
  roles?: string[];
  /** Approval Service actor id of the user (`user` only). */
  actor?: string | null;
  /** Calling service (`service` only). */
  svc?: string;
  /** HTTP method and path (without query) the token was issued for. */
  m: string;
  p: string;
  /** Expiry, ms since epoch. */
  exp: number;
}

export type IdentityClaims = Omit<InternalIdentity, 'exp' | 'm' | 'p'>;

/** Throws when the secret is missing or short: services refuse to start without it. */
export function internalAuthSecret(env: NodeJS.ProcessEnv = process.env): string {
  const secret = env.INTERNAL_AUTH_SECRET?.trim() ?? '';
  if (secret.length < MIN_SECRET_LENGTH) {
    throw new Error(`INTERNAL_AUTH_SECRET is not set (needs at least ${MIN_SECRET_LENGTH} characters)`);
  }
  return secret;
}

/** Path of a request URL or absolute URL, without query string. */
export function pathOf(url: string): string {
  if (/^https?:\/\//i.test(url)) return new URL(url).pathname;
  const path = url.split('?')[0] ?? '';
  return path.startsWith('/') ? path : `/${path}`;
}

const mac = (secret: string, data: string): Buffer => createHmac('sha256', secret).update(data).digest();

export function signIdentity(claims: IdentityClaims, method: string, url: string, secret: string, now = Date.now()): string {
  const identity: InternalIdentity = { ...claims, m: method.toUpperCase(), p: pathOf(url), exp: now + IDENTITY_TTL_MS };
  const payload = `${VERSION}.${Buffer.from(JSON.stringify(identity)).toString('base64url')}`;
  return `${payload}.${mac(secret, payload).toString('base64url')}`;
}

const isText = (v: unknown): v is string => typeof v === 'string' && v.length > 0;

/** Narrows a decoded payload; null when any field has the wrong shape. */
function parseIdentity(raw: unknown): InternalIdentity | null {
  const v = raw as Record<string, unknown> | null;
  if (!v || typeof v !== 'object') return null;
  if ((v.kind !== 'user' && v.kind !== 'service') || !isText(v.m) || !isText(v.p) || typeof v.exp !== 'number') return null;
  if (v.sub !== undefined && !isText(v.sub)) return null;
  if (v.kind === 'user' && !isText(v.sub)) return null;
  if (v.kind === 'service' && !isText(v.svc)) return null;
  const roles = Array.isArray(v.roles) ? v.roles.filter(isText) : [];
  const actor = isText(v.actor) ? v.actor : null;
  return { kind: v.kind, sub: v.sub as string | undefined, roles, actor, svc: v.svc as string | undefined, m: v.m, p: v.p, exp: v.exp };
}

/** The identity, or null when the token is malformed, forged, expired or for another request. */
export function verifyIdentity(token: string, method: string, url: string, secret: string, now = Date.now()): InternalIdentity | null {
  const [version, body, signature, extra] = token.split('.');
  if (version !== VERSION || !body || !signature || extra !== undefined) return null;
  const expected = mac(secret, `${version}.${body}`);
  const given = Buffer.from(signature, 'base64url');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  let decoded: unknown;
  try {
    decoded = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  const identity = parseIdentity(decoded);
  if (!identity || identity.m !== method.toUpperCase() || identity.p !== pathOf(url)) return null;
  if (identity.exp <= now || identity.exp > now + IDENTITY_TTL_MS + CLOCK_SKEW_MS) return null;
  return identity;
}

/** Header to add to a call from one DealPulse service to another. */
export function serviceAuthHeaders(service: string, method: string, url: string, actingUserId?: string | number | null): Record<string, string> {
  const sub = actingUserId != null && String(actingUserId).trim() ? String(actingUserId).trim() : undefined;
  return { [IDENTITY_HEADER]: signIdentity({ kind: 'service', svc: service, ...(sub ? { sub } : {}) }, method, url, internalAuthSecret()) };
}
