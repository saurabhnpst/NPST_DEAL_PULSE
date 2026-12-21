export const CXO_SAMPLE_LABEL =
  'Illustrative sample data for product intelligence prototype — not verified business facts.';

export const CXO_KPIS = [
  { id: 'openDeals', label: 'Active opportunities', metric: 'openDeals', format: 'count', filter: 'open' },
  { id: 'pipelineValue', label: 'Total pipeline value', metric: 'pipelineValue', format: 'cr', filter: 'open' },
  { id: 'weightedPipeline', label: 'Weighted pipeline', metric: 'weightedPipeline', format: 'cr', filter: 'open' },
  { id: 'wonValue', label: 'Closed won value', metric: 'wonValue', format: 'cr', filter: 'won' },
  { id: 'lostValue', label: 'Closed lost value', metric: 'lostValue', format: 'cr', filter: 'lost' },
  { id: 'fyDealSize', label: 'First-year deal size (open)', metric: 'fyDealSize', format: 'cr', filter: 'open' },
  { id: 'atRisk', label: 'At-risk opportunities', metric: 'atRiskCount', format: 'count', filter: 'atRisk' },
  { id: 'rfpActive', label: 'RFP / tender opportunities', metric: 'rfpOpenCount', format: 'count', filter: 'rfp' },
];