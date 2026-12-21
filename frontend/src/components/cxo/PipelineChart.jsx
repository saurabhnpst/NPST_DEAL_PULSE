import { OPEN_STAGES } from '../../data/defaults.js';
import { dealTotal, toCr } from '../../lib/cxoMetrics.js';

export default function PipelineChart({ opportunities, onStageClick }) {
  const rows = OPEN_STAGES.map((stage) => {
    const list = opportunities.filter((o) => o.stage === stage);
    return { stage, n: list.length, v: list.reduce((a, o) => a + dealTotal(o), 0) };
  });
  const maxN = Math.max(1, ...rows.map((r) => r.n));

  return (
    <section className="panel col gap10">
      <h2 className="h2">Pipeline by stage</h2>
      {rows.map((r) => (
        <button
          key={r.stage}
          type="button"
          className="qitem"
          style={{ display: 'grid', gridTemplateColumns: '130px 1fr 110px', gap: 12, alignItems: 'center' }}
          onClick={() => onStageClick?.(r.stage)}
        >
          <span className="s13">{r.stage}</span>
          <div className="bar"><div style={{ width: `${(r.n / maxN) * 100}%` }} /></div>
          <span className="mono s13" style={{ textAlign: 'right' }}>{r.n} · ₹{toCr(r.v)} Cr</span>
        </button>
      ))}
    </section>
  );
}