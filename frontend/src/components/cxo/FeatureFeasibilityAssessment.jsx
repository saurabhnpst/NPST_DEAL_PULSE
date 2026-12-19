import { useMemo, useState } from 'react';
import { MOCK_FEATURE_ECONOMICS, netContributionScenario } from '../../data/mock/mockFeatureEconomics.js';
import { filterByAssignedProducts } from '../../lib/cxoDataAccess.js';
import { useCxoDemo } from '../../store/CxoDemo.jsx';
import { toCr } from '../../lib/cxoMetrics.js';
import { Badge } from '../ui.jsx';

const SCENARIOS = ['conservative', 'expected', 'optimistic'];

export default function FeatureFeasibilityAssessment() {
  const { role } = useCxoDemo();
  const [scenario, setScenario] = useState('expected');
  const [open, setOpen] = useState(null);

  const items = useMemo(
    () => filterByAssignedProducts(role, MOCK_FEATURE_ECONOMICS.map((e) => ({ ...e, products: [e.product] }))),
    [role]
  );

  return (
    <section className="panel col gap12" id="cxo-feasibility">
      <div className="row wrap between gap10">
        <div>
          <h2 className="h2">Feature feasibility &amp; profitability (estimates)</h2>
          <p className="s13 muted" style={{ margin: '4px 0 0' }}>
            Decision-support only — not approvals. All costs and returns are estimates.
          </p>
        </div>
        <select className="in sm" value={scenario} onChange={(e) => setScenario(e.target.value)} aria-label="Scenario">
          {SCENARIOS.map((s) => (
            <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>
          ))}
        </select>
      </div>
      <div className="tablewrap">
        <table>
          <thead>
            <tr>
              <th>Feature / gap</th>
              <th>Recommendation</th>
              <th>Est. investment</th>
              <th>Net contribution</th>
              <th>ROI %</th>
            </tr>
          </thead>
          <tbody>
            {items.map((e) => {
              const s = netContributionScenario(e, scenario);
              const investment = (e.costs.developmentInr || 0) + (e.costs.implementationInr || 0);
              return (
                <tr key={e.id} className="click" onClick={() => setOpen(e)}>
                  <td>
                    <span className="w500">{e.featureName}</span>
                    <span className="s12 muted block">{e.product}</span>
                  </td>
                  <td><Badge tone="blue">{e.recommendation}</Badge></td>
                  <td className="mono">₹{toCr(investment)} Cr</td>
                  <td className="mono">{s ? `₹${toCr(s.netContributionInr)} Cr` : '—'}</td>
                  <td className="mono">{s?.roiPercent != null ? `${s.roiPercent}%` : '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {open && <FeasibilityDetail entry={open} scenario={scenario} onClose={() => setOpen(null)} />}
    </section>
  );
}

function FeasibilityDetail({ entry, scenario, onClose }) {
  const s = netContributionScenario(entry, scenario);
  const totalInvest =
    (entry.costs.developmentInr || 0) +
    (entry.costs.testingInr || 0) +
    (entry.costs.infrastructureInr || 0) +
    (entry.costs.implementationInr || 0);

  return (
    <div className="panel col gap10" role="dialog">
      <div className="row between gap10">
        <h3 className="h2">{entry.featureName}</h3>
        <button type="button" className="btn" onClick={onClose}>Close</button>
      </div>
      <p className="s13"><span className="w500">Recommendation:</span> {entry.recommendation}</p>
      <p className="s13">{entry.reasoning}</p>
      <motionlessDev entry={entry} />
      <motionlessCommercial entry={entry} />
      <div className="kv s13">
        <p><span className="k">Total est. investment</span><span className="v mono">₹{toCr(totalInvest)} Cr</span></p>
        <p><span className="k">Revenue attributed to feature</span><span className="v mono">₹{toCr(entry.commercial.revenueAttributedToFeatureInr)} Cr</span></p>
        <p><span className="k">Net contribution ({scenario})</span><span className="v mono">{s ? `₹${toCr(s.netContributionInr)} Cr` : '—'}</span></p>
        <p><span className="k">ROI ({scenario})</span><span className="v mono">{s?.roiPercent != null ? `${s.roiPercent}%` : '—'}</span></p>
        <p style={{ gridColumn: '1 / -1' }}><span className="k">Assumptions</span><span className="v">{entry.assumptions}</span></p>
        <p style={{ gridColumn: '1 / -1' }}><span className="k">Risks</span><span className="v">{Array.isArray(entry.risks) ? entry.risks.join('; ') : entry.risks}</span></p>
        <p><span className="k">Reusability</span><span className="v">{entry.reusability}</span></p>
        <p><span className="k">Feasibility</span><span className="v">{entry.feasibility}</span></p>
      </div>
    </div>
  );
}

function motionlessDev({ entry }) {
  const d = entry.development;
  return (
    <p className="s13">
      <span className="w500">Development (est.):</span> {d.personDays} person-days · {d.timelineMonths} months ·
      complexity {d.complexity} · risks: {d.deliveryRisks.join('; ')}
    </p>
  );
}

function motionlessCommercial({ entry }) {
  const c = entry.commercial;
  return (
    <p className="s13 muted">
      Tender context: {entry.tenderContext} · attributed revenue ₹{toCr(c.revenueAttributedToFeatureInr)} Cr
      (not full tender TCV ₹{toCr(c.tenderTotalValueInr)} Cr)
    </p>
  );
}