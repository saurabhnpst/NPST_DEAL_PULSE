import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { PnlHeadGuard, PresalesGuard, SalesGuard } from '../../../../libs/common/src/auth/role.guards';

type Headers = Record<string, string | undefined>;

const ctx = (headers: Headers): ExecutionContext =>
  ({ switchToHttp: () => ({ getRequest: () => ({ headers }) }) }) as unknown as ExecutionContext;

const me = (roles: string[]): Response =>
  ({ ok: true, status: 200, json: async () => ({ id: '2', name: 'U', roles }) }) as unknown as Response;

describe.each([
  ['PnlHeadGuard', PnlHeadGuard, 'pl_head', ['sales', 'presales', 'admin']],
  ['PresalesGuard', PresalesGuard, 'presales', ['sales', 'pl_head', 'admin']],
  ['SalesGuard', SalesGuard, 'sales', ['pl_head', 'presales', 'admin']],
] as const)('%s', (_name, Guard, allowed, refused) => {
  const env = { ...process.env };
  let fetchMock: jest.Mock;

  beforeEach(() => {
    fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
    process.env.AUTH_SERVICE_URL = 'http://auth.local';
  });
  afterEach(() => {
    process.env = { ...env };
  });

  it('allows only its own role', async () => {
    fetchMock.mockResolvedValue(me([allowed]));
    await expect(new Guard().canActivate(ctx({ cookie: 's=1' }))).resolves.toBe(true);
    for (const role of refused) {
      fetchMock.mockResolvedValue(me([role]));
      await expect(new Guard().canActivate(ctx({ cookie: 's=1' }))).rejects.toBeInstanceOf(ForbiddenException);
    }
  });

  it('ignores SALES_MANAGER_ROLES (the role list is fixed)', async () => {
    process.env.SALES_MANAGER_ROLES = 'sales,pl_head,presales,admin';
    for (const role of refused) {
      fetchMock.mockResolvedValue(me([role]));
      await expect(new Guard().canActivate(ctx({ cookie: 's=1' }))).rejects.toBeInstanceOf(ForbiddenException);
    }
  });

  it('refuses a caller without a session and a spoofed user id', async () => {
    await expect(new Guard().canActivate(ctx({ 'x-user-id': '2' }))).rejects.toBeInstanceOf(UnauthorizedException);
    fetchMock.mockResolvedValue(me([allowed]));
    await expect(new Guard().canActivate(ctx({ cookie: 's=1', 'x-user-id': '9' }))).rejects.toBeInstanceOf(ForbiddenException);
  });
});
