import { CXO_ROLE_META } from '../../config/mock/mockRoles.js';
import { assignedProductNames } from '../../lib/cxoDataAccess.js';
import { CXO_SAMPLE_LABEL } from '../../config/dashboard/cxoDashboardConfig.js';
import { formatDateTimeIST } from '../../lib/istDateTime.js';
import { useCxoDemo } from '../../store/CxoDemo.jsx';

export default function CxoDashboardLayout({ title, children, productFilter, onProductFilter, extraFilters }) {
  const { role, dateRange, dateRangeOptions, products } = useCxoDemo();
  const meta = CXO_ROLE_META[role] || { short: role, label: role };
  const portfolio = assignedProductNames(role).join(', ') || '—';
  const period = dateRangeOptions.find((d) => d.value === dateRange)?.label || '—';
  const updated = formatDateTimeIST(new Date());

  return (
    <>
      <header className="col gap8" style={{ marginBottom: 8 }}>
        <motionlessTitleBlock title={title} roleShort={meta.short} roleLabel={meta.label} portfolio={portfolio} period={period} updated={updated} />
        <p className="banner s13">{CXO_SAMPLE_LABEL}</p>
        <div className="row wrap gap10 cxo-filters">
          <select
            className="in sm"
            aria-label="Product filter"
            value={productFilter || ''}
            onChange={(e) => onProductFilter?.(e.target.value || null)}
          >
            <option value="">All assigned products</option>
            {products.map((p) => (
              <option key={p.id} value={p.name}>{p.name}</option>
            ))}
          </select>
          {extraFilters}
        </div>
      </header>
      {children}
    </>
  );
}

function motionlessTitleBlock({ title, roleShort, roleLabel, portfolio, period, updated }) {
  return (
    <div className="row wrap between gap16" style={{ alignItems: 'flex-end' }}>
      <div>
        <h1 className="h1">{title}</h1>
        <p className="sub">
          {roleLabel} ({roleShort}) · Portfolio: {portfolio}
        </p>
        <p className="s13 muted" style={{ margin: '4px 0 0' }}>
          Reporting period: {period} · Last updated {updated}
        </p>
      </div>
    </div>
  );
}