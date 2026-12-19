import { useMemo } from 'react';
import { MOCK_PRODUCT_GAPS } from '../../data/mock/mockProductGaps.js';
import { filterByAssignedProducts } from '../../lib/cxoDataAccess.js';
import { toCr } from '../../lib/cxoMetrics.js';
import { useCxoDemo } from '../../store/CxoDemo.jsx';
import { Badge } from '../ui.jsx';

export default function ProductGapAnalysis() {
  const { role } = useCxoDemo();
  const gaps = useMemo(
    () => filterByAssignedProducts(role, MOCK_PRODUCT_GAPS.map((g) => ({ ...g, products: [g.product] }))),
    [role]
  );

  return (
    <section className="panel col gap12">
      <div>
        <h2 className="h2">Product gap analysis</h2>
        <p className="s13 muted" style={{ margin: '4px 0 0' }}>
          Recurring gaps across tenders — illustrative; not product development commitments.
        </p>
      </div>
      {gaps.length === 0 && <p className="muted s14">No recorded gaps for assigned products in this sample.</p>}
      <div className="tablewrap">
        <table>
          <thead>
            <tr>
              <th>Gap / category</th>
              <th>Product</th>
              <th>Frequency</th>
              <th>Lost deals</th>
              <th>Affected value</th>
              <th>Priority</th>
            </tr>
          </thead>
          <tbody>
            {gaps.map((g) => (
              <tr key={g.id}>
                <td>
                  <span className="w500">{g.description}</span>
                  <span className="s12 muted block">{g.category}</span>
                  {g.recurring && <Badge tone="blue">Recurring</Badge>}
                </td>
                <td>{g.product}</td>
                <td className="mono">{g.frequency}</td>
                <td className="mono">{g.lostDealsCount}</td>
                <td className="mono">₹{toCr(g.affectedPipelineInr || 0)} Cr</td>
                <td>{g.priority || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {gaps.map((g) => g.improvement && (
        <p key={`${g.id}-imp`} className="s13">
          <span className="w500">Suggested improvement ({g.product}):</span> {g.improvement}
        </p>
      ))}
    </section>
  );
}