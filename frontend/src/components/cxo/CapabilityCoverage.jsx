import { useMemo } from 'react';
import { MOCK_RFP_REQUIREMENTS } from '../../data/mock/mockRfpRequirements.js';
import { MOCK_CAPABILITY_ASSESSMENTS } from '../../data/mock/mockCapabilityData.js';
import { filterByAssignedProducts } from '../../lib/cxoDataAccess.js';
import { coverageFromAssessments } from '../../lib/cxoIntelligenceMetrics.js';
import { useCxoDemo } from '../../store/CxoDemo.jsx';

export default function CapabilityCoverage() {
  const { role } = useCxoDemo();

  const assessments = useMemo(() => {
    const tenders = filterByAssignedProducts(role, MOCK_RFP_REQUIREMENTS);
    const reqIds = new Set(tenders.flatMap((t) => t.requirementIds));
    return MOCK_CAPABILITY_ASSESSMENTS.filter((a) => reqIds.has(a.requirementId));
  }, [role]);

  const stats = useMemo(() => coverageFromAssessments(assessments), [assessments]);

  return (
    <section className="panel col gap10" id="cxo-capability-coverage">
      <motionlessHeader />
      <div className="kpis kpis-compact">
        <Stat label="Total requirements" value={stats.total} />
        <Stat label="Fully available" value={stats.full} />
        <Stat label="Partially available" value={stats.partial} />
        <Stat label="Missing" value={stats.missing} />
        <Stat label="Not assessed" value={stats.unassessed} />
        <Stat label="Full coverage %" value={stats.coveragePct != null ? `${stats.coveragePct}%` : '—'} />
        <Stat label="Reusable features" value={stats.reusableCount} />
        <Stat label="Need enhancement" value={stats.enhancementCount} />
        <Stat label="New development" value={stats.newFeatureCount} />
      </div>
      <p className="banner s13">
        Full coverage % = Fully Available ÷ Total Assessed requirements. Partial coverage is reported separately.
      </p>
    </section>
  );
}

function motionlessHeader() {
  return (
    <div>
      <h2 className="h2">NPST capability coverage</h2>
      <p className="s13 muted" style={{ margin: '4px 0 0' }}>Aggregated across active tender comparisons in your portfolio.</p>
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div className="panel kpi">
      <span className="muted s13">{label}</span>
      <span className="mono kpi-v">{value}</span>
    </div>
  );
}