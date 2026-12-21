import { useMemo, useState } from 'react';
import { layoutForRole } from '../config/dashboardConfig.js';
import { useCxoDemo } from '../store/CxoDemo.jsx';
import KPICard from '../components/cxo/KPICard.jsx';
import PipelineChart from '../components/cxo/PipelineChart.jsx';
import OpportunityTable from '../components/cxo/OpportunityTable.jsx';
import RiskPanel from '../components/cxo/RiskPanel.jsx';
import { useNavigate } from '../router.jsx';
import {
  computeMetrics,
  productDistribution,
  ownerPerformance,
  pnlPerformance,
  clientAnalytics,
  commercialByProduct,
  toCr,
} from '../lib/cxoMetrics.js';
import { Badge } from '../components/ui.jsx';
import { OPEN_STAGES } from '../data/defaults.js';

function formatMetric(metric, format, metrics) {
  const raw = metrics[metric] ?? 0;
  if (format === 'cr') return `₹${toCr(raw)} Cr`;
  return String(raw);
}

function ProductBars({ opportunities, onProductClick }) {
  const rows = productDistribution(opportunities);
  const max = Math.max(1, ...rows.map((r) => r.value));

  return (
    <section className="panel col gap10">
      <h2 className="h2">Product-wise distribution</h2>
      {rows.map((r) => (
        <button
          key={r.product}
          type="button"
          className="qitem"
          style={{ display: 'grid', gridTemplateColumns: '120px 1fr 100px', gap: 12, alignItems: 'center' }}
          onClick={() => onProductClick?.(r.product)}
        >
          <span className="s13 w500">{r.product}</span>
          <div className="bar"><div style={{ width: `${(r.value / max) * 100}%` }} /></div>
          <span className="mono s13" style={{ textAlign: 'right' }}>₹{toCr(r.value)} Cr</span>
        </button>
      ))}
    </section>
  );
}

function ProductCards({ products, nav }) {
  return (
    <section className="panel col gap12">
      <h2 className="h2">Assigned products</h2>
      <div className="proj-grid">
        {products.map((p) => (
          <button
            key={p.id}
            type="button"
            className="panel proj-card qitem"
            onClick={() => nav(`/executive/products/${encodeURIComponent(p.id)}`)}
          >
            <h3 className="proj-title">{p.name}</h3>
            <span className="s12 muted">{p.vertical}</span>
            <span className="mono s14">₹{p.pipeline.toFixed(1)} Cr pipeline</span>
            <span className="s13">Won ₹{p.won.toFixed(1)} Cr · {p.openDeals} open</span>
            <Badge tone={p.health === 'At risk' ? 'amber' : p.health === 'Watch' ? 'blue' : 'green'}>{p.health}</Badge>
          </button>
        ))}
      </div>
    </section>
  );
}

