import { MOCK_PRODUCT_TRENDS } from '../../data/mock/mockProductTrends.js';
import { toCr } from '../../lib/cxoMetrics.js';

function TrendRow({ month, value, max, label }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '72px 1fr 88px', gap: 12, alignItems: 'center' }}>
      <span className="mono s12">{month}</span>
      <div className="bar"><div style={{ width: `${(value / max) * 100}%` }} /></div>
      <span className="mono s12" style={{ textAlign: 'right' }}>{label}</span>
    </div>
  );
}

/** Time-series performance when portfolio has a single assigned product (e.g. CPO / BBPS). */
export default function ProductTrendCharts({ productName }) {
  const series = MOCK_PRODUCT_TRENDS[productName];
  if (!series?.length) {
    return (
      <section className="panel col gap8">
        <h2 className="h2">Product performance over time</h2>
        <p className="muted s14">No trend sample for {productName}.</p>
      </section>
    );
  }

  const maxPipe = Math.max(1, ...series.map((p) => p.pipeline));
  const maxWon = Math.max(1, ...series.map((p) => p.won));
  const maxFy = Math.max(1, ...series.map((p) => p.fyDealSize));

  return (
    <section className="panel col gap14">
      <div>
        <h2 className="h2">Product performance over time</h2>
        <p className="s13 muted" style={{ margin: '4px 0 0' }}>{productName} — illustrative monthly sample</p>
      </div>
      <motionlessCharts label="Pipeline" series={series} field="pipeline" max={maxPipe} suffix={(v) => `₹${toCr(v)} Cr`} />
      <motionlessCharts label="Closed won (month)" series={series} field="won" max={maxWon} suffix={(v) => `₹${toCr(v)} Cr`} />
      <motionlessCharts label="First-year deal size" series={series} field="fyDealSize" max={maxFy} suffix={(v) => `₹${toCr(v)} Cr`} />
    </section>
  );
}

function motionlessCharts({ label, series, field, max, suffix }) {
  return (
    <div className="col gap8">
      <h3 className="s14 w600">{label}</h3>
      {series.map((p) => (
        <TrendRow key={`${label}-${p.month}`} month={p.month} value={p[field]} max={max} label={suffix(p[field])} />
      ))}
    </div>
  );
}