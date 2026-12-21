#!/usr/bin/env node
/**
 * Checks every service .env: own database, local MySQL user, a real password, the same signing secret (no passwords printed).
 * Usage: from backend/ → node scripts/database-env-check.mjs
 */
import { createHash } from 'crypto';
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';

const expectedUser = 'dealpulse';
const expectedTls = 'DISABLED';
const localHosts = ['127.0.0.1', 'localhost'];
const backend = process.cwd();
const services = [
  { dir: 'assignment-service', dbKey: 'ASSIGNMENT_DB_NAME', expected: 'assignment_db', extra: ['RFP_SERVICE_URL', 'OPPORTUNITY_SERVICE_URL', 'AUTH_SERVICE_URL'] },
  { dir: 'lead-service', dbKey: 'DB_NAME', expected: 'lead_db', extra: [] },
  { dir: 'rfp-service', dbKey: 'DB_NAME', expected: 'rfp_db', extra: [] },
  { dir: 'opportunity-service', dbKey: 'OPPORTUNITY_DB_NAME', expected: 'opportunity_db', extra: ['AUTH_SERVICE_URL'] },
  { dir: 'approval-service', dbKey: 'APPROVAL_DB_NAME', expected: 'approval_db', extra: [] },
  { dir: 'document-service', dbKey: 'DB_NAME', expected: 'document_db', extra: [] },
  { dir: 'compliance-service', dbKey: 'DB_NAME', expected: 'compliance_db', extra: [] },
];
/** No database of their own; checked for the signing secret only. */
const noDbServices = ['api-gateway', 'auth-service'];
/** Fingerprints of INTERNAL_AUTH_SECRET per service: every process must hold the same value. */
const secretPrints = new Map();
const secretCheck = (env, dir) => {
  const secret = (env.INTERNAL_AUTH_SECRET || '').trim();
  if (secret.length < 32) return 'missing_or_short';
  secretPrints.set(dir, createHash('sha256').update(secret).digest('hex'));
  return 'set';
};

function parseEnv(path) {
  if (!existsSync(path)) return null;
  const out = {};
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const i = t.indexOf('=');
    if (i < 1) continue;
    out[t.slice(0, i)] = t.slice(i + 1);
  }
  return out;
}

const results = [];
let failures = 0;

for (const s of services) {
  const envPath = join(backend, 'apps', s.dir, '.env');
  const env = parseEnv(envPath);
  const row = { service: s.dir, envFile: existsSync(envPath) ? 'present' : 'MISSING' };
  if (!env) {
    row.status = 'FAIL';
    failures += 1;
    results.push(row);
    continue;
  }
  const db = (env[s.dbKey] || env.DB_NAME || '').trim();
  const user = (env.DB_USER || '').trim();
  const pw = env.DB_PASSWORD || '';
  const ssl = (env.DB_SSL_MODE || '').trim();
  const checks = {
    database: db === s.expected ? 'ok' : `expected ${s.expected}, got ${db || '(empty)'}`,
    user: user === expectedUser ? 'ok' : user === '' ? 'missing' : `unexpected (${user})`,
    password: pw === 'change_me' || pw === '' ? 'placeholder_or_empty' : 'set',
    tls: ssl === expectedTls ? 'ok' : ssl || 'unset',
    host: localHosts.includes((env.DB_HOST || '').trim()) ? 'ok' : 'not local',
    INTERNAL_AUTH_SECRET: secretCheck(env, s.dir),
  };
  let fail =
    checks.INTERNAL_AUTH_SECRET !== 'set' ||
    checks.tls !== 'ok' ||
    checks.database !== 'ok' ||
    checks.user !== 'ok' ||
    checks.password !== 'set' ||
    checks.host !== 'ok';
  for (const k of s.extra) {
    checks[k] = (env[k] || '').trim() ? 'ok' : 'missing';
    if (checks[k] !== 'ok') fail = true;
  }
  row.checks = checks;
  row.status = fail ? 'FAIL' : 'PASS';
  if (fail) failures += 1;
  results.push(row);
}

for (const dir of noDbServices) {
  const env = parseEnv(join(backend, 'apps', dir, '.env'));
  const checks = { INTERNAL_AUTH_SECRET: env ? secretCheck(env, dir) : 'env_missing' };
  const fail = checks.INTERNAL_AUTH_SECRET !== 'set';
  if (fail) failures += 1;
  results.push({ service: dir, checks, status: fail ? 'FAIL' : 'PASS' });
}

const sameSecret = new Set(secretPrints.values()).size === 1;
if (!sameSecret) failures += 1;
console.log(JSON.stringify({ failures, internalAuthSecretSameEverywhere: sameSecret, services: results }, null, 2));
process.exit(failures ? 1 : 0);