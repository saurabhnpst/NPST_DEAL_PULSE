/** Competitor intelligence (sample). Win/loss counts derived from mock bid history where known. */

export const MOCK_COMPETITORS = [
  {
    id: 'comp-mindgate',
    name: 'Mindgate',
    products: ['UPI', 'IMPS', 'BBPS'],
    historicalWins: 3,
    historicalLossesVsNpst: 1,
    typicalCommercialTerms: 'Volume-linked rebates; multi-year AMC bundles',
    technicalScopeNotes: 'Issuer/acquiring switches; large PSU references',
    sampleWinningBids: [
      { tender: 'UPI issuer and merchant stack', value: 172000000, available: true, product: 'UPI' },
    ],
  },
  {
    id: 'comp-finacus',
    name: 'Finacus',
    products: ['BBPS', 'IMPS'],
    historicalWins: 2,
    historicalLossesVsNpst: 0,
    typicalCommercialTerms: 'Aggressive milestone billing; shorter PoC windows',
    technicalScopeNotes: 'BOU/COU; utility sector footprint',
    sampleWinningBids: [
      { tender: 'BBPS BOU platform', value: 91000000, available: true, product: 'BBPS' },
    ],
  },
  {
    id: 'comp-fss',
    name: 'FSS',
    products: ['Superapp', 'UPI'],
    historicalWins: 2,
    historicalLossesVsNpst: 1,
    typicalCommercialTerms: 'Incumbent pricing; not always disclosed',
    technicalScopeNotes: 'Digital banking shells; telco partnerships',
    sampleWinningBids: [],
  },
  {
    id: 'comp-transitpay',
    name: 'TransitPay',
    products: ['MMS', 'TMS'],
    historicalWins: 1,
    historicalLossesVsNpst: 0,
    typicalCommercialTerms: 'Capex-heavy first year; AMC taper',
    technicalScopeNotes: 'AFC integrations; gate offline sync',
    sampleWinningBids: [],
  },
  {
    id: 'comp-razorpay',
    name: 'Razorpay',
    products: ['UPI'],
    historicalWins: 1,
    historicalLossesVsNpst: 0,
    typicalCommercialTerms: 'Platform fee model',
    technicalScopeNotes: 'Aggregator-led deployments',
    sampleWinningBids: [],
  },
];

/** Advisory text only — not verified facts. */
export const MOCK_BID_INSIGHTS = [
  {
    id: 'ins-1',
    type: 'commercial',
    text: 'In recent UPI issuer tenders, winning bids clustered 6–9% below NPST TCV where competitor AMC was bundled.',
    aiGenerated: true,
  },
  {
    id: 'ins-2',
    type: 'technical',
    text: 'BBPS BOU losses correlated with incumbency at the customer group; technical scores were comparable.',
    aiGenerated: true,
  },
  {
    id: 'ins-3',
    type: 'future',
    text: 'For utility-sector BBPS RFPs, consider matching milestone weighting and highlighting reconciliation SLAs.',
    aiGenerated: true,
  },
];

export const MOCK_OUTCOME_TRENDS = [
  { period: '2025 Q1', won: 1, lost: 0, wonValue: 35000000, lostValue: 0 },
  { period: '2025 Q2', won: 0, lost: 1, wonValue: 0, lostValue: 220000000 },
  { period: '2025 Q3', won: 0, lost: 1, wonValue: 0, lostValue: 98000000 },
  { period: '2025 Q4', won: 0, lost: 1, wonValue: 0, lostValue: 185000000 },
  { period: '2026 Q1', won: 1, lost: 0, wonValue: 55000000, lostValue: 0 },
];