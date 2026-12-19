import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AllowRoles, SignedRoleGuard } from './signed-role.guard';

class Routes {
  @AllowRoles('presales')
  limited(): void {}
  open(): void {}
}

describe('AllowRoles', () => {
  const check = (handler: () => void, dealpulseIdentity?: unknown): boolean =>
    new SignedRoleGuard(new Reflector()).canActivate({
      getHandler: () => handler,
      switchToHttp: () => ({ getRequest: () => ({ headers: {}, dealpulseIdentity }) }),
    } as unknown as ExecutionContext);
  const { limited, open } = Routes.prototype;

  it('lets the named role through, in any letter case', () => {
    expect(check(limited, { kind: 'user', sub: '3', roles: ['PreSales'] })).toBe(true);
  });

  it.each([['sales'], ['pl_head'], ['admin']])('refuses %s', (role) => {
    expect(() => check(limited, { kind: 'user', sub: '1', roles: [role] })).toThrow(ForbiddenException);
  });

  it('refuses a user without roles and a call without identity', () => {
    expect(() => check(limited, { kind: 'user', sub: '1' })).toThrow('Only Pre-Sales can do this');
    expect(() => check(limited)).toThrow(UnauthorizedException);
  });

  it('lets other DealPulse services through, and leaves unmarked routes alone', () => {
    expect(check(limited, { kind: 'service', svc: 'rfp' })).toBe(true);
    expect(check(open)).toBe(true);
  });
});
