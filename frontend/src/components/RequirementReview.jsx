import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Badge, Pills } from './ui.jsx';
import { useAuth } from '../store/Auth.jsx';
import { requirementService, RUN_ACTIVE } from '../services/requirementService.js';
import { catalogueService } from '../services/catalogueService.js';
import { applySelectionsToLead } from '../mappers/requirementSelectionMapper.js';
import { requirementNote } from '../lib/aiReview.ts';
import { mappedProducts } from '../lib/mappedProducts.ts';
import MappedProducts from './MappedProducts.tsx';

// Sales Manager review of RFP requirements. AI suggestions are advisory and shown apart from
// the Sales Manager's own decisions; nothing here creates or blocks a lead. Requirements found
// by AI reach Pre-Sales only after a decision (the RFP Service enforces it).

const RUN_NOTE = {
  SUGGESTED: null,
  PARTIAL: 'AI suggestions are missing for some requirements (the AI service failed part-way). Choose products for those yourself.',
  SUGGESTIONS_OFF: 'AI product suggestions are off. Products named in a requirement are suggested by name; choose the others yourself.',
  AI_NOT_CONFIGURED: 'AI is switched off on the server. Requirements were found by text rules, and products named in them are suggested by name.',
  AI_FAILED: 'The AI service did not respond, so only products named in a requirement are suggested. Choose the others yourself or run again later.',
  CATALOGUE_UNAVAILABLE: 'The product catalogue could not be read, so there are no AI suggestions. Choose products yourself or run again later.',
  NO_REQUIREMENTS: 'No requirements were found in this RFP. You can still fill the lead form by hand.',
};

const ACTION_LABEL = { ACCEPTED: 'Accepted', CHANGED: 'Changed', MANUAL: 'Filled manually', REJECTED: 'Rejected', KEPT: 'Kept, no product', CLEARED: 'Left unfilled' };
const ACTION_TONE = { ACCEPTED: 'green', CHANGED: 'blue', MANUAL: 'blue', REJECTED: 'red', KEPT: 'green', CLEARED: 'gray' };
const FILTERS = ['All', 'Needs decision', 'Decided'];

const productLabel = (o) => (o?.productName ? o.productName + (o.moduleName ? ` › ${o.moduleName}` : '') : '');
const pct = (c) => (c == null ? '' : `${Math.round(Number(c) * 100)}%`);
const fmtWhen = (d) => (d ? new Date(d).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '');

/** "Run again" asks first when decisions exist: a new run starts a new list, and earlier decisions stay only in history. */
function RerunButton({ decidedCount, onRun, busy }) {
  const [asking, setAsking] = useState(false);
  if (!asking) return <button type="button" className="btn sm" disabled={busy} onClick={() => (decidedCount > 0 ? setAsking(true) : onRun())}>Run again</button>;
  return (
    <div className="row wrap gap6 s12" role="alert">
      <span>A new run makes a new requirement list. Your {decidedCount} decision(s) on this list stay in history but will not be applied to the lead.</span>
      <button type="button" className="btn-d sm" disabled={busy} onClick={() => { setAsking(false); onRun(); }}>Run again anyway</button>
      <button type="button" className="btn sm" onClick={() => setAsking(false)}>Keep this list</button>
    </div>
  );
}

function RunBanner({ job, onRun, busy, decidedCount }) {
  if (!job) {
    return (
      <div className="row wrap between gap8">
        <span className="s13 muted">List each requirement in the RFP, then choose a product for each one. AI suggestions, when on, are advisory.</span>
        <button type="button" className="btn" disabled={busy} onClick={onRun}>{busy ? 'Starting…' : 'Find requirements'}</button>
      </div>
    );
  }
  const active = RUN_ACTIVE.has(job.status);
  const aiNote = job.status === 'COMPLETED' ? requirementNote(job.errorCode) : null;
  const note = job.status === 'FAILED' ? `Requirement extraction failed (${job.errorCode || 'error'}). You can run it again or fill the lead by hand.` : RUN_NOTE[job.suggestionStatus];
  return (
    <div className="col gap8">
      <div className="row wrap between gap8">
        <span className="s13">
          {active ? 'Reading requirements and preparing suggestions…' : `${job.requirementCount} requirement(s) found`}
          {job.model ? <span className="muted"> · AI model {job.model}</span> : null}
        </span>
        {!active && <RerunButton decidedCount={decidedCount} onRun={onRun} busy={busy} />}
      </div>
      {aiNote && <p className="banner s13" role="status">{aiNote}</p>}
      {note && <p className="banner s13" role="status">{note}</p>}
    </div>
  );
}

