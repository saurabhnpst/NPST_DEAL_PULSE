import type { IncomingMessage, ServerResponse } from 'http';
import { IDENTITY_HEADER, serviceAuthHeaders, signIdentity, verifyIdentity } from '../../../../libs/common/src/auth/internal-identity';
import { IdentityRequest, MinimalResponse, requireInternalIdentity } from '../../../../libs/common/src/auth/require-internal-identity';
import { sessionIdentityMiddleware } from './session-identity.middleware';

const SECRET = 'unit-test-secret-unit-test-secret-1234';
const user = { kind: 'user' as const, sub: '1', roles: ['sales'], actor: 'actor-sales-manager' };

describe('signed identity', () => {
  it('verifies for the same method and path only, until it expires', () => {
    const t = signIdentity(user, 'post', '/api/v1/opportunities/OPP-1/hold?x=1', SECRET, 1_000);
    expect(verifyIdentity(t, 'POST', '/api/v1/opportunities/OPP-1/hold', SECRET, 1_000)).toMatchObject({ sub: '1', roles: ['sales'] });
    expect(verifyIdentity(t, 'POST', '/api/v1/opportunities/OPP-1/close-won', SECRET, 1_000)).toBeNull();
    expect(verifyIdentity(t, 'GET', '/api/v1/opportunities/OPP-1/hold', SECRET, 1_000)).toBeNull();
    expect(verifyIdentity(t, 'POST', '/api/v1/opportunities/OPP-1/hold', SECRET, 61_001)).toBeNull();
  });

  it('accepts a signer whose clock is slightly ahead, but not a far-future token', () => {
    const t = signIdentity(user, 'GET', '/api/v1/documents', SECRET, 10_008);
    expect(verifyIdentity(t, 'GET', '/api/v1/documents', SECRET, 10_000)).toMatchObject({ sub: '1' });
    const far = signIdentity(user, 'GET', '/api/v1/documents', SECRET, 20_000);
    expect(verifyIdentity(far, 'GET', '/api/v1/documents', SECRET, 10_000)).toBeNull();
  });

  it('refuses a token signed with another secret or edited after signing', () => {
    const t = signIdentity(user, 'GET', '/api/v1/leads', SECRET);
    expect(verifyIdentity(t, 'GET', '/api/v1/leads', 'another-secret-another-secret-123456')).toBeNull();
    const [v, body, sig] = t.split('.');
    const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body, 'base64url').toString()), roles: ['pl_head'] })).toString('base64url');
    expect(verifyIdentity(`${v}.${forged}.${sig}`, 'GET', '/api/v1/leads', SECRET)).toBeNull();
    expect(verifyIdentity('garbage', 'GET', '/api/v1/leads', SECRET)).toBeNull();
  });

  it('service headers use INTERNAL_AUTH_SECRET and the absolute URL path', () => {
    const h = serviceAuthHeaders('rfp-service', 'POST', 'http://localhost:3002/api/v1/leads/abc/link-opportunity', '3');
    const id = verifyIdentity(h[IDENTITY_HEADER], 'POST', '/api/v1/leads/abc/link-opportunity', process.env.INTERNAL_AUTH_SECRET as string);
    expect(id).toMatchObject({ kind: 'service', svc: 'rfp-service', sub: '3' });
  });
});

const res = () => {
  const r = { statusCode: 200, body: '', setHeader: jest.fn(), end: jest.fn((b: string) => { r.body = b; }) };
  return r as MinimalResponse & { body: string };
};