function SimpleTable({ title, rows, columns }) {
  return (
    <section className="panel col gap10">
      <h2 className="h2">{title}</h2>
      <div className="tablewrap">
        <table>
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c.key}>{c.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={row[columns[0].key] || i}>
                {columns.map((c) => (
                  <td key={c.key} className={c.mono ? 'mono' : undefined}>
                    {c.money ? `₹${toCr(row[c.key])} Cr` : row[c.key]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function renderSection(sec, ctx) {
  switch (sec.type) {
    case 'pipelineChart':
      return <PipelineChart key={sec.id} opportunities={ctx.opportunities} onStageClick={ctx.onStageClick} />;
    case 'productBars':
      return (
        <ProductBars
          key={sec.id}
          opportunities={ctx.opportunities}
          onProductClick={(name) => {
            const prod = ctx.products.find((p) => p.name === name);
            if (prod) ctx.nav(`/executive/products/${encodeURIComponent(prod.id)}`);
          }}
        />
      );
    case 'productCards':
      return <ProductCards key={sec.id} products={ctx.products} nav={ctx.nav} />;
    case 'ownerTable':
      return (
        <SimpleTable
          key={sec.id}
          title={sec.title}
          rows={ctx.owners}
          columns={[
            { key: 'owner', label: 'Owner' },
            { key: 'deals', label: 'Open deals', mono: true },
            { key: 'pipeline', label: 'Pipeline', money: true },
            { key: 'weighted', label: 'Weighted', money: true },
            { key: 'won', label: 'Won', money: true },
          ]}
        />
      );
    case 'pnlTable':
      return (
        <SimpleTable
          key={sec.id}
          title={sec.title}
          rows={ctx.pnls}
          columns={[
            { key: 'pnlHead', label: 'P&L Head' },
            { key: 'deals', label: 'Open deals', mono: true },
            { key: 'pipeline', label: 'Pipeline', money: true },
            { key: 'decisionsPending', label: 'Pending decisions', mono: true },
          ]}
        />
      );
    case 'riskPanel':
      return <RiskPanel key={sec.id} opportunities={ctx.opportunities} />;
    case 'opportunityTable':
      return (
        <div key={sec.id} id="cxo-opp-table">
          <OpportunityTable
            opportunities={ctx.opportunities}
            search={ctx.search}
            onSearchChange={ctx.setSearch}
            stageFilter={ctx.tableFilter}
            showProductFilter
            products={ctx.products}
            productFilter={ctx.productFilter}
            onProductFilter={ctx.setProductFilter}
          />
        </div>
      );
    case 'clientTable':
      return (
        <SimpleTable
          key={sec.id}
          title={sec.title}
          rows={ctx.clients}
          columns={[
            { key: 'client', label: 'Client' },
            { key: 'tier', label: 'Tier' },
            { key: 'deals', label: 'Deals', mono: true },
            { key: 'arr', label: 'ARR', money: true },
            { key: 'otf', label: 'One-time', money: true },
          ]}
        />
      );
    case 'commercialBars':
      return (
        <SimpleTable
          key={sec.id}
          title={sec.title}
          rows={ctx.commercial}
          columns={[
            { key: 'product', label: 'Product' },
            { key: 'arr', label: 'ARR', money: true },
            { key: 'otf', label: 'One-time fees', money: true },
          ]}
        />
      );
    case 'rfpTable':
      return (
        <SimpleTable
          key={sec.id}
          title={sec.title}
          rows={ctx.rfps}
          columns={[
            { key: 'name', label: 'Opportunity' },
            { key: 'rfpStatus', label: 'RFP status' },
            { key: 'closeDate', label: 'Close', mono: true },
          ]}
        />
      );
    case 'solutionTable':
      return (
        <SimpleTable
          key={sec.id}
          title={sec.title}
          rows={ctx.techRows}
          columns={[
            { key: 'name', label: 'Opportunity' },
            { key: 'solutionStatus', label: 'Solution' },
            { key: 'complianceStatus', label: 'Compliance' },
          ]}
        />
      );
    case 'techStatus':
      return (
        <section key={sec.id} className="panel col gap10">
          <h2 className="h2">{sec.title}</h2>
          {ctx.techRows.map((o) => (
            <p key={o.id} className="s14" style={{ margin: 0 }}>
              <span className="w500">{o.name}</span>
              <span className="muted"> — PoC: {o.pocStatus}</span>
              {o.blockers?.length > 0 && <span className="muted"> · Blockers: {o.blockers.join(', ')}</span>}
            </p>
          ))}
        </section>
      );
    default:
      return null;
  }
}

export default function ConfigurableDashboard() {
  const { role, opportunities, products, tableFilter, setTableFilter, search, setSearch } = useCxoDemo();
  const nav = useNavigate();
  const layout = layoutForRole(role);
  const [productFilter, setProductFilter] = useState(null);

  const metrics = useMemo(() => {
    const m = computeMetrics(opportunities);
    m.assignedProductCount = products.length;
    return m;
  }, [opportunities, products]);

  const owners = ownerPerformance(opportunities);
  const pnls = pnlPerformance(opportunities);
  const clients = clientAnalytics(opportunities);
  const commercial = commercialByProduct(opportunities);
  const rfps = opportunities.filter((o) => o.tenderType === 'RFP');
  const techRows = opportunities.filter((o) => OPEN_STAGES.includes(o.stage));

  const onKpiClick = (kpi) => {
    if (kpi.filter) setTableFilter(kpi.filter);
    document.getElementById('cxo-opp-table')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const onStageClick = (stage) => {
    setTableFilter(stage);
    document.getElementById('cxo-opp-table')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const ctx = {
    opportunities,
    products,
    nav,
    setTableFilter,
    search,
    setSearch,
    tableFilter,
    productFilter,
    setProductFilter,
    owners,
    pnls,
    clients,
    commercial,
    rfps,
    techRows,
    onStageClick,
  };

  const chartSections = layout.sections.filter((s) => s.type === 'pipelineChart' || s.type === 'productBars');
  const otherSections = layout.sections.filter((s) => s.type !== 'pipelineChart' && s.type !== 'productBars');

  return (
    <>
      <div className="row wrap between gap16" style={{ alignItems: 'flex-end' }}>
        <div>
          <h1 className="h1">{layout.title}</h1>
          <p className="sub">{layout.subtitle} · {role} view · FY 26–27</p>
        </div>
      </div>

      <section className="kpis" aria-label="Key metrics">
        {layout.kpis.map((kpi) => (
          <KPICard
            key={kpi.id}
            label={kpi.label}
            value={formatMetric(kpi.metric, kpi.format, metrics)}
            sub={kpi.filter ? 'Click to filter table' : undefined}
            active={tableFilter === kpi.filter}
            onClick={kpi.filter ? () => onKpiClick(kpi) : undefined}
          />
        ))}
      </section>

      {chartSections.length > 0 && (
        <div className="two">
          {chartSections.map((sec) => renderSection(sec, ctx))}
        </div>
      )}
      {otherSections.map((sec) => renderSection(sec, ctx))}
    </>
  );
}