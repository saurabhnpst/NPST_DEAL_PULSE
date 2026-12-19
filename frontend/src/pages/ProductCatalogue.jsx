import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../store/Auth.jsx';
import { catalogueService } from '../services/catalogueService.js';
import { Badge, Drawer, Pills, Toast } from '../components/ui.jsx';
import { LoadingPanel, ErrorPanel, EmptyPanel } from '../components/AsyncState.jsx';

// Configurable product catalogue used by AI-assisted RFP mapping. Everyone can view it;
// only admins can change it (enforced by Assignment Service). Edits reach the AI on its next run.

const STATUS_OPTIONS = [{ value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }, { value: 'all', label: 'All' }];
const VERTICAL_OPTIONS = ['TSP', 'EVOK'];

export const isAdmin = (profile) => (profile?.roles || []).some((r) => String(r).toLowerCase() === 'admin');

function ProductForm({ initial, onSave, onClose, busy, err }) {
  const [v, setV] = useState({ productTsp: '', description: '', pnlOwner: '', vertical: 'TSP', ...initial });
  const set = (k) => (e) => setV({ ...v, [k]: e.target.value });
  const editing = !!initial?.id;
  const submit = () => onSave({
    ...(editing ? {} : { productTsp: v.productTsp.trim() }),
    description: v.description.trim() || null,
    pnlOwner: v.pnlOwner.trim() || null,
    vertical: v.vertical,
  });
  return (
    <Drawer title={editing ? `Edit ${initial.name}` : 'Add product'} onClose={onClose} footer={<>
      <button className="btn-p" disabled={busy || (!editing && !v.productTsp.trim())} onClick={submit}>{busy ? 'Saving…' : 'Save'}</button>
      <button className="btn" onClick={onClose}>Cancel</button>
    </>}>
      <div className="col gap10">
        {err && <p className="err s13" role="alert">{err}</p>}
        {!editing && <label className="col gap6 s13">Product name *<input className="in" maxLength={128} value={v.productTsp} onChange={set('productTsp')} /></label>}
        {editing && <p className="s13 muted">The product name cannot be changed (other records refer to it).</p>}
        <label className="col gap6 s13">Description (helps the AI match requirements)<textarea className="in ta" rows={4} value={v.description} onChange={set('description')} /></label>
        <label className="col gap6 s13">P&amp;L owner (label only)<input className="in" maxLength={255} value={v.pnlOwner} onChange={set('pnlOwner')} /></label>
        <label className="col gap6 s13">Vertical<select className="in" value={v.vertical} onChange={set('vertical')}>{VERTICAL_OPTIONS.map((o) => <option key={o}>{o}</option>)}</select></label>
      </div>
    </Drawer>
  );
}

function ModuleForm({ product, initial, onSave, onClose, busy, err }) {
  const [name, setName] = useState(initial?.name || '');
  const [description, setDescription] = useState(initial?.description || '');
  return (
    <Drawer title={initial ? `Edit module · ${product.name}` : `Add module · ${product.name}`} onClose={onClose} footer={<>
      <button className="btn-p" disabled={busy || !name.trim()} onClick={() => onSave({ name: name.trim(), description: description.trim() || null })}>{busy ? 'Saving…' : 'Save'}</button>
      <button className="btn" onClick={onClose}>Cancel</button>
    </>}>
      <div className="col gap10">
        {err && <p className="err s13" role="alert">{err}</p>}
        <label className="col gap6 s13">Module name *<input className="in" maxLength={128} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="col gap6 s13">Description<textarea className="in ta" rows={4} value={description} onChange={(e) => setDescription(e.target.value)} /></label>
      </div>
    </Drawer>
  );
}

function HistoryDrawer({ product, onClose, userName }) {
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => { catalogueService.history(product.id).then(setRows).catch((e) => setErr(e?.message || 'History unavailable')); }, [product.id]);
  return (
    <Drawer title={`History · ${product.name}`} onClose={onClose}>
      {err && <p className="err" role="alert">{err}</p>}
      {!rows && !err && <p className="muted s13">Loading…</p>}
      {rows && rows.length === 0 && <p className="muted s13">No changes recorded.</p>}
      {rows && rows.length > 0 && (
        <ol className="col gap8" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {rows.map((h) => (
            <li key={h.id} className="panel" style={{ padding: '10px 12px' }}>
              <div className="row wrap gap8"><Badge>{h.action}</Badge><span className="s12 muted">{h.subjectType === 'PRODUCT_MODULE' ? 'Module' : 'Product'}</span></div>
              {h.comment && <div className="s13">{h.comment}</div>}
              <div className="s12 muted">{h.actorUserId ? userName(h.actorUserId) : 'System'} · {new Date(h.createdAt).toLocaleString('en-IN')}</div>
            </li>
          ))}
        </ol>
      )}
    </Drawer>
  );
}

function ModuleRow({ m, admin, onEdit, onToggle }) {
  return (
    <div className="cat-mod">
      <span className="w600 s13">{m.name}</span>
      {!m.active && <Badge tone="gray">Inactive</Badge>}
      <span className="s12 muted grow">{m.description}</span>
      {admin && <button type="button" className="btn sm" onClick={onEdit}>Edit</button>}
      {admin && <button type="button" className="btn sm" onClick={onToggle}>{m.active ? 'Deactivate' : 'Activate'}</button>}
    </div>
  );
}

