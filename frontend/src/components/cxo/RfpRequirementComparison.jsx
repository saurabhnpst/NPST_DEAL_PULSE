import { useMemo, useState } from 'react';
import { MOCK_RFP_REQUIREMENTS, MOCK_REQUIREMENT_DETAILS } from '../../data/mock/mockRfpRequirements.js';
import { MOCK_CAPABILITY_ASSESSMENTS, CAPABILITY_STATUS } from '../../data/mock/mockCapabilityData.js';
import { MOCK_DELIVERY_HISTORY } from '../../data/mock/mockDeliveryHistory.js';
import { filterByAssignedProducts } from '../../lib/cxoDataAccess.js';
import { useCxoDemo } from '../../store/CxoDemo.jsx';
import { Badge } from '../ui.jsx';

function statusTone(status) {
  if (status === CAPABILITY_STATUS.FULL) return 'green';
  if (status === CAPABILITY_STATUS.PARTIAL) return 'blue';
  if (status === CAPABILITY_STATUS.MISSING) return 'red';
  return 'amber';
}

export default function RfpRequirementComparison() {
  const { role } = useCxoDemo();
  const [tenderId, setTenderId] = useState(null);

  const tenders = useMemo(() => filterByAssignedProducts(role, MOCK_RFP_REQUIREMENTS), [role]);

  const deliveryById = useMemo(() => {
    const m = {};
    for (const d of MOCK_DELIVERY_HISTORY) m[d.deliveryId] = d;
    return m;
  }, []);

  const activeTender = tenders.find((t) => t.id === tenderId) || tenders[0];
  const reqIds = activeTender?.requirementIds || [];

  const rows = useMemo(() => {
    const detailMap = Object.fromEntries(MOCK_REQUIREMENT_DETAILS.map((d) => [d.requirementId, d]));
    const assessMap = Object.fromEntries(MOCK_CAPABILITY_ASSESSMENTS.map((a) => [a.requirementId, a]));
    return reqIds.map((rid) => {
      const detail = detailMap[rid];
      const assess = assessMap[rid];
      const delivery = assess?.deliveryId ? deliveryById[assess.deliveryId] : null;
      return {
        requirementId: rid,
        customerRequirement: detail?.description || rid,
        npstCapability: assess?.existingCapability || '—',
        historicalFeature: assess?.matchingFeatureName || '—',
        evidence: assess?.evidence || '—',
        previousImplementation: delivery ? `${delivery.customer} — ${delivery.projectName}` : '—',
        status: assess?.status || CAPABILITY_STATUS.UNASSESSED,
        gap: assess?.gapDescription || '—',
        development: assess?.enhancement || '—',
      };
    });
  }, [reqIds, deliveryById]);

  return (
    <section className="panel col gap12" id="cxo-rfp-compare">
      <div>
        <h2 className="h2">New RFP / tender requirement comparison</h2>
        <p className="s13 muted" style={{ margin: '4px 0 0' }}>
          Compares tender requirements against the historical capability library (configurable for future extraction).
        </p>
      </div>
      <select className="in sm" value={activeTender?.id || ''} onChange={(e) => setTenderId(e.target.value)} aria-label="Tender">
        {tenders.map((t) => (
          <option key={t.id} value={t.id}>{t.tenderName} — {t.customer}</option>
        ))}
      </select>
      <div className="tablewrap">
        <table>
          <thead>
            <tr>
              <th>Customer requirement</th>
              <th>Existing NPST capability</th>
              <th>Historical feature</th>
              <th>Previous implementation</th>
              <th>Evidence</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.requirementId}>
                <td>
                  <span className="w500">{r.customerRequirement}</span>
                  <span className="mono s12 muted block">{r.requirementId}</span>
                </td>
                <td className="s13">{r.npstCapability}</td>
                <td className="s13">{r.historicalFeature}</td>
                <td className="s13">{r.previousImplementation}</td>
                <td className="s12">{r.evidence}</td>
                <td><Badge tone={statusTone(r.status)}>{r.status}</Badge></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}