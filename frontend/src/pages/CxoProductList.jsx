import { useNavigate } from '../router.jsx';
import { useCxoDemo } from '../store/CxoDemo.jsx';
import { Badge } from '../components/ui.jsx';

export default function CxoProductList() {
  const { products } = useCxoDemo();
  const nav = useNavigate();

  return (
    <>
      <h1 className="h1">Products</h1>
      <p className="sub">Assigned products for your role · mock configuration</p>
      <div className="proj-grid">
        {products.map((p) => (
          <button key={p.id} type="button" className="panel proj-card qitem" onClick={() => nav(`/executive/products/${encodeURIComponent(p.id)}`)}>
            <h3 className="proj-title">{p.name}</h3>
            <span className="s12 muted">{p.vertical}</span>
            <Badge tone={p.health === 'At risk' ? 'amber' : p.health === 'Watch' ? 'blue' : 'green'}>{p.health}</Badge>
          </button>
        ))}
      </div>
    </>
  );
}