function SuggestionCell({ s }) {
  if (!s || s.status === 'NOT_AVAILABLE') return <div className="req-ai none s12 muted">No AI suggestion{s?.rationale ? ` — ${s.rationale}` : ''}</div>;
  return (
    <div className="req-ai">
      <div className="req-tag">{s.status === 'SUGGESTED' && !s.model ? 'Matched by name · advisory' : 'AI suggestion · advisory'}</div>
      {s.status === 'SUGGESTED' && <div className="w600 s13">{productLabel(s)}</div>}
      {s.status === 'UNCLASSIFIED' && <div className="s13 muted">Unclassified — no catalogue product fits</div>}
      {s.status === 'DISCARDED_INVALID' && <div className="s13 muted">No usable suggestion — the AI named something outside the catalogue</div>}
      <div className="row wrap gap8 s12">
        {s.confidence != null && <span className={Number(s.confidence) < 0.5 ? 'rfpx-miss' : 'muted'}>Confidence {pct(s.confidence)}{Number(s.confidence) < 0.5 ? ' (low)' : ''}</span>}
        {s.ambiguous && <Badge tone="amber">Ambiguous</Badge>}
      </div>
      {s.rationale && <div className="s12 muted">{s.rationale}</div>}
      {s.evidence && <div className="s12">“{s.evidence}”</div>}
      {s.invalidReference && <div className="s12 rfpx-miss">Discarded: {s.invalidReference} is not in the catalogue</div>}
    </div>
  );
}

function DecisionCell({ d, userName }) {
  if (!d) return <div className="s12 muted">Not decided</div>;
  return (
    <div className="req-dec">
      <div className="req-tag">Your decision</div>
      <Badge tone={ACTION_TONE[d.action]}>{ACTION_LABEL[d.action] || d.action}</Badge>
      {d.productName && <div className="w600 s13">{productLabel(d)}</div>}
      {d.note && <div className="s12">{d.note}</div>}
      <div className="s12 muted">{userName(d.decidedBy)} · {fmtWhen(d.decidedAt)}</div>
    </div>
  );
}

