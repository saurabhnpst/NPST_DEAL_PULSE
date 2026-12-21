import * as express from 'express';
import * as http from 'http';
import type { AddressInfo } from 'net';
import * as request from 'supertest';
import type { GatewayConfig } from '../config/gateway.config';
import { attachGatewayProxy, gatewayServiceRoutes, isInternalOnlyPath, resolveGatewayTarget } from './gateway-proxy';

function testGatewayConfig(rfpUpstream: string, iamApiUrl = ''): GatewayConfig {
  return {
    corsOrigins: ['http://127.0.0.1:5173'],
    corsCredentials: true,
    iamApiUrl,
    proxyTimeoutMs: 5_000,
    services: {
      leads: 'http://127.0.0.1:9',
      opportunities: 'http://127.0.0.1:9',
      approvals: 'http://127.0.0.1:9',
      assignments: 'http://127.0.0.1:9',
      compliance: 'http://127.0.0.1:9',
      documents: 'http://127.0.0.1:9',
      rfps: rfpUpstream,
    },
  };
}

function listen(server: http.Server): Promise<string> {
  return new Promise((resolve, reject) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as AddressInfo;
      resolve(`http://127.0.0.1:${addr.port}`);
    });
    server.on('error', reject);
  });
}

describe('gatewayServiceRoutes', () => {
  const config = testGatewayConfig('http://rfp.example');

  it('routes opportunity requirements under singular /api/v1/rfp to RFP service', () => {
    const target = resolveGatewayTarget('/api/v1/rfp/opportunities/OPP-2026-00001/requirements', config);
    expect(target).toBe('http://rfp.example');
  });

  it('keeps /api/v1/rfps on RFP service without matching /api/v1/rfp prefix only', () => {
    expect(resolveGatewayTarget('/api/v1/rfps/abc-uuid/requirements/extraction', config)).toBe('http://rfp.example');
    const routes = gatewayServiceRoutes(config).map((r) => r.path);
    expect(routes).toContain('/api/v1/rfp');
    expect(routes).toContain('/api/v1/rfps');
  });

  it('keeps lead approval outcomes internal (Approval Service calls Lead Service directly)', () => {
    for (const action of ['approve', 'reject', 'send-back', 'APPROVE', 'approve/', 'approve?x=1']) {
      expect(isInternalOnlyPath(`/api/v1/leads/l1/${action}`)).toBe(true);
    }
    // links between leads, RFPs, opportunities and documents are set by the services themselves
    for (const path of ['/api/v1/leads/l1/link-opportunity', '/api/v1/rfps/lead/l1/attach-opportunity', '/api/v1/entity-documents/end-links']) {
      expect(isInternalOnlyPath(path)).toBe(true);
    }
    for (const path of ['/api/v1/leads/l1', '/api/v1/leads/l1/working', '/api/v1/approvals/a1/approve', '/api/v1/assignments/1/approve', '/api/v1/rfps/r1', '/api/v1/entity-documents']) {
      expect(isInternalOnlyPath(path)).toBe(false);
    }
  });

  it('does not route unknown prefixes', () => {
    expect(resolveGatewayTarget('/api/v1/rfp-unknown/foo', config)).toBeUndefined();
  });
});

