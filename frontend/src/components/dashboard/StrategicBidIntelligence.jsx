import { MOCK_BID_HISTORY } from '../../data/mockBidHistory.js';
import { MOCK_BID_INSIGHTS, MOCK_COMPETITORS } from '../../data/mockCompetitorData.js';
import { bidPriceDelta, fmtAvail, toCr } from '../../lib/executiveMetrics.js';

export default function StrategicBidIntelligence() {
  const lostBids = MOCK_BID_HISTORY.filter((b) => b.outcome === 'lost' && b.competitorWin?.available);

  return (
    <section className="panel col gap14">
      <div>
        <h2 className="h2">Strategic bid intelligence</h2>
        <p className="s13 muted" style={{ margin: '4px 0 0' }}>Competitive position and pricing patterns (sample)</p>
      </div>

      <div className="chart-grid-2">
        <motionlessCompetitors title="Competitor intelligence" />
        <motionlessPricing rows={lostBids} />
      </div>

      <div>
        <h3 className="s14 w600">Historical pricing comparison (lost bids with known competitor price)</h3>
        <div className="tablewrap">
          <table>
            <thead>
              <tr>
                <th>Tender</th>
                <th>NPST bid</th>
                <th>Winning bid</th>
                <th>Abs. difference</th>
                <th>% difference</th>
              </tr>
            </thead>
            <tbody>
              {lostBids.length === 0 && (
                <tr><td colSpan={5} className="muted">No comparable pricing on record.</td></tr>
              )}
              {lostBids.map((b) => {
                const { absolute, percent } = bidPriceDelta(b.npstBid, b.competitorWin);
                return (
                  <tr key={b.id}>
                    <td>{b.tenderName}</td>
                    <td className="mono">{fmtAvail(b.npstBid)}</td>
                    <td className="mono">{fmtAvail(b.competitorWin)}</td>
                    <td className="mono">{absolute != null ? `₹${toCr(Math.abs(absolute))} Cr` : '—'}</td>
                    <td className="mono">{percent != null ? `${percent.toFixed(1)}%` : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <motionlessInsights />
    </section>
  );
}

function motionlessCompetitors({ title }) {
  return (
    <motionlessBlock title={title}>
      {MOCK_COMPETITORS.map((c) => (
        <article key={c.id} className="qitem col gap4" style={{ padding: 10, alignItems: 'stretch' }}>
          <span className="w600 s14">{c.name}</span>
          <span className="s13 muted">Products: {c.products.join(', ')}</span>
          <span className="s13">Wins vs NPST (sample): {c.historicalWins} / {c.historicalLossesVsNpst} losses</span>
          <span className="s13 muted">{c.technicalScopeNotes}</span>
          {c.sampleWinningBids.map((b) => (
            <span key={b.tender} className="s13 mono">
              {b.available ? `${b.tender}: ₹${toCr(b.value)} Cr` : `${b.tender}: —`}
            </span>
          ))}
        </article>
      ))}
    </motionlessBlock>
  );
}

function motionlessPricing({ rows }) {
  const freq = {};
  for (const b of rows) {
    const name = b.competitorWin?.company;
    if (name) freq[name] = (freq[name] || 0) + 1;
  }
  const sorted = Object.entries(freq).sort((a, b) => b[1] - a[1]);
  const max = Math.max(1, ...sorted.map(([, n]) => n));

  return (
    <motionlessBlock title="Competitors winning most frequently (sample)">
      {sorted.length === 0 && <p className="s13 muted">Insufficient outcome data.</p>}
      {sorted.map(([name, n]) => (
        <div key={name} style={{ display: 'grid', gridTemplateColumns: '120px 1fr 32px', gap: 10, alignItems: 'center' }}>
          <span className="s13">{name}</span>
          <div className="bar"><div style={{ width: `${(n / max) * 100}%`, background: '#B7791F' }} /></div>
          <span className="mono s13">{n}</span>
        </div>
      ))}
    </motionlessBlock>
  );
}

function motionlessInsights() {
  return (
    <div className="col gap8">
      <h3 className="s14 w600">Future bidding considerations</h3>
      {MOCK_BID_INSIGHTS.map((ins) => (
        <p key={ins.id} className="s14" style={{ margin: 0, padding: '10px 12px', border: '1px solid var(--line)', borderRadius: 8 }}>
          {ins.text}
          {ins.aiGenerated && <span className="ai-tag">Recommendation</span>}
        </p>
      ))}
    </div>
  );
}

function motionlessBlock({ title, children }) {
  return (
    <div className="col gap8">
      <h3 className="s14 w600">{title}</h3>
      <div className="col gap8">{children}</div>
    </div>
  );
}