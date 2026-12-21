// Dashboard section definitions per role — drives a single ConfigurableDashboard renderer.

const EXEC_KPIS = [
  { id: 'pipelineValue', label: 'Pipeline Value', metric: 'pipelineValue', format: 'cr', filter: 'open' },
  { id: 'openDeals', label: 'Open Deals', metric: 'openDeals', format: 'count', filter: 'open' },
  { id: 'fyDealSize', label: 'First-Year Deal Size', metric: 'fyDealSize', format: 'cr', filter: 'open' },
  { id: 'weightedPipeline', label: 'Weighted Pipeline', metric: 'weightedPipeline', format: 'cr', filter: 'open' },
  { id: 'wonValue', label: 'Won Value', metric: 'wonValue', format: 'cr', filter: 'won' },
  { id: 'atRisk', label: 'At-Risk Deals', metric: 'atRiskCount', format: 'count', filter: 'atRisk' },
];

export const DASHBOARD_LAYOUT = {
  executive: {
    title: 'Executive overview',
    subtitle: 'Organization-wide pipeline and performance',
    kpis: EXEC_KPIS,
    sections: [
      { id: 'pipelineByStage', type: 'pipelineChart', title: 'Pipeline by stage', span: 1 },
      { id: 'productDistribution', type: 'productBars', title: 'Product-wise business distribution', span: 1 },
      { id: 'attention', type: 'riskPanel', title: 'Deals requiring attention' },
      { id: 'opportunities', type: 'opportunityTable', title: 'Opportunities', searchable: true },
    ],
  },
  cpo: {
    title: 'Product portfolio',
    subtitle: 'Assigned products · performance and pipeline',
    kpis: [
      { id: 'assignedProducts', label: 'Assigned products', metric: 'assignedProductCount', format: 'count' },
      { id: 'productPipeline', label: 'Product pipeline', metric: 'pipelineValue', format: 'cr', filter: 'open' },
      { id: 'productWon', label: 'Won value', metric: 'wonValue', format: 'cr', filter: 'won' },
      { id: 'openOpps', label: 'Open opportunities', metric: 'openDeals', format: 'count', filter: 'open' },
    ],
    sections: [
      { id: 'productOverview', type: 'productCards', title: 'Assigned product overview' },
      { id: 'productAnalytics', type: 'productBars', title: 'Product performance' },
      { id: 'productPipeline', type: 'pipelineChart', title: 'Product-wise pipeline', span: 1 },
      { id: 'associatedOpps', type: 'opportunityTable', title: 'Associated opportunities', searchable: true },
    ],
  },
  cbo: {
    title: 'Commercial overview',
    subtitle: 'ARR, one-time fees, and client analytics',
    kpis: [
      { id: 'commercialPipeline', label: 'Commercial pipeline', metric: 'pipelineValue', format: 'cr', filter: 'open' },
      { id: 'arr', label: 'ARR (open)', metric: 'arrOpen', format: 'cr', filter: 'open' },
      { id: 'otf', label: 'One-time fees (open)', metric: 'otfOpen', format: 'cr', filter: 'open' },
      { id: 'clients', label: 'Active clients', metric: 'clientCount', format: 'count' },
    ],
    sections: [
      { id: 'businessOverview', type: 'productCards', title: 'Assigned business lines' },
      { id: 'clientAnalytics', type: 'clientTable', title: 'Client-wise analytics' },
      { id: 'productCommercial', type: 'commercialBars', title: 'Product-wise ARR & OTF' },
      { id: 'associatedOpps', type: 'opportunityTable', title: 'Associated opportunities', searchable: true },
    ],
  },
  cto: {
    title: 'Technology pipeline',
    subtitle: 'RFP, solution, compliance and delivery readiness',
    kpis: [
      { id: 'techPipeline', label: 'Technical pipeline', metric: 'pipelineValue', format: 'cr', filter: 'open' },
      { id: 'rfpActive', label: 'Active RFPs', metric: 'rfpActive', format: 'count' },
      { id: 'blockers', label: 'Technical blockers', metric: 'blockerCount', format: 'count' },
      { id: 'pocProgress', label: 'Demo / PoC in flight', metric: 'pocCount', format: 'count' },
    ],
    sections: [
      { id: 'productTech', type: 'productCards', title: 'Assigned products' },
      { id: 'rfpStatus', type: 'rfpTable', title: 'RFP status' },
      { id: 'solutionCompliance', type: 'solutionTable', title: 'Solution & compliance status' },
      { id: 'pocBlockers', type: 'techStatus', title: 'Demo / PoC and blockers' },
      { id: 'associatedOpps', type: 'opportunityTable', title: 'Technical opportunity pipeline', searchable: true },
    ],
  },
};

export function layoutForRole(roleKey) {
  const meta = { CEO: 'executive', CFO: 'executive', CPO: 'cpo', CBO: 'cbo', CTO: 'cto' }[roleKey] || 'executive';
  return DASHBOARD_LAYOUT[meta];
}