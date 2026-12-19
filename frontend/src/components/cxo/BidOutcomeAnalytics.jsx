import { useMemo } from 'react';
import { bidPriceDelta, toCr } from '../../lib/executiveMetrics.js';

export default function BidOutcomeAnalytics({ bids }) {
  const stats = useMemo(() => buildStats(bids), [bids]);
  const products = Object.keys(stats.byProduct);

  return (
    <section className="panel col gap12" id="cxo-bid-analytics">
      <h2 className="h2">Bid outcome analytics</h2>
      <div className="kpis kpis-compact">
        <Mini label="Decided bids" value={stats.decided} />
        <Mini label="Won" value={stats.wonCount} />
        <Mini label="Lost" value={stats.lostCount} />
        <Mini label="Win rate" value={stats.winRate != null ? `${stats.winRate}%` : '—'} />
        <Mini label="Won value" value={`₹${toCr(stats.wonValue)} Cr`} />
        <Mini label="Lost value" value={`₹${toCr(stats.lostValue)} Cr`} />
      </div>
      {products.length > 0 && (
        <div className="tablewrap">
          <table>
            <thead>
              <tr>
                <th>Product</th>
                <th>Won</th>
                <th>Lost</th>
                <th>Win rate</th>
                <th>Avg price delta (lost)</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => {
                const row = stats.byProduct[p];
                return (
                  <tr key={p}>
                    <td>{p}</td>
                    <td className="mono">{row.won}</td>
                    <td className="mono">{row.lost}</td>
                    <td className="mono">{row.winRate != null ? `${row.winRate}%` : '—'}</td>
                    <td className="mono">{row.avgDeltaPct != null ? `${row.avgDeltaPct.toFixed(1)}%` : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="s13 muted">Repeated gaps and commercial issues are summarized in bid outcome analysis drill-downs.</p>
    </section>
  );
}

function Mini({ label, value }) {
  return (
    <div className="panel kpi">
      <span className="muted s13">{label}</span>
      <span className="mono kpi-v">{value}</span>
    </div>
  );
}

function buildStats(bids) {
  const decided = bids.filter((b) => !b.outcomePending && (b.outcome === 'won' || b.outcome === 'lost'));
  const won = decided.filter((b) => b.outcome === 'won');
  const lost = decided.filter((b) => b.outcome === 'lost');
  const winRate = decided.length ? Math.round((won.length / decided.length) * 100) : null;
  const wonValue = won.reduce((s, b) => s + (b.npstBid?.available ? b.npstBid.value : 0), 0);
  const lostValue = lost.reduce((s, b) => s + (b.npstBid?.available ? b.npstBid.value : 0), 0);

  const byProduct = {};
  for (const b of bids) {
    for (const p of b.products || ['—']) {
      if (!byProduct[p]) byProduct[p] = { won: 0, lost: 0, deltas: [] };
      if (b.outcome === 'won') byProduct[p].won += 1;
      if (b.outcome === 'lost') {
        byProduct[p].lost += 1;
        const d = bidPriceDelta(b.npstBid, b.competitorWin);
        if (d.percent != null) byProduct[p].deltas.push(d.percent);
      }
    }
  }
  for (const p of Object.keys(byProduct)) {
    const row = byProduct[p];
    const d = row.won + row.lost;
    row.winRate = d ? Math.round((row.won / d) * 100) : null;
    row.avgDeltaPct = row.deltas.length
      ? row.deltas.reduce((a, x) => a + x, 0) / row.deltas.length
      : null;
  }

  return { decided: decided.length, wonCount: won.length, lostCount: lost.length, winRate, wonValue, lostValue, byProduct };
}