import { useMemo, useState } from 'react';
import { MOCK_FEATURE_LIBRARY, FEATURE_DELIVERY_CLASS } from '../../data/mock/mockFeatureLibrary.js';
import { filterByAssignedProducts } from '../../lib/cxoDataAccess.js';
import { useCxoDemo } from '../../store/CxoDemo.jsx';
import { Badge } from '../ui.jsx';

function classTone(dc) {
  if (dc === FEATURE_DELIVERY_CLASS.STANDARD) return 'green';
  if (dc === FEATURE_DELIVERY_CLASS.CUSTOM) return 'blue';
  if (dc === FEATURE_DELIVERY_CLASS.IN_DEV) return 'amber';
  if (dc === FEATURE_DELIVERY_CLASS.PLANNED) return 'blue';
  return 'amber';
}

export default function ProductFeatureInventory() {
  const { role, products } = useCxoDemo();
  const [productFilter, setProductFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');

  const features = useMemo(
    () => filterByAssignedProducts(role, MOCK_FEATURE_LIBRARY.map((f) => ({ ...f, products: [f.product] }))),
    [role]
  );

  const categories = useMemo(() => [...new Set(features.map((f) => f.category))], [features]);

  const filtered = useMemo(() => {
    let list = features;
    if (productFilter) list = list.filter((f) => f.product === productFilter);
    if (statusFilter) list = list.filter((f) => f.deliveryClass === statusFilter);
    if (categoryFilter) list = list.filter((f) => f.category === categoryFilter);
    return list;
  }, [features, productFilter, statusFilter, categoryFilter]);

  return (
    <section className="panel col gap12" id="cxo-feature-inventory">
      <div>
        <h2 className="h2">Product feature inventory</h2>
        <p className="s13 muted" style={{ margin: '4px 0 0' }}>Standard vs custom vs in-development — illustrative library.</p>
      </div>
      <div className="row wrap gap8">
        <select className="in sm" value={productFilter} onChange={(e) => setProductFilter(e.target.value)} aria-label="Product">
          <option value="">All products</option>
          {products.map((p) => <option key={p.id} value={p.name}>{p.name}</option>)}
        </select>
        <select className="in sm" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Delivery class">
          <option value="">All delivery classes</option>
          {Object.values(FEATURE_DELIVERY_CLASS).map((v) => <option key={v} value={v}>{v}</option>)}
        </select>
        <select className="in sm" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} aria-label="Category">
          <option value="">All categories</option>
          {categories.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>
      <div className="tablewrap">
        <table>
          <thead>
            <tr>
              <th>Feature</th>
              <th>Product / module</th>
              <th>Class</th>
              <th>Tender requests</th>
              <th>Bid links</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((f) => (
              <tr key={f.featureId}>
                <td>
                  <span className="w500">{f.featureName}</span>
                  <span className="s12 muted block">{f.featureId}</span>
                </td>
                <td>{f.product} · {f.module}</td>
                <td><Badge tone={classTone(f.deliveryClass)}>{f.deliveryClass}</Badge></td>
                <td className="mono">{f.tenderRequestFrequency ?? '—'}</td>
                <td className="s12">
                  Won: {(f.bidAssociations?.won || []).join(', ') || '—'}
                  <br />
                  Lost: {(f.bidAssociations?.lost || []).join(', ') || '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}