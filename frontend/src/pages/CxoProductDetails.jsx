import { useParams, useNavigate, Link } from '../router.jsx';
import { useCxoDemo } from '../store/CxoDemo.jsx';
import { Badge } from '../components/ui.jsx';
import OpportunityTable from '../components/cxo/OpportunityTable.jsx';
import { canAccessProductName } from '../lib/cxoDataAccess.js';
import { filterOpportunitiesForRole } from '../lib/cxoMetrics.js';

export default function CxoProductDetails() {
  const { id } = useParams();
  const nav = useNavigate();
  const { role, allOpportunities, search, setSearch, products } = useCxoDemo();
  const product =
    products.find((p) => p.id === id) ||
    products.find((p) => p.id === decodeURIComponent(id || ''));

  if (!product || !canAccessProductName(role, product.name)) {
    return (
      <div className="panel empty">
        <h1 className="h1">Product not available</h1>
        <p className="sub">This product is not in your assigned portfolio or does not exist.</p>
        <button className="btn-p" type="button" onClick={() => nav('/executive')}>Back to dashboard</button>
      </div>
    );
  }

  const scoped = filterOpportunitiesForRole(role, allOpportunities).filter((o) =>
    (o.products || []).includes(product.name)
  );

  return (
    <>
      <div className="row wrap between gap16">
        <div>
          <p className="s13 muted" style={{ margin: 0 }}><Link to="/executive">Dashboard</Link> / Products</p>
          <h1 className="h1">{product.name}</h1>
          <p className="sub">{product.vertical} · Pipeline ₹{product.pipeline.toFixed(1)} Cr · read-only</p>
        </div>
      </div>

      <section className="kpis">
        <div className="panel kpi"><span className="muted s13">Open deals</span><span className="mono kpi-v">{product.openDeals}</span></div>
        <div className="panel kpi"><span className="muted s13">Pipeline</span><span className="mono kpi-v">₹{product.pipeline.toFixed(1)} Cr</span></div>
        <div className="panel kpi"><span className="muted s13">Won</span><span className="mono kpi-v">₹{product.won.toFixed(1)} Cr</span></div>
        <div className="panel kpi"><span className="muted s13">Health</span><span className="s14 w600"><Badge tone={product.health === 'At risk' ? 'amber' : 'green'}>{product.health}</Badge></span></div>
      </section>

      <OpportunityTable opportunities={scoped} search={search} onSearchChange={setSearch} stageFilter="all" products={[product]} />
    </>
  );
}