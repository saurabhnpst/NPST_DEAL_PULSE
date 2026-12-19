import { productsForCxoRole } from '../config/mock/cxoProductMapping.js';
import { stageMeta } from '../data/defaults.js';

export const dealTotal = (o) => (Number(o.arr) || 0) + (Number(o.oneTime) || 0);
export const toCr = (v) => (v / 1e7).toFixed(1);
export const weighted = (o) => dealTotal(o) * (stageMeta(o.stage).prob / 100);

/** Products assigned to a CXO role via configuration. */
export function productsForRole(role) {
  return productsForCxoRole(role);
}

/** Opportunities visible when any line item product is assigned to the role. */
export function filterOpportunitiesForRole(role, opportunities) {
  const assigned = new Set(productsForRole(role) || []);
  if (!assigned.size) return [];
  return opportunities.filter((o) => (o.products || []).some((p) => assigned.has(p)));
}

export function filterByDateRange(opportunities, rangeKey) {
  if (!rangeKey || rangeKey === 'fy') return opportunities;
  const now = new Date();
  const cut = new Date(now);
  if (rangeKey === 'q1') cut.setMonth(cut.getMonth() - 3);
  else if (rangeKey === 'q2') cut.setMonth(cut.getMonth() - 6);
  else if (rangeKey === '90d') cut.setDate(cut.getDate() - 90);
  else return opportunities;
  return opportunities.filter((o) => !o.closeDate || new Date(o.closeDate) >= cut);
}

export function openOpps(opportunities) {
  return opportunities.filter((o) => stageMeta(o.stage).open);
}

export function computeMetrics(opportunities) {
  const open = openOpps(opportunities);
  const won = opportunities.filter((o) => o.stage === 'Closed Won');
  const atRisk = open.filter((o) => o.atRisk);
  const lost = opportunities.filter((o) => o.stage === 'Closed Lost');
  return {
    pipelineValue: open.reduce((s, o) => s + dealTotal(o), 0),
    openDeals: open.length,
    // PRD: Total Deal Size First Year = ARR + One Time
    fyDealSize: open.reduce((s, o) => s + dealTotal(o), 0),
    weightedPipeline: open.reduce((s, o) => s + weighted(o), 0),
    wonValue: won.reduce((s, o) => s + dealTotal(o), 0),
    lostValue: lost.reduce((s, o) => s + dealTotal(o), 0),
    atRiskCount: atRisk.length,
    arrOpen: open.reduce((s, o) => s + (Number(o.arr) || 0), 0),
    otfOpen: open.reduce((s, o) => s + (Number(o.oneTime) || 0), 0),
    clientCount: new Set(open.map((o) => o.account)).size,
    rfpActive: open.filter((o) => o.tenderType === 'RFP' && !['Not applicable', 'Accepted'].includes(o.rfpStatus)).length,
    rfpOpenCount: open.filter((o) => o.tenderType === 'RFP' || o.tenderType === 'Tender').length,
    blockerCount: open.reduce((s, o) => s + (o.blockers?.length || 0), 0),
    pocCount: open.filter((o) => ['In progress', 'Scheduled', 'Awaiting client'].includes(o.pocStatus)).length,
    assignedProductCount: 0,
  };
}

export function productDistribution(opportunities) {
  const map = {};
  for (const o of openOpps(opportunities)) {
    for (const p of o.products || []) {
      if (!map[p]) map[p] = { product: p, value: 0, count: 0 };
      map[p].value += dealTotal(o) / (o.products.length || 1);
      map[p].count += 1;
    }
  }
  return Object.values(map).sort((a, b) => b.value - a.value);
}

export function ownerPerformance(opportunities) {
  const map = {};
  for (const o of opportunities) {
    const key = o.owner || '—';
    if (!map[key]) map[key] = { owner: key, deals: 0, pipeline: 0, weighted: 0, won: 0 };
    if (stageMeta(o.stage).open) {
      map[key].deals += 1;
      map[key].pipeline += dealTotal(o);
      map[key].weighted += weighted(o);
    }
    if (o.stage === 'Closed Won') map[key].won += dealTotal(o);
  }
  return Object.values(map).sort((a, b) => b.pipeline - a.pipeline);
}

export function pnlPerformance(opportunities) {
  const map = {};
  for (const o of opportunities) {
    const key = o.pnlHead || '—';
    if (!map[key]) map[key] = { pnlHead: key, deals: 0, pipeline: 0, decisionsPending: 0 };
    if (stageMeta(o.stage).open) {
      map[key].deals += 1;
      map[key].pipeline += dealTotal(o);
      if (['Proposal', 'Negotiation'].includes(o.stage)) map[key].decisionsPending += 1;
    }
  }
  return Object.values(map);
}

export function clientAnalytics(opportunities) {
  const map = {};
  for (const o of openOpps(opportunities)) {
  const key = o.account;
    if (!map[key]) map[key] = { client: key, deals: 0, arr: 0, otf: 0, tier: o.clientTier };
    map[key].deals += 1;
    map[key].arr += Number(o.arr) || 0;
    map[key].otf += Number(o.oneTime) || 0;
  }
  return Object.values(map).sort((a, b) => b.arr + b.otf - (a.arr + a.otf));
}

export function commercialByProduct(opportunities) {
  const map = {};
  for (const o of openOpps(opportunities)) {
    for (const p of o.products || []) {
      if (!map[p]) map[p] = { product: p, arr: 0, otf: 0 };
      const share = 1 / (o.products.length || 1);
      map[p].arr += (Number(o.arr) || 0) * share;
      map[p].otf += (Number(o.oneTime) || 0) * share;
    }
  }
  return Object.values(map);
}