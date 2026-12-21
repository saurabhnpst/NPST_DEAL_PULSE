import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';

/**
 * Sales Manager check for RFP mapping decisions and lead creation.
 *
 * Uses the existing identity source, not a new permission system: the browser's
 * session cookie (forwarded by the API gateway) is resolved by the Auth Service
 * `GET /api/me`, whose `roles` come from the identity store (`sales`, `pl_head`,
 * `presales`, `admin`). The caller must hold one of SALES_MANAGER_ROLES (default
 * `sales`), and any identity header it sends must be its own user id.
 *
 * Config: AUTH_SERVICE_URL (Auth Service / IAM origin serving /api/me).
 * Unset → local development keeps header identity (warning logged); in
 * NODE_ENV=production the request is refused instead (fail closed).
 */

export interface VerifiedUser {
  id: string;
  name: string;
  roles: string[];
}

/** Headers DealPulse services read the acting user from. */
const IDENTITY_HEADERS = ['x-user-id', 'x-changed-by', 'x-reviewer-id'] as const;
const TIMEOUT_MS = 5_000;
const DEFAULT_ROLES = 'sales';

type HeaderValue = string | string[] | undefined;
interface GuardedRequest {
  headers: Record<string, HeaderValue>;
  verifiedUser?: VerifiedUser;
}

const headerText = (value: HeaderValue): string | undefined => {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw?.trim() || undefined;
};

/** Roles allowed to act as Sales Manager (lower case). */
export function salesManagerRoles(raw: string | undefined = process.env.SALES_MANAGER_ROLES): string[] {
  const roles = (raw ?? DEFAULT_ROLES).split(',').map((r) => r.trim().toLowerCase()).filter(Boolean);
  return roles.length > 0 ? roles : [DEFAULT_ROLES];
}

/** Narrows the Auth Service /api/me body; null when it has no usable id. */
export function parseMe(body: unknown): VerifiedUser | null {
  const me = body as { id?: unknown; userId?: unknown; name?: unknown; roles?: unknown } | null;
  const rawId = me?.id ?? me?.userId;
  const id = typeof rawId === 'number' || typeof rawId === 'string' ? String(rawId).trim() : '';
  if (!id) return null;
  const roles = Array.isArray(me?.roles) ? me.roles.filter((r): r is string => typeof r === 'string') : [];
  return { id, name: typeof me?.name === 'string' ? me.name : id, roles };
}

@Injectable()
export class SalesManagerGuard implements CanActivate {
  private static warnedUnconfigured = false;
  private readonly logger = new Logger(SalesManagerGuard.name);
  /** Who the action belongs to, used in messages. */
  protected readonly actorLabel: string = 'a Sales Manager';

  /** Auth Service roles allowed through (lower case). */
  protected allowedRoles(): string[] {
    return salesManagerRoles();
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<GuardedRequest>();
    const base = process.env.AUTH_SERVICE_URL?.trim().replace(/\/$/, '');
    if (!base) return this.unconfigured();
    const user = await this.currentUser(base, headerText(req.headers.cookie));
    const allowed = this.allowedRoles();
    if (!user.roles.some((r) => allowed.includes(r.toLowerCase()))) {
      throw new ForbiddenException(`Only ${this.actorLabel} can do this (role required: ${allowed.join(' or ')})`);
    }
    this.bindIdentity(req, user);
    return true;
  }

  private unconfigured(): boolean {
    if (process.env.NODE_ENV === 'production') {
      throw new ServiceUnavailableException('Sales Manager authorization is not configured (AUTH_SERVICE_URL)');
    }
    if (!SalesManagerGuard.warnedUnconfigured) {
      SalesManagerGuard.warnedUnconfigured = true;
      this.logger.warn('AUTH_SERVICE_URL is not set: Sales Manager role is NOT checked (development only)');
    }
    return true;
  }

  private async currentUser(base: string, cookie: string | undefined): Promise<VerifiedUser> {
    if (!cookie) throw new UnauthorizedException('Sign in to continue');
    let res: Response;
    try {
      res = await fetch(`${base}/api/me`, { headers: { cookie, accept: 'application/json' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch {
      this.logger.warn('Auth Service unreachable while checking Sales Manager role');
      throw new ServiceUnavailableException('Sign-in could not be checked; try again shortly');
    }
    if (res.status === 401 || res.status === 403) throw new UnauthorizedException('Your session has expired; sign in again');
    if (!res.ok) {
      this.logger.warn(`Auth Service /api/me returned ${res.status}`);
      throw new ServiceUnavailableException('Sign-in could not be checked; try again shortly');
    }
    const user = parseMe(await res.json().catch(() => null));
    if (!user) throw new UnauthorizedException('Your session has no user id; sign in again');
    return user;
  }

  /** Identity headers must name the signed-in user; missing ones are filled with the verified id. */
  private bindIdentity(req: GuardedRequest, user: VerifiedUser): void {
    for (const name of IDENTITY_HEADERS) {
      const claimed = headerText(req.headers[name]);
      if (claimed && claimed !== user.id) {
        throw new ForbiddenException('The acting user does not match the signed-in user');
      }
    }
    req.headers['x-user-id'] = user.id;
    req.headers['x-changed-by'] = user.id;
    req.verifiedUser = user;
  }
}
