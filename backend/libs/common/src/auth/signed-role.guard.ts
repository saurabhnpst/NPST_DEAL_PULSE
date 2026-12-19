import {
  applyDecorators,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { IdentityRequest } from './require-internal-identity';

const ROLES_KEY = 'dealpulse:allowed-roles';

const LABEL: Record<string, string> = { sales: 'Sales', presales: 'Pre-Sales', pl_head: 'the P&L Head', admin: 'an administrator' };

@Injectable()
export class SignedRoleGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const allowed = this.reflector.get<string[] | undefined>(ROLES_KEY, context.getHandler());
    if (!allowed) return true;
    const identity = context.switchToHttp().getRequest<IdentityRequest>().dealpulseIdentity;
    if (!identity) throw new UnauthorizedException('Sign in to continue');
    if (identity.kind === 'service') return true;
    if ((identity.roles ?? []).some((role) => allowed.includes(role.toLowerCase()))) return true;
    throw new ForbiddenException(`Only ${allowed.map((role) => LABEL[role] ?? role).join(' or ')} can do this`);
  }
}

/**
 * Limits a route to people holding one of these Auth Service roles (lower case), read from the identity
 * the gateway signed. Calls from other DealPulse services are let through; they check their own callers.
 */
export const AllowRoles = (...roles: string[]) =>
  applyDecorators(SetMetadata(ROLES_KEY, roles), UseGuards(SignedRoleGuard));