function DecisionEditor({ catalogue, initial, onSave, onCancel, busy }) {
  const [productId, setProductId] = useState(initial?.productId || '');
  const [moduleId, setModuleId] = useState(initial?.moduleId || '');
  const [note, setNote] = useState('');
  const product = catalogue.find((p) => p.id === productId);
  return (
    <div className="col gap8">
      <select className="in sm" aria-label="Product" value={productId} onChange={(e) => { setProductId(e.target.value); setModuleId(''); }}>
        <option value="">Choose product…</option>
        {catalogue.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
      {product?.modules?.length > 0 && (
        <select className="in sm" aria-label="Module" value={moduleId} onChange={(e) => setModuleId(e.target.value)}>
          <option value="">No module</option>
          {product.modules.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
      )}
      <input className="in sm" aria-label="Note" placeholder="Note (optional)" maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="row gap8">
        <button type="button" className="btn-p sm" disabled={!productId || busy} onClick={() => onSave({ action: 'SELECT', productId, moduleId: moduleId || null, note: note || undefined })}>Save</button>
        <button type="button" className="btn sm" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}

function RowActions({ item, catalogue, onDecide, busy }) {
  const [editing, setEditing] = useState(false);
  const s = item.suggestion;
  const hasAi = s?.status === 'SUGGESTED';
  const foundByAi = item.requirement.extractionMethod === 'LLM';
  if (editing) {
    return <DecisionEditor catalogue={catalogue} initial={item.decision || (hasAi ? s : null)} busy={busy}
      onCancel={() => setEditing(false)} onSave={async (body) => { if (await onDecide(body)) setEditing(false); }} />;
  }
  return (
    <div className="row wrap gap6">
      {hasAi && <button type="button" className="btn-ok sm" disabled={busy} onClick={() => onDecide({ action: 'ACCEPT' })}>Accept</button>}
      <button type="button" className="btn sm" disabled={busy || catalogue.length === 0} title={catalogue.length ? '' : 'Catalogue unavailable'} onClick={() => setEditing(true)}>{hasAi ? 'Change' : 'Choose product'}</button>
      {hasAi && <button type="button" className="btn-d sm" disabled={busy} onClick={() => onDecide({ action: 'REJECT' })}>Reject</button>}
      {foundByAi && item.decision?.action !== 'KEPT' && <button type="button" className="btn sm" disabled={busy} onClick={() => onDecide({ action: 'KEEP' })}>Keep, no product</button>}
      {item.decision && item.decision.action !== 'CLEARED' && <button type="button" className="btn sm" disabled={busy} onClick={() => onDecide({ action: 'CLEAR' })}>Clear</button>}
    </div>
  );
}

function RequirementRow({ item, catalogue, onDecide, busyId, userName }) {
  const r = item.requirement;
  const waiting = r.extractionMethod === 'LLM' && (!item.decision || item.decision.action === 'CLEARED');
  return (
    <tr>
      <td className="mono s12">{r.seq}</td>
      <td className="req-text">
        <div className="s13">{r.requirementText}</div>
        <div className="row wrap gap8 s12 muted">
          {r.pageNumber && <span>Page {r.pageNumber}</span>}
          {r.clauseRef && <span>Clause {r.clauseRef}</span>}
          {r.category && <span>{r.category}</span>}
          {r.extractionMethod === 'LLM' && <span>Found by AI</span>}
          {r.textStatus === 'UNVERIFIED' && <span className="rfpx-miss">Not a verbatim quote — check the RFP</span>}
        </div>
      </td>
      <td><SuggestionCell s={item.suggestion} /></td>
      <td>
        <DecisionCell d={item.decision} userName={userName} />
        {waiting && <div className="s12 rfpx-miss">Not sent to Pre-Sales until you decide</div>}
      </td>
      <td><RowActions item={item} catalogue={catalogue} busy={busyId === r.id} onDecide={(body) => onDecide(r.id, body)} /></td>
    </tr>
  );
}

function useReview(rfpId, versionId) {
  const [state, setState] = useState({ job: null, items: [], loaded: false });
  const [err, setErr] = useState('');
  const load = useCallback(async () => {
    if (!rfpId) return;
    try {
      const r = await requirementService.review(rfpId, versionId);
      setState({ ...r, loaded: true });
    } catch (e) {
      setErr(e?.message || 'Could not load requirements');
      setState((s) => ({ ...s, loaded: true }));
    }
  }, [rfpId, versionId]);
  useEffect(() => { load(); }, [load]);
  const active = RUN_ACTIVE.has(state.job?.status);
  useEffect(() => {
    if (!active) return undefined;
    const t = setTimeout(load, 3000);
    return () => clearTimeout(t);
  }, [active, state, load]);
  return { ...state, setState, err, setErr, load };
}

function useActiveCatalogue() {
  const [catalogue, setCatalogue] = useState([]);
  const [catErr, setCatErr] = useState('');
  useEffect(() => {
    catalogueService.list({ status: 'active' })
      .then(setCatalogue)
      .catch((e) => setCatErr(e?.message || 'Catalogue unavailable'));
  }, []);
  return { catalogue, catErr };
}

/**
 * `autoRun` starts the first run without a click; `onProducts` gets the products the requirements point to.
 * @param {{ rfpId: string, versionId?: string, form?: object, autoRun?: boolean, onProducts?: (products: object[]) => void, onApplyToLead?: (values: object, result: object) => void }} props
 */
export default function RequirementReview({ rfpId, versionId, form, autoRun, onProducts, onApplyToLead }) {
  const { userName } = useAuth();
  const review = useReview(rfpId, versionId);
  const { catalogue, catErr } = useActiveCatalogue();
  const [busyId, setBusyId] = useState('');
  const [running, setRunning] = useState(false);
  const [filter, setFilter] = useState('All');
  const [applyMsg, setApplyMsg] = useState(null);

  const run = async () => {
    setRunning(true);
    review.setErr('');
    try {
      const job = await requirementService.startRun(rfpId, versionId);
      review.setState({ job, items: [], loaded: true });
    } catch (e) {
      review.setErr(e?.message || 'Could not start requirement extraction');
    } finally {
      setRunning(false);
    }
  };

  // once per RFP version, as soon as we know there is no list yet
  const autoStarted = useRef('');
  const runKey = `${rfpId}:${versionId || ''}`;
  useEffect(() => {
    if (!autoRun || !review.loaded || review.job || review.err || autoStarted.current === runKey) return;
    autoStarted.current = runKey;
    run();
  }, [autoRun, review.loaded, review.job, review.err, runKey]); // eslint-disable-line

  const products = useMemo(() => mappedProducts(review.items), [review.items]);
  useEffect(() => { onProducts?.(products); }, [products]); // eslint-disable-line

  /** One decision for every open requirement of a product. */
  const decideProduct = async (product, action) => {
    for (const id of product.openIds) if (!(await decide(id, { action }))) return;
  };

  /** Returns true when saved. */
  const decide = async (requirementId, body) => {
    setBusyId(requirementId);
    review.setErr('');
    try {
      const decision = await requirementService.decide(rfpId, requirementId, body);
      review.setState((s) => ({ ...s, items: s.items.map((it) => (it.requirement.id === requirementId ? { ...it, decision } : it)) }));
      return true;
    } catch (e) {
      review.setErr(e?.message || 'Could not save the decision');
      return false;
    } finally {
      setBusyId('');
    }
  };

  const apply = async () => {
    review.setErr('');
    try {
      const apiResult = await requirementService.applyToBusiness(rfpId);
      const selections = await requirementService.finalSelections(rfpId);
      const result = applySelectionsToLead(selections, form || {});
      onApplyToLead?.(result.values, { ...result, opportunityId: apiResult?.opportunityId, persisted: apiResult });
      setApplyMsg({
        ...result,
        none: selections.length === 0,
        opportunityId: apiResult?.opportunityId,
        persistedLead: apiResult?.appliedToLead,
      });
    } catch (e) {
      review.setErr(e?.message || 'Could not apply selections to lead / opportunity');
    }
  };

  const items = useMemo(() => review.items.filter((it) => {
    const decided = !!it.decision && it.decision.action !== 'CLEARED';
    return filter === 'All' || (filter === 'Decided' ? decided : !decided);
  }), [review.items, filter]);
  const decidedCount = review.items.filter((it) => it.decision && it.decision.action !== 'CLEARED').length;

  if (!rfpId) return null;
  return (
    <section className="rfpx req-review" aria-label="RFP requirements and product mapping">
      <div>
        <div className="w600 s14">Requirements &amp; product mapping</div>
        <div className="s12 muted">AI suggestions are advisory. You decide each product/module; saving the lead never depends on it.</div>
      </div>
      <RunBanner job={review.job} onRun={run} busy={running} decidedCount={decidedCount} />
      {review.err && <p className="err s13" role="alert">{review.err}</p>}
      {catErr && <p className="banner s13" role="status">Product catalogue unavailable ({catErr}); choosing products is disabled for now.</p>}
      {onProducts && <MappedProducts products={products} busy={busyId !== ''} onDecide={decideProduct} />}
      {review.items.length > 0 && (
        <>
          <div className="row wrap between gap8">
            <Pills label="Requirement filter" value={filter} onChange={setFilter} options={FILTERS.map((f) => ({ value: f, label: f }))} />
            <span className="s13 muted">{decidedCount} of {review.items.length} decided</span>
          </div>
          <div className="tablewrap req-table">
            <table>
              <thead><tr><th>#</th><th>Requirement</th><th>Suggestion</th><th>Your decision</th><th>Actions</th></tr></thead>
              <tbody>
                {items.map((it) => <RequirementRow key={it.requirement.id} item={it} catalogue={catalogue} onDecide={decide} busyId={busyId} userName={userName} />)}
                {items.length === 0 && <tr><td colSpan={5} className="muted" style={{ textAlign: 'center', padding: 20 }}>Nothing in this filter.</td></tr>}
              </tbody>
            </table>
          </div>
          {onApplyToLead && (
            <div className="row wrap gap8">
              <button type="button" className="btn" onClick={apply}>Apply decisions to lead &amp; opportunity</button>
              <span className="s12 muted">Persists to the linked lead and opportunity when present; also fills empty form slots here.</span>
            </div>
          )}
          {applyMsg && <ApplyResult msg={applyMsg} />}
        </>
      )}
    </section>
  );
}

function ApplyResult({ msg }) {
  if (msg.none) return <p className="banner s13" role="status">No products chosen yet. Accept or choose products above first, or fill the lead by hand.</p>;
  return (
    <div className="col gap6" role="status">
      {msg.applied.length > 0 && <p className="ok s13">Applied to the lead form: {msg.applied.join(', ')}. Review before saving.</p>}
      {msg.flagged.length > 0 && (
        <div className="banner s13">
          Not applied — set these by hand if needed:
          <ul className="req-flags">{msg.flagged.map((f) => <li key={f.name}><b>{f.name}</b>: {f.reason}</li>)}</ul>
        </div>
      )}
    </div>
  );
}
