import { useMemo } from 'react';
import { useNavigate } from '../../router.jsx';
import { Badge } from '../ui.jsx';
import { dealTotal, toCr } from '../../lib/cxoMetrics.js';
import { stageMeta } from '../../data/defaults.js';

export default function OpportunityTable({
  opportunities,
  search = '',
  stageFilter = 'all',
  onSearchChange,
  showProductFilter,
  productFilter,
  onProductFilter,
  products = [],
  executive = false,
}) {
  const nav = useNavigate();

  const filtered = useMemo(() => {
    let list = opportunities;
    if (stageFilter === 'open') list = list.filter((o) => stageMeta(o.stage).open);
    else if (stageFilter === 'won') list = list.filter((o) => o.stage === 'Closed Won');
    else if (stageFilter === 'lost') list = list.filter((o) => o.stage === 'Closed Lost');
    else if (stageFilter === 'atRisk') list = list.filter((o) => o.atRisk && stageMeta(o.stage).open);
    else if (stageFilter === 'rfp') list = list.filter((o) => stageMeta(o.stage).open && (o.tenderType === 'RFP' || o.tenderType === 'Tender'));
    else if (stageFilter && stageFilter !== 'all' && stageMeta(stageFilter)) list = list.filter((o) => o.stage === stageFilter);
    if (productFilter) list = list.filter((o) => (o.products || []).includes(productFilter));
    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (o) =>
          o.name.toLowerCase().includes(q) ||
          o.account.toLowerCase().includes(q) ||
          o.id.toLowerCase().includes(q) ||
          (o.products || []).some((p) => p.toLowerCase().includes(q))
      );
    }
    return list;
  }, [opportunities, search, stageFilter, productFilter]);

  return (
  <section className="panel col gap12">
      <div className="row wrap between gap10">
        <h2 className="h2">{executive ? 'Opportunity ownership & visibility' : 'Opportunities'}</h2>
        <p className="muted s13" style={{ margin: 0 }}>{filtered.length} shown</p>
      </div>
      <div className="row wrap gap10">
        {onSearchChange && (
          <input
            className="in sm"
            type="search"
            placeholder="Search name, account, product…"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            style={{ minWidth: 220, flex: '1 1 220px' }}
          />
        )}
        {showProductFilter && (
          <select className="in sm" value={productFilter || ''} onChange={(e) => onProductFilter?.(e.target.value || null)}>
            <option value="">All products</option>
            {products.map((p) => (
              <option key={p.id || p.name} value={p.name}>{p.name}</option>
            ))}
          </select>
        )}
      </div>
      <div className="tablewrap">
        <table>
          <thead>
            <tr>
              <th>Opportunity</th>
              <th>Account</th>
              <th>Products</th>
              <th>Stage</th>
              <th>Value</th>
              <th>Owner</th>
              {executive && <th>Decision maker</th>}
              {executive && <th>Status</th>}
              <th>Close</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 && (
              <tr><td colSpan={executive ? 9 : 7} className="muted">No matching opportunities.</td></tr>
            )}
            {filtered.map((o) => (
              <tr key={o.id} className="click" onClick={() => nav(`/executive/opportunities/${encodeURIComponent(o.id)}`)}>
                <td className="w500">
                  {o.name}
                  {o.atRisk && <Badge tone="amber">At risk</Badge>}
                </td>
                <td>{o.account}</td>
                <td>{(o.products || []).join(', ')}</td>
                <td><Badge>{o.stage}</Badge></td>
                <td className="mono">₹{toCr(dealTotal(o))} Cr</td>
                <td>{o.owner}</td>
                {executive && <td>{o.decisionMaker || '—'}</td>}
                {executive && (
                  <td>
                    {o.atRisk && stageMeta(o.stage).open ? (
                      <Badge tone="amber">At risk</Badge>
                    ) : (
                      <span className="s13">{o.status || o.stage}</span>
                    )}
                  </td>
                )}
                <td className="mono s13">{o.closeDate || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}