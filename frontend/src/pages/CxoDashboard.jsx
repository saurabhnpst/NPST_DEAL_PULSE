import { useMemo, useState } from 'react';
import CxoDashboardLayout from '../components/cxo/CxoDashboardLayout.jsx';
import KPICard from '../components/cxo/KPICard.jsx';
import ProductPerformanceCharts from '../components/dashboard/ProductPerformanceCharts.jsx';
import ProductTrendCharts from '../components/cxo/ProductTrendCharts.jsx';
import PipelineAnalytics from '../components/dashboard/PipelineAnalytics.jsx';
import ExecutiveOpportunitySummary from '../components/dashboard/ExecutiveOpportunitySummary.jsx';
import WonLostBidIntelligence from '../components/dashboard/WonLostBidIntelligence.jsx';
import ProductDeliveryHistory from '../components/cxo/ProductDeliveryHistory.jsx';
import ProductFeatureInventory from '../components/cxo/ProductFeatureInventory.jsx';
import RfpRequirementComparison from '../components/cxo/RfpRequirementComparison.jsx';
import CapabilityCoverage from '../components/cxo/CapabilityCoverage.jsx';
import ProductGapAnalysis from '../components/cxo/ProductGapAnalysis.jsx';
import FeatureFeasibilityAssessment from '../components/cxo/FeatureFeasibilityAssessment.jsx';
import BidOutcomeAnalytics from '../components/cxo/BidOutcomeAnalytics.jsx';
import CompetitorAnalysis from '../components/cxo/CompetitorAnalysis.jsx';
import RiskPanel from '../components/cxo/RiskPanel.jsx';
import { CXO_KPIS } from '../config/dashboard/cxoDashboardConfig.js';
import { CXO_ROLE_META } from '../config/mock/mockRoles.js';
import { useCxoDemo } from '../store/CxoDemo.jsx';
import { computeMetrics, toCr } from '../lib/cxoMetrics.js';
import { filterByAssignedProducts } from '../lib/cxoDataAccess.js';
import { MOCK_BID_HISTORY } from '../data/mockBidHistory.js';
import { useNavigate } from '../router.jsx';

function formatMetric(metric, format, metrics) {
  const raw = metrics[metric] ?? 0;
  if (format === 'cr') return `₹${toCr(raw)} Cr`;
  return String(raw);
}

export default function CxoDashboard() {
  const { role, opportunities, products, tableFilter, setTableFilter, search, setSearch } = useCxoDemo();
  const nav = useNavigate();
  const [productFilter, setProductFilter] = useState(null);

  const filteredOpps = useMemo(() => {
    if (!productFilter) return opportunities;
    return opportunities.filter((o) => (o.products || []).includes(productFilter));
  }, [opportunities, productFilter]);

  const metrics = useMemo(() => computeMetrics(filteredOpps), [filteredOpps]);
  const bids = useMemo(() => filterByAssignedProducts(role, MOCK_BID_HISTORY), [role]);

  const meta = CXO_ROLE_META[role];
  const title = `${meta?.short || role} product intelligence`;
  const singleProduct = products.length === 1 ? products[0].name : null;

  const onKpiClick = (kpi) => {
    if (kpi.filter) setTableFilter(kpi.filter);
    document.getElementById('cxo-opp-summary')?.scrollIntoView({ behavior: 'smooth' });
  };

  const onStageClick = (stage) => {
    setTableFilter(stage);
    document.getElementById('cxo-opp-summary')?.scrollIntoView({ behavior: 'smooth' });
  };

  const onProductClick = (name) => {
    const prod = products.find((p) => p.name === name);
    if (prod) nav(`/executive/products/${encodeURIComponent(prod.id)}`);
    else setProductFilter(name);
  };

  return (
    <CxoDashboardLayout title={title} productFilter={productFilter} onProductFilter={setProductFilter}>
      <section className="kpis" aria-label="Executive KPIs">
        {CXO_KPIS.map((kpi) => (
          <KPICard
            key={kpi.id}
            label={kpi.label}
            value={formatMetric(kpi.metric, kpi.format, metrics)}
            sub={kpi.filter ? 'Filter opportunities below' : undefined}
            active={tableFilter === kpi.filter}
            onClick={kpi.filter ? () => onKpiClick(kpi) : undefined}
          />
        ))}
      </section>

      {singleProduct ? (
        <ProductTrendCharts productName={singleProduct} />
      ) : (
        <ProductPerformanceCharts opportunities={filteredOpps} products={products} onProductClick={onProductClick} />
      )}

      <ProductDeliveryHistory />
      <ProductFeatureInventory />

      <RfpRequirementComparison />
      <CapabilityCoverage />
      <ProductGapAnalysis />
      <FeatureFeasibilityAssessment />

      <PipelineAnalytics opportunities={filteredOpps} onStageClick={onStageClick} />

      <div id="cxo-opp-summary">
        <ExecutiveOpportunitySummary
          opportunities={filteredOpps}
          products={products}
          stageFilter={tableFilter}
          onSearchChange={setSearch}
          search={search}
          showProductFilter
          productFilter={productFilter}
          onProductFilter={setProductFilter}
          executive
        />
      </div>

      <BidOutcomeAnalytics bids={bids} />
      <WonLostBidIntelligence bids={bids} />
      <CompetitorAnalysis />
      <RiskPanel opportunities={filteredOpps} />
    </CxoDashboardLayout>
  );
}