import { useParams, useNavigate, Link } from '../router.jsx';
import { useCxoDemo } from '../store/CxoDemo.jsx';
import { Badge } from '../components/ui.jsx';
import { dealTotal, toCr, filterOpportunitiesForRole } from '../lib/cxoMetrics.js';
import { canAccessOpportunity } from '../lib/cxoDataAccess.js';
import { bidsForOpportunity } from '../data/mockBidHistory.js';
import { fmtAvail } from '../lib/executiveMetrics.js';
import { stageMeta } from '../data/defaults.js';

export default function CxoOpportunityDetails() {
  const { id } = useParams();
  const nav = useNavigate();
  const { role, allOpportunities } = useCxoDemo();
  const decoded = decodeURIComponent(id || '');
  const opp = allOpportunities.find((o) => o.id === decoded);

  if (!opp || !canAccessOpportunity(role, opp)) {
    return (
      <div className="panel empty">
        <h1 className="h1">Opportunity not available</h1>
        <p className="sub">Record is outside your product portfolio or was not found.</p>
        <button className="btn-p" type="button" onClick={() => nav('/executive')}>Back to dashboard</button>
      </div>
    );
  }

  const visible = filterOpportunitiesForRole(role, [opp]);
  if (!visible.length) {
    return (
      <div className="panel empty">
        <h1 className="h1">Opportunity not available</h1>
        <button className="btn-p" type="button" onClick={() => nav('/executive')}>Back to dashboard</button>
      </div>
    );
  }

  const bids = bidsForOpportunity(opp.id);
  const prob = stageMeta(opp.stage).prob;

  return (
    <>
      <div className="row wrap between gap16">
        <div>
          <p className="s13 muted" style={{ margin: 0 }}><Link to="/executive">Dashboard</Link> / {opp.id}</p>
          <h1 className="h1">{opp.name}</h1>
          <p className="sub">{opp.account} · {(opp.products || []).join(', ')} · read-only drill-down</p>
        </div>
      </div>

      <section className="panel">
        <div className="kv">
          <p><span className="k">Stage</span><span className="v"><Badge>{opp.stage}</Badge></span></p>
          <p><span className="k">Total value</span><span className="v mono">₹{toCr(dealTotal(opp))} Cr</span></p>
          <p><span className="k">ARR</span><span className="v mono">₹{toCr(opp.arr || 0)} Cr</span></p>
          <p><span className="k">One-time</span><span className="v mono">₹{toCr(opp.oneTime || 0)} Cr</span></p>
          <p><span className="k">First-year deal size</span><span className="v mono">₹{toCr(dealTotal(opp))} Cr</span></p>
          <p><span className="k">Probability</span><span className="v mono">{prob}%</span></p>
          <p><span className="k">Expected close</span><span className="v mono">{opp.closeDate || '—'}</span></p>
          <p><span className="k">Tender / RFP</span><span className="v">{opp.tenderType} · {opp.rfpStatus || '—'}</span></p>
          <p><span className="k">Sales owner</span><span className="v">{opp.owner || '—'}</span></p>
          <p><span className="k">P&L Head</span><span className="v">{opp.pnlHead || '—'}</span></p>
          <p><span className="k">Customer authority</span><span className="v">{opp.decisionMaker || '—'}</span></p>
          <p><span className="k">Solution status</span><span className="v">{opp.solutionStatus || '—'}</span></p>
          <p><span className="k">Risk</span><span className="v">{opp.atRisk ? opp.riskReason || 'At risk' : '—'}</span></p>
        </div>
      </section>

      {bids.length > 0 && (
        <section className="panel col gap10">
          <h2 className="h2">Bid outcome (sample)</h2>
          {bids.map((b) => (
            <article key={b.id} className="kv s13">
              <p><span className="k">Outcome</span><span className="v"><Badge tone={b.outcome === 'won' ? 'green' : 'red'}>{b.outcome}</Badge></span></p>
              <p><span className="k">NPST submitted bid</span><span className="v">{fmtAvail(b.npstBid)}</span></p>
              <p><span className="k">Competitor winning bid</span><span className="v">{fmtAvail(b.competitorWin)}</span></p>
              <p><span className="k">Awarded contract</span><span className="v">{fmtAvail(b.awarded)}</span></p>
              <p><span className="k">Tender estimate</span><span className="v">{fmtAvail(b.tenderEstimate)}</span></p>
              {b.lossReason && <p><span className="k">Loss reason</span><span className="v">{b.lossReason}</span></p>}
            </article>
          ))}
        </section>
      )}
    </>
  );
}