describe('requireInternalIdentity (every service)', () => {
  const mw = requireInternalIdentity({ secret: SECRET });
  const run = (req: IdentityRequest) => { const r = res(); const next = jest.fn(); mw(req, r, next); return { r, next, req }; };

  it('refuses an unsigned call even when it claims a user or approval actor', () => {
    const { r, next } = run({ method: 'GET', url: '/api/v1/approvals/pending', headers: { 'x-actor-id': 'actor-pnl-head', 'x-user-id': '2' } });
    expect(next).not.toHaveBeenCalled();
    expect(r.statusCode).toBe(401);
  });

  it('lets health and API docs through without a signature', () => {
    expect(run({ method: 'GET', url: '/api/v1/health', headers: {} }).next).toHaveBeenCalled();
    expect(run({ method: 'GET', url: '/api/docs-json', headers: {} }).next).toHaveBeenCalled();
  });

  it('a user call gets its identity headers from the signature, not from the caller', () => {
    const token = signIdentity(user, 'PATCH', '/api/v1/opportunities/OPP-1', SECRET);
    const { next, req } = run({ method: 'PATCH', url: '/api/v1/opportunities/OPP-1', headers: { [IDENTITY_HEADER]: token, 'x-user-id': '2', 'x-reviewer-id': '2' } });
    expect(next).toHaveBeenCalled();
    expect(req.headers).toMatchObject({ 'x-user-id': '1', 'x-changed-by': '1', 'x-reviewer-id': '1', 'x-actor-id': 'actor-sales-manager' });
    expect(req.dealpulseIdentity?.roles).toEqual(['sales']);
  });

  it('a service call keeps the headers the service sent', () => {
    const token = signIdentity({ kind: 'service', svc: 'approval-service' }, 'POST', '/api/v1/leads/L1/approve', SECRET);
    const { next, req } = run({ method: 'POST', url: '/api/v1/leads/L1/approve', headers: { [IDENTITY_HEADER]: token, 'x-changed-by': '2' } });
    expect(next).toHaveBeenCalled();
    expect(req.headers['x-changed-by']).toBe('2');
  });

  it('with `only`, protects just those paths', () => {
    const only = requireInternalIdentity({ secret: SECRET, only: [/^\/api\/v1\/users(\/|$)/] });
    const call = (url: string) => { const r = res(); const next = jest.fn(); only({ method: 'GET', url, headers: {} }, r, next); return next.mock.calls.length; };
    expect(call('/api/me')).toBe(1);
    expect(call('/api/v1/users/3')).toBe(0);
  });
});

describe('gateway session check', () => {
  const fetchMock = jest.fn();
  beforeEach(() => { global.fetch = fetchMock as unknown as typeof fetch; fetchMock.mockReset(); });
  const mw = sessionIdentityMiddleware('http://auth.local', (p) => p.startsWith('/api/v1/'));
  const call = async (headers: Record<string, string>, url = '/api/v1/leads') => {
    const req = { method: 'GET', url, headers: { ...headers } } as unknown as IncomingMessage;
    const out = { status: 0, body: '' };
    const r = { writeHead: (s: number) => { out.status = s; }, end: (b: string) => { out.body = b; } } as unknown as ServerResponse;
    const next = jest.fn();
    await mw(req, r, next);
    return { req, out, next };
  };

  it('refuses business calls without a session (no Auth call needed)', async () => {
    const { out, next } = await call({ 'x-user-id': '2', 'x-actor-id': 'actor-pnl-head' });
    expect(next).not.toHaveBeenCalled();
    expect(out.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses an expired session and answers 503 when Auth is down', async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 401 });
    expect((await call({ cookie: 's=old' })).out.status).toBe(401);
    fetchMock.mockRejectedValueOnce(new Error('down'));
    expect((await call({ cookie: 's=1' })).out.status).toBe(503);
  });

  it('replaces forged identity headers with the session user and signs the request', async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ id: '3', roles: ['presales'], approvalActorId: null }) });
    const { req, next } = await call({ cookie: 's=1', 'x-user-id': '2', 'x-actor-id': 'actor-pnl-head', [IDENTITY_HEADER]: 'forged' });
    expect(next).toHaveBeenCalled();
    expect(req.headers['x-user-id']).toBe('3');
    expect(req.headers['x-actor-id']).toBeUndefined();
    const id = verifyIdentity(String(req.headers[IDENTITY_HEADER]), 'GET', '/api/v1/leads', process.env.INTERNAL_AUTH_SECRET as string);
    expect(id).toMatchObject({ kind: 'user', sub: '3', roles: ['presales'] });
  });

  it('does not touch sign-in, health and other non-business paths', async () => {
    expect((await call({}, '/api/auth/login')).next).toHaveBeenCalled();
    expect((await call({}, '/health')).next).toHaveBeenCalled();
  });
});
