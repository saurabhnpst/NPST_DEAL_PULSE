import { useState } from 'react';
import { useAuth } from '../store/Auth.jsx';
import { opportunityService } from '../services/opportunityService.js';
import { formatDateTimeIST } from '../lib/istDateTime.js';
import { entryLabel, openRequest, type FallbackEntry } from '../lib/reevaluation';
import { Badge } from './ui.jsx';

type Act = (change: (id: string) => Promise<unknown>, message: string) => Promise<boolean>;
interface Deal { fallbacks?: FallbackEntry[]; holdFrom?: string }
interface PanelProps { opp: Deal; stages: string[]; canDecide: boolean; canRequest: boolean; act: Act }
interface PlanForm { plan: string; suggestion: string; comment: string; stage: string }

/** On hold: the owning Sales user asks for a re-evaluation; the P&L Head reopens the deal, declines, or saves a fallback plan. */
export default function FallbackPanel({ opp, stages, canDecide, canRequest, act }: PanelProps) {
  const list = opp.fallbacks ?? [];
  const request = openRequest(list);
  const heldAt = opp.holdFrom && stages.includes(opp.holdFrom) ? opp.holdFrom : '';
  return (
    <section className="panel col gap12 hold-panel" aria-label="Fallback and reopen">
      <div>
        <h2 className="h2">Fallback &amp; reopen</h2>
        <p className="muted s13" style={{ margin: '4px 0 0' }}>The Sales owner can close this deal or request a re-evaluation. The P&amp;L Head then reopens it or declines, and can save a fallback plan at any time.</p>
      </div>
      {request && <p className="banner" style={{ margin: 0 }}>Re-evaluation requested, waiting for the P&amp;L Head: {request.comment}</p>}
      {canRequest && !request && <TextAction label="Reason for the re-evaluation *" button="Request re-evaluation" onSend={(text) => act((id) => opportunityService.requestReevaluation(id, text), 'Re-evaluation requested from the P&L Head')} />}
      {canDecide && <PlanEditor stages={stages} heldAt={heldAt} canReopen={!!request} act={act} />}
      {canDecide && request && <TextAction label="Comment for Sales *" button="Decline re-evaluation" onSend={(text) => act((id) => opportunityService.declineReevaluation(id, text), 'Re-evaluation declined; the deal stays on hold')} />}
      <EntryList list={list} />
    </section>
  );
}

/** A button that opens one required text box. */
function TextAction({ label, button, onSend }: { label: string; button: string; onSend: (text: string) => Promise<boolean> }) {
  const [text, setText] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (text === null) return <div><button type="button" className="btn" onClick={() => setText('')}>{button}</button></div>;
  const send = async () => {
    setBusy(true);
    if (await onSend(text.trim())) setText(null);
    setBusy(false);
  };
  return (
    <div className="col gap10" style={{ background: '#F7FAFE', borderRadius: 8, padding: 14 }}>
      <label className="fl">{label}<textarea className="in ta" rows={2} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} /></label>
      <div className="row gap8 wrap">
        <button type="button" className="btn-p" disabled={busy || !text.trim()} onClick={send}>{button}</button>
        <button type="button" className="btn" onClick={() => setText(null)}>Cancel</button>
      </div>
    </div>
  );
}

/** Fallback plan, and the stage to reopen at once Sales has asked for a re-evaluation. */
function PlanEditor({ stages, heldAt, canReopen, act }: { stages: string[]; heldAt: string; canReopen: boolean; act: Act }) {
  const [f, setF] = useState<PlanForm | null>(null);
  if (!f) return <div><button type="button" className="btn-p" onClick={() => setF({ plan: '', suggestion: '', comment: '', stage: heldAt || stages[0] })}>{canReopen ? 'Reopen or save a fallback plan' : '+ Define fallback'}</button></div>;
  const ready = !!f.plan.trim() && !!f.comment.trim();
  const body = { plan: f.plan.trim(), comment: f.comment.trim(), ...(f.suggestion.trim() ? { suggestion: f.suggestion.trim() } : {}) };
  const saveOnly = async () => { if (await act((id) => opportunityService.fallback(id, body), 'Fallback plan saved')) setF(null); };
  const reopen = async () => { if (await act((id) => opportunityService.reopen(id, { ...body, stage: f.stage }), `Opportunity reopened at ${f.stage}`)) setF(null); };
  return (
    <div className="col gap10" style={{ background: '#F7FAFE', borderRadius: 8, padding: 14 }}>
      <label className="fl">Fallback plan *<textarea className="in ta" rows={2} placeholder="e.g. Offer a phased rollout starting with the AA module in Q1" value={f.plan} onChange={(e) => setF({ ...f, plan: e.target.value })} /></label>
      <div className="grid2">
        <label className="fl">Suggestion<textarea className="in ta" rows={2} placeholder="e.g. Revisit pricing with an opex model" value={f.suggestion} onChange={(e) => setF({ ...f, suggestion: e.target.value })} /></label>
        <label className="fl">Comment *<textarea className="in ta" rows={2} placeholder="Context for the team" value={f.comment} onChange={(e) => setF({ ...f, comment: e.target.value })} /></label>
      </div>
      {canReopen
        ? <label className="fl" style={{ maxWidth: 320 }}>Reopen at stage<select className="in" value={f.stage} onChange={(e) => setF({ ...f, stage: e.target.value })}>{stages.map((s) => <option key={s}>{s}</option>)}</select><span className="note">Used only when you reopen{heldAt ? ` · was at ${heldAt} before the hold` : ''}</span></label>
        : <p className="muted s13" style={{ margin: 0 }}>The deal can be reopened once its Sales owner requests a re-evaluation.</p>}
      <div className="row gap8 wrap">
        <button type="button" className="btn" disabled={!ready} onClick={saveOnly}>Save fallback</button>
        {canReopen && <button type="button" className="btn-p" disabled={!ready} onClick={reopen}>Approve &amp; reopen opportunity</button>}
        <button type="button" className="btn" onClick={() => setF(null)}>Cancel</button>
      </div>
    </div>
  );
}

function EntryList({ list }: { list: FallbackEntry[] }) {
  const { userName } = useAuth() as { userName: (id: string) => string };
  if (!list.length) return <p className="muted s13" style={{ margin: 0 }}>No fallback defined yet.</p>;
  return (
    <ol className="cmt-list">
      {list.map((entry) => {
        const label = entryLabel(entry);
        return (
          <li key={`${entry.at}-${entry.kind}`} className={'cmt ' + (entry.kind === 'Reopened' ? 'g' : 'a')}>
            <div className="row between gap8 wrap"><Badge tone={label.tone}>{label.text}</Badge><span className="s12 muted">{userName(entry.by)} · {formatDateTimeIST(entry.at)}</span></div>
            {entry.plan && <div className="s14" style={{ marginTop: 6 }}><b>Plan:</b> {entry.plan}</div>}
            {entry.suggestion && <div className="s14"><b>Suggestion:</b> {entry.suggestion}</div>}
            {entry.comment && <div className="s13 muted">{entry.comment}</div>}
          </li>
        );
      })}
    </ol>
  );
}
