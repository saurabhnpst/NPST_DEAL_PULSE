/** CEO / CFO executive dashboard layout and copy (configuration-driven). */

export const EXECUTIVE_KPIS = [
  { id: 'pipelineValue', label: 'Total Pipeline Value', metric: 'pipelineValue', format: 'cr', filter: 'open' },
  { id: 'activeOpps', label: 'Active Opportunities', metric: 'openDeals', format: 'count', filter: 'open' },
  { id: 'fyDealSize', label: 'First-Year Deal Size', metric: 'fyDealSize', format: 'cr', filter: 'open' },
  { id: 'weightedPipeline', label: 'Weighted Pipeline', metric: 'weightedPipeline', format: 'cr', filter: 'open' },
  { id: 'wonValue', label: 'Closed Won Value', metric: 'wonValue', format: 'cr', filter: 'won' },
  { id: 'atRisk', label: 'At-Risk Deals', metric: 'atRiskCount', format: 'count', filter: 'atRisk' },
  { id: 'lostValue', label: 'Closed Lost Value', metric: 'lostValue', format: 'cr', filter: 'lost' },
];

export const EXECUTIVE_DASHBOARD = {
  title: 'Executive intelligence',
  subtitle: 'Organization-wide pipeline, bids, and competitive insight',
  sampleDataLabel: 'Illustrative sample data (INR) — replace with live API when available',
};