import { ExecutionContext } from '@nestjs/common';
import { ActorDirectory } from './actor-directory';
import { MockActorGuard } from './mock-actor.guard';
import { MockTokenCodec } from './mock-token.codec';

type Req = { headers: Record<string, string>; dealpulseIdentity?: unknown; actor?: unknown };
const ctx = (req: Req) => ({ switchToHttp: () => ({ getRequest: () => req }) }) as unknown as ExecutionContext;

describe('MockActorGuard', () => {
  // a token that verifies as the P&L Head: what a forged mock token would give
  const verify = jest.fn(() => ({ actorId: 'actor-pnl-head' }));
  const directory = { findActor: (id: string) => ({ id }) } as unknown as ActorDirectory;
  const guard = new MockActorGuard({ verify } as unknown as MockTokenCodec, directory);
  const identity = (actor: string | null) => ({ kind: 'user', sub: '3', roles: ['presales'], actor });
  beforeEach(() => verify.mockClear());

  it('uses the signed-in user’s own actor, whatever the headers say', () => {
    const req: Req = { headers: { 'x-actor-id': 'actor-pnl-head', 'x-mock-token': 'forged' }, dealpulseIdentity: identity('actor-sales-manager') };
    expect(guard.canActivate(ctx(req))).toBe(true);
    expect(req.actor).toEqual({ id: 'actor-sales-manager' });
    expect(verify).not.toHaveBeenCalled();
  });

  it('refuses a signed-in user without an approval role, even with a valid-looking mock token', () => {
    const headers = { 'x-mock-token': 'forged', authorization: 'Bearer forged', 'x-actor-id': 'actor-pnl-head' };
    expect(() => guard.canActivate(ctx({ headers, dealpulseIdentity: identity(null) }))).toThrow();
    expect(verify).not.toHaveBeenCalled();
  });

  it('still accepts the token path for calls that are not from a signed-in user', () => {
    expect(guard.canActivate(ctx({ headers: { 'x-mock-token': 't' }, dealpulseIdentity: { kind: 'service', svc: 'lead-service' } }))).toBe(true);
    expect(verify).toHaveBeenCalled();
  });
});
