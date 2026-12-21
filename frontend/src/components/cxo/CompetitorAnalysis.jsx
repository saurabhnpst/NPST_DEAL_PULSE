import { useMemo } from 'react';
import { MOCK_COMPETITORS } from '../../data/mockCompetitorData.js';
import { assignedProductNames } from '../../lib/cxoDataAccess.js';
import { useCxoDemo } from '../../store/CxoDemo.jsx';
import { toCr } from '../../lib/cxoMetrics.js';

export default function CompetitorAnalysis() {
  const { role } = useCxoDemo();
  const assigned = useMemo(() => new Set(assignedProductNames(role)), [role]);

  const competitors = useMemo(
    () =>
      MOCK_COMPETITORS.filter((c) => (c.products || []).some((p) => assigned.has(p))).map((c) => ({
        ...c,
        overlappingProducts: c.products.filter((p) => assigned.has(p)),
      })),
    [assigned]
  );

  return (
    <section className="panel col gap12">
      <div>
        <h2 className="h2">Competitor comparison</h2>
        <p className="s13 muted" style={{ margin: '4px 0 0' }}>
          Comparable tenders only — missing competitor pricing shown as —, not zero.
        </p>
      </div>
      {competitors.map((c) => (
        <article key={c.id} className="panel col gap8" style={{ background: 'var(--surface-2, #f8fafc)' }}>
          <div className="row between wrap gap8">
            <h3 className="s14 w600">{c.name}</h3>
            <span className="s13 muted">Overlaps: {c.overlappingProducts.join(', ')}</span>
          </div>
          <p className="s13"><span className="w500">Technical notes:</span> {c.technicalScopeNotes || '—'}</p>
          <p className="s13"><span className="w500">Commercial terms (recorded):</span> {c.typicalCommercialTerms || '—'}</p>
          <p className="s13 muted">
            Sample participation — wins vs NPST (recorded): {c.historicalWins} / losses vs NPST: {c.historicalLossesVsNpst}
          </p>
          {c.sampleWinningBids?.length > 0 && (
            <ul className="s13" style={{ margin: 0, paddingLeft: 18 }}>
              {c.sampleWinningBids
                .filter((b) => assigned.has(b.product))
                .map((b) => (
                  <li key={b.tender}>
                    {b.tender} ({b.product}) —{' '}
                    {b.available ? `₹${toCr(b.value)} Cr` : 'Not Available'}
                  </li>
                ))}
            </ul>
          )}
        </article>
      ))}
    </section>
  );
}