describe('gateway proxy → RFP opportunity requirements', () => {
  let upstream: http.Server;
  let upstreamBase: string;
  let auth: http.Server;
  let authBase: string;
  let app: express.Express;
  let lastUpstream: { method?: string; url?: string; headers: http.IncomingHttpHeaders } | null;

  beforeEach(async () => {
    lastUpstream = null;
    upstream = http.createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        lastUpstream = { method: req.method, url: req.url, headers: req.headers };
        const path = req.url?.split('?')[0] ?? '';
        if (path === '/api/v1/rfp/opportunities/OPP-MISSING/requirements') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end('[]');
          return;
        }
        if (path === '/api/v1/rfp/opportunities/OPP-UNAUTH/requirements') {
          res.writeHead(401, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ statusCode: 401, message: 'Unauthorized', error: 'Unauthorized' }));
          return;
        }
        if (path === '/api/v1/rfp/opportunities/OPP-BAD/requirements') {
          res.writeHead(500, { 'Content-Type': 'text/plain' });
          res.end('not-json{{{');
          return;
        }
        if (path === '/api/v1/rfp/opportunities/OPP-OK/requirements') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify([{ id: 'req-1', title: 'UPI', productTsp: 'UPI' }]));
          return;
        }
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ statusCode: 404, message: 'Not Found' }));
      });
    });
    upstreamBase = await listen(upstream);
    // Auth Service stand-in: session_id=ok is signed-in user 3 (Pre-Sales)
    auth = http.createServer((req, res) => {
      const signedIn = req.url === '/api/me' && (req.headers.cookie ?? '').includes('session_id=ok');
      res.writeHead(signedIn ? 200 : 401, { 'Content-Type': 'application/json' });
      res.end(signedIn ? JSON.stringify({ id: '3', roles: ['presales'], approvalActorId: null }) : '{}');
    });
    authBase = await listen(auth);
    app = express();
    attachGatewayProxy(app, testGatewayConfig(upstreamBase, authBase), { log: jest.fn() } as never);
  });

  afterEach(async () => {
    await new Promise<void>((resolve) => upstream.close(() => resolve()));
    await new Promise<void>((resolve) => auth.close(() => resolve()));
  });

  it('refuses a call without a session and never reaches the service', async () => {
    const res = await request(app).get('/api/v1/rfp/opportunities/OPP-OK/requirements').set('X-User-Id', '3').expect(401);
    expect(res.body).toMatchObject({ statusCode: 401, message: 'Sign in to continue' });
    expect(lastUpstream).toBeNull();
  });

  it('sends the session user, not the user id the caller claims, with a signed identity', async () => {
    await request(app).get('/api/v1/rfp/opportunities/OPP-OK/requirements').set('Cookie', 'session_id=ok').set('X-User-Id', '2').set('X-Actor-Id', 'actor-pnl-head').expect(200);
    expect(lastUpstream?.headers['x-user-id']).toBe('3');
    expect(lastUpstream?.headers['x-actor-id']).toBeUndefined();
    expect(lastUpstream?.headers['x-dealpulse-identity']).toMatch(/^v1\./);
  });

  it('forwards GET successfully and preserves JSON body', async () => {
    const res = await request(app)
      .get('/api/v1/rfp/opportunities/OPP-OK/requirements')
      .set('Cookie', 'session_id=ok')
      .set('X-User-Id', '3')
      .set('X-Correlation-Id', 'corr-42')
      .expect(200);
    expect(res.body).toEqual([{ id: 'req-1', title: 'UPI', productTsp: 'UPI' }]);
    expect(lastUpstream?.url).toBe('/api/v1/rfp/opportunities/OPP-OK/requirements');
    expect(lastUpstream?.headers['x-user-id']).toBe('3');
    expect(lastUpstream?.headers['x-correlation-id']).toBe('corr-42');
  });

  it('forwards empty list for missing opportunity data (upstream 200 [])', async () => {
    const res = await request(app)
      .get('/api/v1/rfp/opportunities/OPP-MISSING/requirements')
      .set('Cookie', 'session_id=ok')
      .expect(200);
    expect(res.body).toEqual([]);
  });

  it('passes through upstream 401 unauthorized', async () => {
    const res = await request(app)
      .get('/api/v1/rfp/opportunities/OPP-UNAUTH/requirements')
      .set('Cookie', 'session_id=ok')
      .expect(401);
    expect(res.body).toMatchObject({ statusCode: 401, error: 'Unauthorized' });
  });

  it('passes through malformed upstream error bodies', async () => {
    const res = await request(app)
      .get('/api/v1/rfp/opportunities/OPP-BAD/requirements')
      .set('Cookie', 'session_id=ok')
      .expect(500);
    expect(res.text).toBe('not-json{{{');
  });

  it('returns 502 when RFP service is unavailable', async () => {
    await new Promise<void>((resolve) => upstream.close(() => resolve()));
    const deadApp = express();
    attachGatewayProxy(deadApp, testGatewayConfig('http://127.0.0.1:9', authBase), { log: jest.fn() } as never);
    const res = await request(deadApp)
      .get('/api/v1/rfp/opportunities/OPP-OK/requirements')
      .set('Cookie', 'session_id=ok')
      .expect(502);
    expect(res.body).toMatchObject({ statusCode: 502, error: 'Bad Gateway' });
  });
});