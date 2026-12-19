import { useMemo, useState } from 'react';
import { EXECUTIVE_DASHBOARD, EXECUTIVE_KPIS } from '../config/dashboard/executiveDashboardConfig.js';
import { useCxoDemo } from '../store/CxoDemo.jsx';
import KPICard from '../components/cxo/KPICard.jsx';
import RiskPanel from '../components/cxo/RiskPanel.jsx';
import PipelineAnalytics from '../components/dashboard/PipelineAnalytics.jsx';
import ProductPerformanceCharts from '../components/dashboard/ProductPerformanceCharts.jsx';
import ExecutiveOpportunitySummary from '../components/dashboard/ExecutiveOpportunitySummary.jsx';
import WonLostBidIntelligence from '../components/dashboard/WonLostBidIntelligence.jsx';
import StrategicBidIntelligence from '../components/dashboard/StrategicBidIntelligence.jsx';
import BusinessOutlook from '../components/dashboard/BusinessOutlook.jsx';
import { computeMetrics } from '../lib/cxoMetrics.js';
import { toCr } from '../lib/executiveMetrics.js';
import { useNavigate } from '../router.jsx';
import { DEMO_USERS } from '../config/roleConfig.js';
import { stageMeta } from '../data/defaults.js';

function formatMetric(metric, format, metrics) {
  const raw = metrics[metric] ?? 0;
  if (format === 'cr') return `₹${toCr(raw)} Cr`;
  return String(raw);
}

export default function ExecutiveDashboard() {
  const { role, opportunities, products, tableFilter, setTableFilter, search, setSearch, dateRange, dateRangeOptions } = useCxoDemo();
  const nav = useNavigate();
  const [productFilter, setProductFilter] = useState(null);
  const [outcomeFilter, setOutcomeFilter] = useState('all');
  const [customerFilter, setCustomerFilter] = useState('');

  const metrics = useMemo(() => computeMetrics(opportunities), [opportunities]);
  const user = DEMO_USERS[role] || DEMO_USERS.CEO;
  const periodLabel = dateRangeOptions.find((d) => d.value === dateRange)?.label || 'FY 26–27';

  const filteredOpps = useMemo(() => {
    let list = opportunities;
    if (productFilter) list = list.filter((o) => (o.products || []).includes(productFilter));
    if (customerFilter.trim()) {
      const q = customerFilter.trim().toLowerCase();
      list = list.filter((o) => o.account.toLowerCase().includes(q));
    }
    if (outcomeFilter === 'won') list = list.filter((o) => o.stage === 'Closed Won');
    else if (outcomeFilter === 'lost') list = list.filter((o) => o.stage === 'Closed Lost');
    else if (outcomeFilter === 'open') list = list.filter((o) => stageMeta(o.stage).open);
    return list;
  }, [opportunities, productFilter, customerFilter, outcomeFilter]);

  const scrollToTable = () => {
    document.getElementById('executive-opp-table')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const onKpiClick = (kpi) => {
    if (kpi.filter) setTableFilter(kpi.filter);
    scrollToTable();
  };

  const onStageClick = (stage) => {
    setTableFilter(stage);
    scrollToTable();
  };

  const onProductClick = (name) => {
    setProductFilter(name);
    setTableFilter('open');
    scrollToTable();
  };

  const onAlertClick = (alert) => {
    if (alert.filter) setTableFilter(alert.filter);
    nav(`/executive/opportunities/${encodeURIComponent(alert.id)}`);
  };

  return (
    <>
      <div className="row wrap between gap16" style={{ alignItems: 'flex-end' }}>
        <div>
          <h1 className="h1">{EXECUTIVE_DASHBOARD.title}</h1>
          <p className="sub">
            {EXECUTIVE_DASHBOARD.subtitle} · {user.title} · {periodLabel}
          </p>
          <p className="banner s13" style={{ marginTop: 8 }}>{EXECUTIVE_DASHBOARD.sampleDataLabel}</p>
        </div>
        <ExecFilters
          products={products}
          productFilter={productFilter}
          onProduct={setProductFilter}
          tableFilter={tableFilter}
          onStage={setTableFilter}
          outcomeFilter={outcomeFilter}
          onOutcome={setOutcomeFilter}
          customerFilter={customerFilter}
          onCustomer={setCustomerFilter}
        />
      </div>

      <section className="kpis" aria-label="Executive KPIs">
        {EXECUTIVE_KPIS.map((kpi) => (
          <KPICard
            key={kpi.id}
            label={kpi.label}
            value={formatMetric(kpi.metric, kpi.format, metrics)}
            sub={kpi.filter ? 'View matching opportunities' : undefined}
            active={tableFilter === kpi.filter}
            onClick={kpi.filter ? () => onKpiClick(kpi) : undefined}
          />
        ))}
      </section>

      <PipelineAnalytics opportunities={filteredOpps} onStageClick={onStageClick} />

      <ProductPerformanceCharts opportunities={opportunities} products={products} onProductClick={onProductClick} />

      <RiskPanel opportunities={opportunities} />

      <ExecutiveOpportunitySummary
        opportunities={filteredOpps}
        search={search}
        onSearchChange={setSearch}
        stageFilter={tableFilter}
        showProductFilter
        products={products}
        productFilter={productFilter}
        onProductFilter={setProductFilter}
      />

      <WonLostBidIntelligence filterOutcome={outcomeFilter === 'won' || outcomeFilter === 'lost' ? outcomeFilter : 'all'} />

      <StrategicBidIntelligence />

      <BusinessOutlook opportunities={opportunities} metrics={metrics} onAlertClick={onAlertClick} />
    </>
  );
}

function ExecFilters({
  products,
  productFilter,
  onProduct,
  tableFilter,
  onStage,
  outcomeFilter,
  onOutcome,
  customerFilter,
  onCustomer,
}) {
  return (
    <div className="row wrap gap8 cxo-filters">
      <select className="in sm" aria-label="Product" value={productFilter || ''} onChange={(e) => onProduct(e.target.value || null)}>
        <option value="">All products</option>
        {products.map((p) => (
          <option key={p.id} value={p.name}>{p.name}</option>
        ))}
      </select>
      <select className="in sm" aria-label="Stage" value={tableFilter === 'all' ? '' : tableFilter} onChange={(e) => onStage(e.target.value || 'all')}>
        <option value="">All stages</option>
        <option value="open">Open pipeline</option>
        <option value="won">Closed Won</option>
        <option value="lost">Closed Lost</option>
        <option value="atRisk">At risk</option>
      </select>
      <select className="in sm" aria-label="Outcome filter for bids" value={outcomeFilter} onChange={(e) => onOutcome(e.target.value)}>
        <option value="all">All outcomes</option>
        <option value="open">Open only</option>
        <option value="won">Won only</option>
        <option value="lost">Lost only</option>
      </select>
      <input
        className="in sm"
        type="search"
        placeholder="Customer filter"
        aria-label="Customer"
        value={customerFilter}
        onChange={(e) => onCustomer(e.target.value)}
      />
    </div>
  );
}