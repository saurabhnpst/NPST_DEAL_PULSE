import { productPerformanceRows, toCr } from '../../lib/executiveMetrics.js';

function BarRow({ label, value, max, suffix, onClick }) {
  return (
    <button
      type="button"
      className="qitem"
      style={{ display: 'grid', gridTemplateColumns: '100px 1fr 100px', gap: 12, alignItems: 'center' }}
      onClick={onClick}
    >
      <span className="s13 w500">{label}</span>
      <div className="bar"><div style={{ width: `${(value / max) * 100}%` }} /></div>
      <span className="mono s13" style={{ textAlign: 'right' }}>{suffix}</span>
    </button>
  );
}

export default function ProductPerformanceCharts({ opportunities, products, onProductClick }) {
  const rows = productPerformanceRows(opportunities, products);
  const maxPipe = Math.max(1, ...rows.map((r) => r.pipelineValue));
  const maxWon = Math.max(1, ...rows.map((r) => r.wonValue));
  const maxFy = Math.max(1, ...rows.map((r) => r.fyDealSize));
  const maxCount = Math.max(1, ...rows.map((r) => r.activeCount));

  return (
    <section className="panel col gap14">
      <div>
        <h2 className="h2">Product performance</h2>
        <p className="s13 muted" style={{ margin: '4px 0 0' }}>Charts only · product names from portfolio data</p>
      </div>
      <div className="chart-grid-2">
        <div className="col gap8">
          <h3 className="s14 w600">Pipeline value by product</h3>
          {rows.map((r) => (
            <BarRow
              key={`p-${r.product}`}
              label={r.product}
              value={r.pipelineValue}
              max={maxPipe}
              suffix={`₹${toCr(r.pipelineValue)} Cr`}
              onClick={() => onProductClick?.(r.product)}
            />
          ))}
        </div>
        <div className="col gap8">
          <h3 className="s14 w600">Active opportunities</h3>
          {rows.map((r) => (
            <BarRow
              key={`c-${r.product}`}
              label={r.product}
              value={r.activeCount}
              max={maxCount}
              suffix={String(r.activeCount)}
              onClick={() => onProductClick?.(r.product)}
            />
          ))}
        </div>
        <div className="col gap8">
          <h3 className="s14 w600">Closed Won value</h3>
          {rows.map((r) => (
            <BarRow
              key={`w-${r.product}`}
              label={r.product}
              value={r.wonValue}
              max={maxWon}
              suffix={`₹${toCr(r.wonValue)} Cr`}
              onClick={() => onProductClick?.(r.product)}
            />
          ))}
        </div>
        <div className="col gap8">
          <h3 className="s14 w600">First-year deal size (open)</h3>
          {rows.map((r) => (
            <BarRow
              key={`f-${r.product}`}
              label={r.product}
              value={r.fyDealSize}
              max={maxFy}
              suffix={`₹${toCr(r.fyDealSize)} Cr`}
              onClick={() => onProductClick?.(r.product)}
            />
          ))}
        </div>
      </div>
      <div className="col gap8">
        <h3 className="s14 w600">Win rate by product (historical sample)</h3>
        {rows.map((r) => (
          <motionlessWinRate key={`wr-${r.product}`} product={r.product} rate={r.winRate} />
        ))}
      </div>
    </section>
  );
}

function motionlessWinRate({ product, rate }) {
  const pct = rate != null ? rate : 0;
  const label = rate != null ? `${rate}%` : '—';
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '100px 1fr 48px', gap: 12, alignItems: 'center' }}>
      <span className="s13">{product}</span>
      <div className="bar"><div style={{ width: rate != null ? `${pct}%` : '0%', background: '#168A70' }} /></div>
      <span className="mono s13">{label}</span>
    </div>
  );
}