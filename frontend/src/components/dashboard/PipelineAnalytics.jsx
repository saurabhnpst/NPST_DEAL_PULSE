import { pipelineStageRows, toCr } from '../../lib/executiveMetrics.js';

export default function PipelineAnalytics({ opportunities, onStageClick }) {
  const rows = pipelineStageRows(opportunities);
  const maxCount = Math.max(1, ...rows.map((r) => r.count));
  const maxValue = Math.max(1, ...rows.map((r) => r.value));

  return (
    <section className="panel col gap12">
      <div>
        <h2 className="h2">Pipeline analytics</h2>
        <p className="s13 muted" style={{ margin: '4px 0 0' }}>Stages from DealPulse configuration · count and value</p>
      </div>
      <div className="chart-duo">
        <div className="col gap8">
          <h3 className="s14 w600">Opportunities by stage</h3>
          {rows.map((r) => (
            <button
              key={`n-${r.stage}`}
              type="button"
              className="qitem"
              style={{ display: 'grid', gridTemplateColumns: '140px 1fr 72px', gap: 10, alignItems: 'center' }}
              onClick={() => onStageClick?.(r.stage)}
            >
              <span className="s13">{r.stage}</span>
              <div className="bar"><div style={{ width: `${(r.count / maxCount) * 100}%` }} /></div>
              <span className="mono s13">{r.count}</span>
            </button>
          ))}
        </div>
        <div className="col gap8">
          <h3 className="s14 w600">Value by stage (INR)</h3>
          {rows.map((r) => (
            <button
              key={`v-${r.stage}`}
              type="button"
              className="qitem"
              style={{ display: 'grid', gridTemplateColumns: '140px 1fr 110px', gap: 10, alignItems: 'center' }}
              onClick={() => onStageClick?.(r.stage)}
            >
              <span className="s13">{r.stage}</span>
              <div className="bar"><div style={{ width: `${(r.value / maxValue) * 100}%`, background: '#1E4A9A' }} /></div>
              <span className="mono s13" style={{ textAlign: 'right' }}>₹{toCr(r.value)} Cr</span>
            </button>
          ))}
        </div>
      </div>
      <div className="tablewrap">
        <table>
          <thead>
            <tr>
              <th>Stage</th>
              <th>Count</th>
              <th>Value</th>
              <th>% of pipeline</th>
              <th>Avg days in stage</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.stage} className="click" onClick={() => onStageClick?.(r.stage)}>
                <td>{r.stage}</td>
                <td className="mono">{r.count}</td>
                <td className="mono">₹{toCr(r.value)} Cr</td>
                <td className="mono">{r.pctPipeline.toFixed(1)}%</td>
                <td className="mono">{r.avgAgeDays != null ? r.avgAgeDays : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}