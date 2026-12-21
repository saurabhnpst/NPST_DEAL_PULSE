import test from 'node:test';
import assert from 'node:assert/strict';
import { applySelectionsToLead, matchPicklist } from './requirementSelectionMapper.js';

const empty = { productTsp: '', module: '', productTsp2: '—', module2: '', productTsp3: '—', module3: '', productTsp4: '—', module4: '' };
const sel = (productName, modules = [], requirementCount = 1) => ({
  productId: productName, productName, requirementCount,
  modules: modules.map((m) => ({ moduleId: m, moduleName: m })),
});

test('catalogue names match lead picklists ignoring case, spacing and bracketed descriptions only', () => {
  assert.equal(matchPicklist('Superapp', ['UPI', 'Super App']), 'Super App');
  assert.equal(matchPicklist('Qynx', ['QYNX']), 'QYNX');
  assert.equal(matchPicklist('MMS', ['MMS (Merchant Management Suite)']), 'MMS (Merchant Management Suite)');
  assert.equal(matchPicklist('TMS', ['MMS (Merchant Management Suite)', 'UPI']), null);
});

test('fills empty slots in order and keeps matched modules', () => {
  const r = applySelectionsToLead([sel('UPI', ['Issuer Switch']), sel('BBPS', ['Operating Unit'])], empty);
  assert.deepEqual(r.values, { productTsp: 'UPI', module: 'Issuer Switch', productTsp2: 'BBPS', module2: 'Operating Unit' });
  assert.deepEqual(r.applied, ['UPI', 'BBPS']);
  assert.deepEqual(r.flagged, []);
});

test('products and modules not in the lead form are flagged, never invented', () => {
  const r = applySelectionsToLead([sel('ONDC'), sel('TMS'), sel('UPI', ['Made-up Module'])], empty);
  assert.deepEqual(r.values, { productTsp: 'UPI' });
  assert.deepEqual(r.flagged.map((f) => f.name), ['ONDC', 'TMS', 'UPI › Made-up Module']);
});

test('keeps what the user already entered and merges modules into the same product', () => {
  const form = { ...empty, productTsp: 'UPI', module: 'TPAP' };
  const r = applySelectionsToLead([sel('upi', ['Issuer Switch', 'TPAP'])], form);
  assert.deepEqual(r.values, { productTsp: 'UPI', module: 'TPAP; Issuer Switch' });
});

test('products only in the primary list cannot take slots 2-4', () => {
  const form = { ...empty, productTsp: 'UPI' };
  const r = applySelectionsToLead([sel('Evok')], form);
  assert.deepEqual(r.values, {});
  assert.equal(r.flagged[0].name, 'Evok');
  assert.match(r.flagged[0].reason, /only as the first Product TSP, which already holds UPI/);
});

test('seeded catalogue: TMS and ONDC are never in the lead list; primary-only products get an accurate reason', () => {
  const seeded = ['MMS', 'TMS', 'UPI', 'IMPS', 'Superapp', 'BBPS', 'RIDP', 'Qynx', 'Evok', 'ONDC'];
  const flagged = applySelectionsToLead(seeded.map((n) => sel(n)), empty).flagged;
  assert.deepEqual(flagged.filter((f) => /Not in the lead form/.test(f.reason)).map((f) => f.name), ['TMS', 'ONDC']);
  // MMS takes slot 1 (first in the list); RIDP and Evok can only use slot 1, so they need a manual swap
  assert.deepEqual(flagged.filter((f) => /only as the first Product TSP/.test(f.reason)).map((f) => f.name), ['RIDP', 'Evok']);
});

test('no selections → nothing changes (lead can still be saved)', () => {
  assert.deepEqual(applySelectionsToLead([], empty), { values: {}, applied: [], flagged: [] });
});
