import { STAGES, stageMeta } from '../data/defaults.js';
import { dealTotal, openOpps, toCr, weighted } from './cxoMetrics.js';

const fmtAvail = (block, key = 'value') => {
  if (!block?.available) return '—';
  const v = block[key] ?? block.bidValue;
  if (v == null) return '—';
  return `₹${toCr(v)} Cr`;
};

export { fmtAvail, toCr, dealTotal, weighted };

export function computeLostValue(opportunities) {
  return opportunities
    .filter((o) => o.stage === 'Closed Lost')
    .reduce((s, o) => s + dealTotal(o), 0);
}

export function pipelineStageRows(opportunities) {
  const open = openOpps(opportunities);
  const totalPipeline = open.reduce((s, o) => s + dealTotal(o), 0) || 1;
  return STAGES.filter((s) => s.open).map((meta) => {
    const list = opportunities.filter((o) => o.stage === meta.name);
    const value = list.reduce((a, o) => a + dealTotal(o), 0);
    const ageingDays = list
      .map((o) => (o.stageEnteredDate ? daysSince(o.stageEnteredDate) : null))
      .filter((d) => d != null);
    const avgAge = ageingDays.length ? Math.round(ageingDays.reduce((a, b) => a + b, 0) / ageingDays.length) : null;
    return {
      stage: meta.name,
      count: list.length,
      value,
      pctPipeline: (value / totalPipeline) * 100,
      avgAgeDays: avgAge,
      probability: meta.prob,
    };
  });
}

function daysSince(iso) {
  const d = new Date(iso);
  const now = new Date();
  return Math.max(0, Math.floor((now - d) / 86400000));
}

export function productPerformanceRows(opportunities, productCatalog) {
  const names = productCatalog.map((p) => p.name);
  return names.map((product) => {
    const related = opportunities.filter((o) => (o.products || []).includes(product));
    const open = related.filter((o) => stageMeta(o.stage).open);
    const won = related.filter((o) => o.stage === 'Closed Won');
    const lost = related.filter((o) => o.stage === 'Closed Lost');
    const decided = won.length + lost.length;
    return {
      product,
      pipelineValue: open.reduce((s, o) => s + dealTotal(o) / (o.products?.length || 1), 0),
      activeCount: open.length,
      wonValue: won.reduce((s, o) => s + dealTotal(o) / (o.products?.length || 1), 0),
      fyDealSize: open.reduce(
        (s, o) => s + (dealTotal(o) / (o.products?.length || 1)), // PRD: ARR + One Time
        0
      ),
      winRate: decided > 0 ? Math.round((won.length / decided) * 100) : null,
    };
  });
}

export function pipelineContributionPct(rows) {
  const total = rows.reduce((s, r) => s + r.value, 0) || 1;
  return rows.map((r) => ({ ...r, sharePct: (r.value / total) * 100 }));
}

export function bidPriceDelta(npstBid, competitorBid) {
  if (!npstBid?.available || npstBid.value == null || !competitorBid?.available || competitorBid.bidValue == null) {
    return { absolute: null, percent: null };
  }
  const absolute = npstBid.value - competitorBid.bidValue;
  const percent = competitorBid.bidValue ? (absolute / competitorBid.bidValue) * 100 : null;
  return { absolute, percent };
}