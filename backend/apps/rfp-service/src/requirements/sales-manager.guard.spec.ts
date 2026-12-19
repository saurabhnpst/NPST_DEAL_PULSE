import { ExecutionContext, ForbiddenException, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { parseMe, SalesManagerGuard, salesManagerRoles } from '../../../../libs/common/src/auth/sales-manager.guard';
import { RequirementsController } from './requirements.controller';

type Headers = Record<string, string | undefined>;

const ctx = (headers: Headers): { context: ExecutionContext; req: { headers: Headers; verifiedUser?: unknown } } => {
  const req = { headers };
  const context = { switchToHttp: () => ({ getRequest: () => req }) } as unknown as ExecutionContext;
  return { context, req };
};

const meResponse = (status: number, body: unknown): Response =>
  ({ ok: status >= 200 && status < 300, status, json: async () => body }) as unknown as Response;

describe('SalesManagerGuard (Auth Service session → role)', () => {
  const env = { ...process.env };
  let fetchMock: jest.Mock;

  beforeEach(() => {
    fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
    process.env.AUTH_SERVICE_URL = 'http://auth.local';
    delete process.env.SALES_MANAGER_ROLES;
    process.env.NODE_ENV = 'test';
  });
  afterEach(() => {
    process.env = { ...env };
  });

  it('allows a signed-in sales user and binds the verified id to the request', async () => {
    fetchMock.mockResolvedValue(meResponse(200, { id: '1', name: 'Sales User', roles: ['sales'] }));
    const { context, req } = ctx({ cookie: 'session_id=abc' });
    await expect(new SalesManagerGuard().canActivate(context)).resolves.toBe(true);
    expect(fetchMock).toHaveBeenCalledWith('http://auth.local/api/me', expect.objectContaining({ headers: expect.objectContaining({ cookie: 'session_id=abc' }) }));
    expect(req.headers['x-user-id']).toBe('1');
    expect(req.verifiedUser).toEqual({ id: '1', name: 'Sales User', roles: ['sales'] });
  });

  it('refuses other roles (P&L Head, Pre-Sales, admin by default)', async () => {
    for (const roles of [['pl_head'], ['presales'], ['admin'], []]) {
      fetchMock.mockResolvedValue(meResponse(200, { id: '2', roles }));
      await expect(new SalesManagerGuard().canActivate(ctx({ cookie: 's=1' }).context)).rejects.toBeInstanceOf(ForbiddenException);
    }
  });

  it('refuses a spoofed x-user-id that is not the signed-in user', async () => {
    fetchMock.mockResolvedValue(meResponse(200, { id: '1', roles: ['sales'] }));
    await expect(new SalesManagerGuard().canActivate(ctx({ cookie: 's=1', 'x-user-id': '7' }).context)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('no session cookie or expired session → 401, without trusting headers', async () => {
    await expect(new SalesManagerGuard().canActivate(ctx({ 'x-user-id': '1' }).context)).rejects.toBeInstanceOf(UnauthorizedException);
    expect(fetchMock).not.toHaveBeenCalled();
    fetchMock.mockResolvedValue(meResponse(401, {}));
    await expect(new SalesManagerGuard().canActivate(ctx({ cookie: 's=old' }).context)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('Auth Service down → 503 (fails closed)', async () => {
    fetchMock.mockRejectedValue(new Error('ECONNREFUSED'));
    await expect(new SalesManagerGuard().canActivate(ctx({ cookie: 's=1' }).context)).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('roles are configurable through SALES_MANAGER_ROLES (business decision, no code change)', async () => {
    process.env.SALES_MANAGER_ROLES = 'sales, admin';
    expect(salesManagerRoles()).toEqual(['sales', 'admin']);
    fetchMock.mockResolvedValue(meResponse(200, { id: '99', roles: ['admin'] }));
    await expect(new SalesManagerGuard().canActivate(ctx({ cookie: 's=1' }).context)).resolves.toBe(true);
  });

  it('unconfigured: allowed in development, refused in production', async () => {
    delete process.env.AUTH_SERVICE_URL;
    await expect(new SalesManagerGuard().canActivate(ctx({}).context)).resolves.toBe(true);
    process.env.NODE_ENV = 'production';
    await expect(new SalesManagerGuard().canActivate(ctx({}).context)).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('parseMe ignores bodies without an id', () => {
    expect(parseMe(null)).toBeNull();
    expect(parseMe({ roles: ['sales'] })).toBeNull();
    expect(parseMe({ id: 4, roles: ['sales', 5] })).toEqual({ id: '4', name: '4', roles: ['sales'] });
  });

  it('guards starting a run and deciding; reads stay open', () => {
    const guards = (method: keyof RequirementsController): unknown[] =>
      Reflect.getMetadata(GUARDS_METADATA, RequirementsController.prototype[method]) ?? [];
    expect(guards('requestRun')).toContain(SalesManagerGuard);
    expect(guards('decide')).toContain(SalesManagerGuard);
    expect(guards('getReview')).toEqual([]);
  });
});
