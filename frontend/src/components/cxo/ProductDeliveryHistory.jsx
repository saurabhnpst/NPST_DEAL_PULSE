import { useMemo, useState } from 'react';
import { MOCK_DELIVERY_HISTORY } from '../../data/mock/mockDeliveryHistory.js';
import { MOCK_FEATURE_LIBRARY } from '../../data/mock/mockFeatureLibrary.js';
import { filterByAssignedProducts } from '../../lib/cxoDataAccess.js';
import { useCxoDemo } from '../../store/CxoDemo.jsx';
import { Badge } from '../ui.jsx';

export default function ProductDeliveryHistory() {
  const { role } = useCxoDemo();
  const [q, setQ] = useState('');
  const [detail, setDetail] = useState(null);

  const deliveries = useMemo(() => filterByAssignedProducts(role, MOCK_DELIVERY_HISTORY), [role]);

  const featureMap = useMemo(() => {
    const m = {};
    for (const f of MOCK_FEATURE_LIBRARY) m[f.featureId] = f;
    return m;
  }, []);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return deliveries;
    return deliveries.filter(
      (d) =>
        d.customer.toLowerCase().includes(term) ||
        d.projectName.toLowerCase().includes(term) ||
        d.product.toLowerCase().includes(term) ||
        d.module.toLowerCase().includes(term)
    );
  }, [deliveries, q]);

  return (
    <section className="panel col gap12" id="cxo-delivery-history">
      <div>
        <h2 className="h2">Product delivery history</h2>
        <p className="s13 muted" style={{ margin: '4px 0 0' }}>
          Verified deliveries only — features without evidence are not marked available.
        </p>
      </div>
      <input
        className="in sm"
        type="search"
        placeholder="Search customer, project, product, module"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      <div className="tablewrap">
        <table>
          <thead>
            <tr>
              <th>Customer / project</th>
              <th>Product</th>
              <th>Status</th>
              <th>Delivered</th>
              <th>Version</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((d) => (
              <tr key={d.deliveryId} className="click" onClick={() => setDetail(d)}>
                <td>
                  <span className="w500">{d.customer}</span>
                  <span className="s12 muted block">{d.projectName}</span>
                </td>
                <td>{d.product} · {d.module}</td>
                <td><Badge tone="green">{d.deliveryStatus}</Badge></td>
                <td className="mono">{d.deliveryDate}</td>
                <td className="mono">{d.productVersion || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {detail && (
        <DeliveryDetail detail={detail} featureMap={featureMap} onClose={() => setDetail(null)} />
      )}
    </section>
  );
}

function DeliveryDetail({ detail, featureMap, onClose }) {
  return (
    <div className="panel col gap10" role="dialog" aria-label="Delivery detail">
      <div className="row between gap10">
        <h3 className="h2">{detail.projectName}</h3>
        <button type="button" className="btn" onClick={onClose}>Close</button>
      </div>
      <div className="kv s13">
        <p><span className="k">Customer</span><span className="v">{detail.customer}</span></p>
        <p><span className="k">Product</span><span className="v">{detail.product}</span></p>
        <p><span className="k">Technical</span><span className="v">{detail.technicalSpecifications}</span></p>
        <p><span className="k">Security / compliance</span><span className="v">{detail.securityCompliance}</span></p>
        <p><span className="k">Customizations</span><span className="v">{detail.customizations?.length ? detail.customizations.join('; ') : '—'}</span></p>
        <p><span className="k">Limitations</span><span className="v">{detail.limitations?.join('; ') || '—'}</span></p>
        <p style={{ gridColumn: '1 / -1' }}><span className="k">Documents</span><span className="v">{detail.documents?.join(' · ') || '—'}</span></p>
      </div>
      <h4 className="s14 w600">Features delivered</h4>
      <ul className="s13">
        {(detail.featureIds || []).map((fid) => {
          const f = featureMap[fid];
          return (
            <li key={fid}>
              {f ? `${f.featureName} (${f.deliveryClass})` : fid}
            </li>
          );
        })}
      </ul>
    </div>
  );
}