import { MOCK_OUTCOME_TRENDS } from '../../data/mockCompetitorData.js';
import { dealTotal, toCr, weighted } from '../../lib/executiveMetrics.js';
import { stageMeta } from '../../data/defaults.js';
import { Badge } from '../ui.jsx';

export default function BusinessOutlook({ opportunities, metrics, onAlertClick }) {
  const alerts = buildAlerts(opportunities);
  const maxWon = Math.max(1, ...MOCK_OUTCOME_TRENDS.map((t) => t.wonValue));
  const maxLost = Math.max(1, ...MOCK_OUTCOME_TRENDS.map((t) => t.lostValue));

  return (
    <section className="panel col gap14">
      <div>
        <h2 className="h2">Risk &amp; business outlook</h2>
        <p className="s13 muted" style={{ margin: '4px 0 0' }}>Executive alerts and pipeline movement (sample trends)</p>
      </div>

      <div className="chart-duo">
        <div className="col gap6">
          <p className="s14 w600">Weighted pipeline</p>
          <p className="h2 mono" style={{ margin: 0 }}>₹{toCr(metrics.weightedPipeline)} Cr</p>
          <p className="s13 muted">Expected value from open stages (probability-weighted)</p>
        </div>
        <div className="col gap6">
          <p className="s14 w600">Open pipeline (unweighted)</p>
          <p className="h2 mono" style={{ margin: 0 }}>₹{toCr(metrics.pipelineValue)} Cr</p>
          <p className="s13 muted">Not interchangeable with closed won revenue</p>
        </div>
      </div>

      <motionlessAlerts alerts={alerts} onClick={onAlertClick} />

      <motionlessTrend title="Closed Won vs Closed Lost trends (sample quarters)">
        {MOCK_OUTCOME_TRENDS.map((t) => (
          <motionlessTrendRow
            key={t.period}
            label={t.period}
            won={t.wonValue}
            lost={t.lostValue}
            maxWon={maxWon}
            maxLost={maxLost}
            counts={`Won ${t.won} · Lost ${t.lost}`}
          />
        ))}
      </motionlessTrend>
    </section>
  );
}

function buildAlerts(opportunities) {
  const today = new Date();
  const items = [];
  for (const o of opportunities) {
    if (!stageMeta(o.stage).open) continue;
    const val = dealTotal(o);
    if (o.atRisk && val >= 100000000) {
      items.push({ type: 'high-risk', label: `${o.name} — high value at risk`, id: o.id, filter: 'atRisk' });
    }
    if (o.closeDate) {
      const close = new Date(o.closeDate);
      const days = Math.floor((close - today) / 86400000);
      if (days >= 0 && days <= 45 && o.tenderType === 'RFP') {
        items.push({ type: 'deadline', label: `Tender deadline approaching: ${o.name}`, id: o.id, filter: o.stage });
      }
      if (days < -30) {
        items.push({ type: 'delayed', label: `Delayed closure: ${o.name}`, id: o.id, filter: o.stage });
      }
    }
    if (['Proposal', 'Negotiation'].includes(o.stage) && (o.blockers?.length || 0) > 0) {
      items.push({ type: 'stuck', label: `Stuck at ${o.stage}: ${o.name}`, id: o.id, filter: o.stage });
    }
    if (o.tenderType === 'RFP' && ['In progress', 'Pending'].includes(o.complianceStatus)) {
      items.push({ type: 'missing', label: `Bid info incomplete: ${o.name}`, id: o.id, filter: 'open' });
    }
  }
  return items.slice(0, 8);
}

function motionlessAlerts({ alerts, onClick }) {
  if (!alerts.length) {
    return <p className="s13 muted">No executive alerts in current sample slice.</p>;
  }
  return (
    <ul className="em-list">
      {alerts.map((a) => (
        <li key={`${a.type}-${a.id}`}>
          <button type="button" className="em-item qitem" style={{ width: '100%', textAlign: 'left' }} onClick={() => onClick?.(a)}>
            <Badge tone={toneFor(a.type)}>{a.type.replace('-', ' ')}</Badge>
            <span className="s14">{a.label}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function toneFor(type) {
  if (type === 'high-risk' || type === 'delayed') return 'amber';
  if (type === 'missing') return 'red';
  return 'blue';
}

function motionlessTrend({ title, children }) {
  return (
    <div className="col gap10">
      <h3 className="s14 w600">{title}</h3>
      {children}
    </div>
  );
}

function motionlessTrendRow({ label, won, lost, maxWon, maxLost, counts }) {
  return (
    <div className="col gap4">
      <div className="row between s13">
        <span className="w500">{label}</span>
        <span className="muted">{counts}</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        <div className="bar" title="Won value"><div style={{ width: `${(won / maxWon) * 100}%`, background: '#168A70' }} /></div>
        <div className="bar" title="Lost value"><div style={{ width: `${(lost / maxLost) * 100}%`, background: '#A3221A' }} /></div>
      </div>
      <div className="row between s12 muted">
        <span>Won ₹{toCr(won)} Cr</span>
        <span>Lost ₹{toCr(lost)} Cr</span>
      </div>
    </div>
  );
}