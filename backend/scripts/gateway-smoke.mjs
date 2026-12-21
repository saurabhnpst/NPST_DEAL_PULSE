#!/usr/bin/env node
/**
 * Gateway and direct health smoke (no secrets in output). Read-only: signs in, then only GETs.
 * Signs in with the local users in apps/auth-service/.env (AUTH_LOCAL_USERS).
 * Usage (from backend/): node scripts/gateway-smoke.mjs
 */
import { readFileSync } from 'fs';

const GATEWAY = (process.env.GATEWAY_URL || 'http://localhost:3010').replace(/\/$/, '');

const DIRECT = [
  ['auth', 'http://127.0.0.1:3001/api/v1/health'],
  ['lead', 'http://127.0.0.1:3002/api/v1/health'],
  ['opportunity', 'http://127.0.0.1:3003/api/v1/health'],
  ['rfp', 'http://127.0.0.1:3004/api/v1/health'],
  ['document', 'http://127.0.0.1:3005/api/v1/health'],
  ['approval', 'http://127.0.0.1:3006/api/v1/health'],
  ['assignment', 'http://127.0.0.1:3007/api/v1/health'],
  ['compliance', 'http://127.0.0.1:3008/api/v1/health'],
];

/** Business route and the role that reads it; each must answer 200 signed in and 401 signed out. */
const GATEWAY_PATHS = [
  ['/api/v1/leads?limit=1', 'sales'],
  ['/api/v1/opportunities?limit=1', 'sales'],
  ['/api/v1/rfps?limit=1', 'sales'],
  ['/api/v1/documents?limit=1', 'sales'],
  ['/api/v1/approvals', 'pl_head'],
  ['/api/v1/assignments?limit=1', 'presales'],
  ['/api/v1/handoffs?limit=1', 'presales'],
  ['/api/v1/frameworks', 'presales'],
];

async function signIn(role) {
  const raw = readFileSync('apps/auth-service/.env', 'utf8').match(/^AUTH_LOCAL_USERS=(.+)$/m)?.[1];
  const user = raw && JSON.parse(raw).find((u) => u.roles.includes(role));
  if (!user) throw new Error(`no local user with role ${role} in AUTH_LOCAL_USERS`);
  const res = await fetch(`${GATEWAY}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: user.username, password: user.password }),
  });
  if (!res.ok) throw new Error(`sign-in as ${role} failed: ${res.status}`);
  return res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
}

async function get(url, headers = {}) {
  const res = await fetch(url, { headers });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = text.slice(0, 100);
  }
  return { status: res.status, ok: res.ok, json };
}

const out = { direct: [], gateway: [], assignmentIntegrations: null, redis: null };
for (const [name, url] of DIRECT) {
  const r = await get(url).catch((e) => ({ ok: false, status: 0, json: e.message }));
  out.direct.push({ service: name, status: r.status, ok: r.ok });
  if (name === 'assignment' && r.ok && r.json?.integrations) {
    out.assignmentIntegrations = r.json.integrations;
  }
}

const gh = await get(`${GATEWAY}/health`).catch((e) => ({ ok: false, status: 0 }));
out.gateway.push({ check: 'GET /health', status: gh.status, ok: gh.ok });

const cookies = {};
for (const [path, role] of GATEWAY_PATHS) {
  const down = (e) => ({ status: 0, json: e.message });
  cookies[role] ??= await signIn(role);
  const signedIn = await get(`${GATEWAY}${path}`, { cookie: cookies[role] }).catch(down);
  const signedOut = await get(`${GATEWAY}${path}`).catch(down);
  out.gateway.push({ path, role, status: signedIn.status, signedOut: signedOut.status, ok: signedIn.status === 200 && signedOut.status === 401 });
}

out.redis = { port6379: await fetch('http://127.0.0.1:6379').then(() => true).catch(() => 'not-http-expected') };

const failed = [...out.direct, ...out.gateway].filter((d) => !d.ok).length;
console.log(JSON.stringify({ ok: failed === 0, ...out }, null, 2));
process.exit(failed ? 1 : 0);