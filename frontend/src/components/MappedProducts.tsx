import { MappedProduct } from '../lib/mappedProducts.ts';
import { Badge } from './ui.jsx';

interface Props {
  products: MappedProduct[];
  busy: boolean;
  onDecide: (product: MappedProduct, action: 'ACCEPT' | 'REJECT') => void;
}

/** The products the RFP's requirements point to. They fill empty product fields; Sales accepts or rejects each one. */
export default function MappedProducts({ products, busy, onDecide }: Props) {
  if (products.length === 0) return null;
  return (
    <div className="col gap8" role="group" aria-label="Products found in the RFP">
      <div className="s13 w600">Products found in the RFP</div>
      {products.map((product) => (
        <div key={product.productId} className="row wrap between gap8 s13" data-mapped-product={product.productName}>
          <div>
            <b>{product.productName}</b>
            {product.count > 0 && <span className="muted"> · {product.count} requirement{product.count > 1 ? 's' : ''}</span>}
          </div>
          {product.state === 'waiting' ? (
            <div className="row gap6">
              <button type="button" className="btn-ok sm" disabled={busy} onClick={() => onDecide(product, 'ACCEPT')}>Accept</button>
              <button type="button" className="btn-d sm" disabled={busy} onClick={() => onDecide(product, 'REJECT')}>Reject</button>
            </div>
          ) : <Badge tone={product.state === 'accepted' ? 'green' : 'gray'}>{product.state === 'accepted' ? 'Accepted' : 'Rejected'}</Badge>}
        </div>
      ))}
    </div>
  );
}
