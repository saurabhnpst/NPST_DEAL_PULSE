import { useNavigate } from '../../router.jsx';
import { Badge } from '../ui.jsx';
import { dealTotal, toCr } from '../../lib/cxoMetrics.js';
import { stageMeta } from '../../data/defaults.js';

export default function RiskPanel({ opportunities }) {
  const nav = useNavigate();
  const risks = opportunities.filter((o) => o.atRisk && stageMeta(o.stage).open);

  return (
    <section className="panel col gap10">
      <div className="row between">
        <h2 className="h2">Deals requiring attention</h2>
        <span className="muted s13">{risks.length} at risk</span>
      </div>
      {risks.length === 0 && <p className="muted s14">No at-risk open deals in this view.</p>}
      {risks.map((o) => (
        <button key={o.id} type="button" className="qitem row gap10" onClick={() => nav(`/executive/opportunities/${encodeURIComponent(o.id)}`)}>
          <Badge tone="amber">At risk</Badge>
          <div style={{ minWidth: 0, textAlign: 'left' }}>
            <div className="s14 w500">{o.name} · {o.account}</div>
            <div className="s12 muted">
              {o.riskReason || 'Review required'} · ₹{toCr(dealTotal(o))} Cr · {(o.products || []).join(', ')}
            </div>
          </div>
        </button>
      ))}
    </section>
  );
}