function ProductCard({ p, admin, open }) {
  return (
    <section className="panel col gap8">
      <div className="row wrap between gap8">
        <div className="row wrap gap8">
          <h2 className="s14 w600" style={{ margin: 0 }}>{p.name}</h2>
          <Badge tone={p.active ? 'green' : 'gray'}>{p.active ? 'Active' : 'Inactive'}</Badge>
          <span className="s12 muted">{p.vertical} · P&amp;L owner: {p.pnlOwner || '—'}</span>
        </div>
        <div className="row wrap gap6">
          <button type="button" className="btn sm" onClick={() => open('history', p)}>History</button>
          {admin && <button type="button" className="btn sm" onClick={() => open('product', p)}>Edit</button>}
          {admin && <button type="button" className="btn sm" onClick={() => open('toggleProduct', p)}>{p.active ? 'Deactivate' : 'Activate'}</button>}
          {admin && <button type="button" className="btn sm" onClick={() => open('module', p)}>+ Module</button>}
        </div>
      </div>
      <p className="s13" style={{ margin: 0 }}>{p.description || <span className="muted">No description yet. Add one so the AI can match requirements to this product.</span>}</p>
      {p.modules.length === 0
        ? <div className="s12 muted">No modules configured.</div>
        : p.modules.map((m) => <ModuleRow key={m.id} m={m} admin={admin} onEdit={() => open('module', p, m)} onToggle={() => open('toggleModule', p, m)} />)}
    </section>
  );
}

function useCatalogue(query) {
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState('');
  const load = useCallback(async () => {
    setErr('');
    try { setRows(await catalogueService.list(query)); } catch (e) { setErr(e?.message || 'Catalogue unavailable'); }
  }, [query.q, query.status]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);
  return { rows, err, load };
}

export default function ProductCatalogue() {
  const { profile, userName } = useAuth();
  const admin = isAdmin(profile);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('active');
  const { rows, err, load } = useCatalogue({ q, status });
  const [dialog, setDialog] = useState(null); // { kind, product, module }
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState('');
  const [actionErr, setActionErr] = useState('');

  const run = async (fn, done) => {
    setBusy(true);
    setActionErr('');
    try { await fn(); setDialog(null); setToast(done); await load(); } catch (e) { setActionErr(e?.message || 'Change failed'); } finally { setBusy(false); }
  };
  const open = (kind, product, module) => {
    if (kind === 'toggleProduct') return run(() => catalogueService.updateProduct(product.id, { active: !product.active }), `${product.name} ${product.active ? 'deactivated' : 'activated'}`);
    if (kind === 'toggleModule') return run(() => catalogueService.updateModule(product.id, module.id, { active: !module.active }), `${module.name} ${module.active ? 'deactivated' : 'activated'}`);
    setActionErr('');
    return setDialog({ kind, product, module });
  };
  useEffect(() => { if (!toast) return undefined; const t = setTimeout(() => setToast(''), 3000); return () => clearTimeout(t); }, [toast]);

  if (!rows && !err) return <LoadingPanel label="Loading product catalogue…" />;
  if (!rows && err) return <ErrorPanel title="Product catalogue unavailable" message={err} onRetry={load} />;
  const d = dialog;
  return (
    <>
      <div className="row wrap between gap16" style={{ alignItems: 'flex-end' }}>
        <div>
          <h1 className="h1">Product catalogue</h1>
          <p className="sub">Products and modules the AI may suggest for RFP requirements. Changes apply to the next mapping run; no redeploy needed.</p>
        </div>
        {admin && <button className="btn-p" onClick={() => open('product', null)}>+ Add product</button>}
      </div>
      {!admin && <p className="banner s13">View only. Ask an administrator to change the catalogue.</p>}
      {actionErr && <p className="err s13" role="alert">{actionErr}</p>}
      {err && <p className="err s13" role="alert">Could not refresh: {err}</p>}
      <div className="row wrap gap8">
        <input className="in" type="search" aria-label="Search catalogue" placeholder="Search product, module, description or P&L owner" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: '1 1 260px', maxWidth: 420 }} />
        <Pills label="Status" value={status} onChange={setStatus} options={STATUS_OPTIONS} />
      </div>
      {rows.length === 0 && <EmptyPanel title="No products" message="Nothing matches this search." />}
      <div className="col gap10">{rows.map((p) => <ProductCard key={p.id} p={p} admin={admin} open={open} />)}</div>

      {d?.kind === 'product' && <ProductForm busy={busy} err={actionErr} initial={d.product ? { ...d.product, description: d.product.description || '', pnlOwner: d.product.pnlOwner || '' } : null} onClose={() => setDialog(null)}
        onSave={(body) => run(() => (d.product ? catalogueService.updateProduct(d.product.id, body) : catalogueService.createProduct(body)), 'Product saved')} />}
      {d?.kind === 'module' && <ModuleForm busy={busy} err={actionErr} product={d.product} initial={d.module} onClose={() => setDialog(null)}
        onSave={(body) => run(() => (d.module ? catalogueService.updateModule(d.product.id, d.module.id, body) : catalogueService.createModule(d.product.id, body)), 'Module saved')} />}
      {d?.kind === 'history' && <HistoryDrawer product={d.product} userName={userName} onClose={() => setDialog(null)} />}
      <Toast msg={toast} />
    </>
  );
}
