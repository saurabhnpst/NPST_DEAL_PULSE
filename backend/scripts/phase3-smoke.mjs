#!/usr/bin/env node
/**
 * Phase 3 gateway smoke + workflow probes (services must be running).
 * GATEWAY=http://localhost:3010 node scripts/phase3-smoke.mjs
 */
const GATEWAY = (process.env.GATEWAY || 'http://localhost:3010').replace(/\/$/, '');
const FETCH_TIMEOUT_MS = Number(process.env.SMOKE_TIMEOUT_MS || 60_000);

async function req(method, url, { body, headers = {} } = {}) {
  const init = { method, headers: { ...headers } };
  if (body !== undefined) {
    init.headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), FETCH_TIMEOUT_MS);
  const res = await fetch(url, { ...init, signal: ac.signal }).finally(() => clearTimeout(timer));
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = text.slice(0, 300);
  }
  return { status: res.status, ok: res.ok, json };
}

const rows = [];
function record(name, status, detail = '') {
  const mark = status === 'PASS' ? 'PASS' : status === 'PARTIAL' ? 'PARTIAL' : status === 'BLOCKED' ? 'BLOCKED' : 'FAIL';
  rows.push({ name, status: mark, detail });
  console.log(`${mark} ${name}${detail ? ` — ${detail}` : ''}`);
}

async function main() {
  console.log(`Gateway: ${GATEWAY}\n`);

  const h = await req('GET', `${GATEWAY}/health`).catch((e) => ({ ok: false, status: 0, json: e.message }));
  record('GET /health', h.ok ? 'PASS' : 'FAIL', String(h.status));

  const ready = await req('GET', `${GATEWAY}/health/ready`);
  record('GET /health/ready', ready.ok ? 'PASS' : ready.status === 503 ? 'PARTIAL' : 'FAIL', String(ready.status));

  const docs = await req('GET', `${GATEWAY}/api/docs/`);
  record('Swagger hub UI', docs.status === 200 || docs.status === 301 ? 'PASS' : 'FAIL', String(docs.status));

  const oai = await req('GET', `${GATEWAY}/api/openapi/leads.json`);
  record('OpenAPI leads.json', oai.ok ? 'PASS' : 'FAIL', String(oai.status));

  for (const [name, path] of [
    ['leads', '/api/v1/leads?limit=1'],
    ['opportunities', '/api/v1/opportunities?limit=1'],
    ['rfps', '/api/v1/rfps?limit=1'],
    ['frameworks', '/api/v1/frameworks'],
    ['assignments', '/api/v1/assignments'],
  ]) {
    const r = await req('GET', `${GATEWAY}${path}`);
    record(`GET ${path}`, r.ok ? 'PASS' : 'FAIL', `${r.status}`);
  }

  const approvalHeaders = process.env.APPROVAL_MOCK_TOKEN
    ? { 'x-mock-token': process.env.APPROVAL_MOCK_TOKEN }
    : { 'x-actor-id': process.env.SMOKE_ACTOR_ID || 'actor-pnl-head' };
  const approvals = await req('GET', `${GATEWAY}/api/v1/approvals`, { headers: approvalHeaders });
  record(
    'GET /api/v1/approvals',
    approvals.status === 403 && !process.env.APPROVAL_MOCK_TOKEN && !process.env.SMOKE_ACTOR_ID
      ? 'PARTIAL'
      : approvals.ok
        ? 'PASS'
        : 'FAIL',
    approvals.status === 403 ? 'set APPROVAL_MOCK_TOKEN or SMOKE_ACTOR_ID' : String(approvals.status),
  );

  if (process.env.SMOKE_WORKFLOW !== '0') {
    const ts = Date.now();
    const actorSales = 'actor-sales-manager';
    const actorPnl = 'actor-pnl-head';
    const create = await req('POST', `${GATEWAY}/api/v1/leads`, {
      headers: { 'x-user-id': '1' },
      body: {
        company: 'Smoke Workflow Co',
        firstName: 'Smoke',
        lastName: 'Test',
        email: `smoke-workflow-${ts}@example.com`,
        productTsp: 'UPI',
        leadSource: 'Direct',
      },
    });
    const leadId = create.json?.id;
    record(
      'Workflow: create lead',
      create.ok && leadId ? 'PASS' : 'FAIL',
      create.ok ? leadId : String(create.status),
    );
    if (leadId) {
      const working = await req('POST', `${GATEWAY}/api/v1/leads/${leadId}/working`, { headers: { 'x-user-id': '1' } });
      record('Workflow: move to Working', working.ok ? 'PASS' : 'FAIL', String(working.status));
      const assess = await req('POST', `${GATEWAY}/api/v1/leads/${leadId}/assess-need`, {
        headers: { 'x-user-id': '1' },
        body: { hasNeed: true },
      });
      record('Workflow: assess need', assess.ok ? 'PASS' : 'FAIL', String(assess.status));
      const submit = await req('POST', `${GATEWAY}/api/v1/approvals`, {
        headers: { 'x-actor-id': actorSales },
        body: {
          leadId,
          creatorId: actorSales,
          creatorRole: 'SALES_MANAGER',
          productVertical: 'TSP',
          teamId: 'default',
          territoryId: 'default',
          idempotencyKey: `smoke-${ts}`,
          nextApproverId: actorPnl,
        },
      });
      const approvalId = submit.json?.id;
      record(
        'Workflow: submit approval',
        submit.status === 201 && approvalId ? 'PASS' : 'FAIL',
        String(submit.status),
      );
      if (approvalId) {
        const approve = await req('POST', `${GATEWAY}/api/v1/approvals/${approvalId}/approve`, {
          headers: { 'x-actor-id': actorPnl },
          body: {},
        });
        record('Workflow: approve lead', approve.ok ? 'PASS' : 'FAIL', String(approve.status));
        const lead = await req('GET', `${GATEWAY}/api/v1/leads/${leadId}`);
        const qualified = lead.json?.status === 'Qualified';
        const opp = lead.json?.convertedOpportunityId;
        record(
          'Workflow: lead qualified + opportunity',
          qualified && opp ? 'PASS' : 'FAIL',
          qualified ? opp || 'missing opp id' : lead.json?.status || String(lead.status),
        );
      }
    }
  }

  console.log('\n--- summary ---');
  const fail = rows.filter((r) => r.status === 'FAIL').length;
  process.exit(fail ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});