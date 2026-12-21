import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../store/Auth.jsx';
import { useBusinessData } from '../store/BusinessData.jsx';
import { assignmentService } from '../services/assignmentService.js';
import {
  canManageTechnicalAssignments,
  isPresalesSolutionAssignee,
} from '../lib/assignmentRoles.js';
import {
  availableHandoffActions,
  canRequestHandoff,
  validateHandoffAction,
  handoffStatusTone,
} from '../lib/handoffWorkflow.js';
import {
  ASSIGNMENT_STATUS_TONE,
  REQUIREMENT_STATUS_TONE,
  assignmentLeadLabel,
  orDash,
  requirementTraceability,
  salesManagerDecisionSummary,
} from '../mappers/technicalAssignmentMapper.js';
import { PRODUCTS } from '../data/defaults.js';
import { Badge } from './ui.jsx';
import { LoadingPanel, ErrorPanel, EmptyPanel } from './AsyncState.jsx';

function RequirementTraceBlock({ req }) {
  const trace = requirementTraceability(req);
  const sm = salesManagerDecisionSummary(req);
  return (
    <div className="col gap6 s12 muted">
      <div className="row wrap gap10">
        <span><b>Clause</b> {trace.clauseRef}</span>
        <span><b>Page</b> {trace.pageNumber}</span>
        <span><b>Source</b> {trace.source}</span>
        <span><b>Extraction</b> {trace.extractionMethod} · {trace.textStatus}</span>
      </div>
      <div><b>RFP req id</b> <span className="mono">{trace.rfpRequirementId}</span></div>
      {trace.rfpId !== '—' && <div><b>RFP id</b> <span className="mono">{trace.rfpId}</span></div>}
      {trace.evidence !== '—' && <p style={{ margin: 0 }}><b>Evidence</b> {trace.evidence}</p>}
      <p style={{ margin: 0 }} className="s13">
        <b>Sales Manager product decision</b> — {sm.label}
        {sm.detail ? <span className="muted"> ({sm.detail})</span> : null}
      </p>
      <p style={{ margin: 0 }} className="s13">
        <b>Workstream product</b> {orDash(req.productTsp)}
        {req.reviewReason ? <span className="warn"> · {req.reviewReason}</span> : null}
      </p>
    </div>
  );
}

/** Products without a default Tech Lead: Pre-Sales names one by hand (still needs approval). */
function ProposeLead({ req, users, busy, onPropose }) {
  const [leadId, setLeadId] = useState('');
  return (
    <div className="row gap6 wrap" style={{ marginTop: 6 }}>
      <select className="in" style={{ minWidth: 120 }} aria-label={`Tech Lead for ${req.productTsp}`} value={leadId} onChange={(e) => setLeadId(e.target.value)} disabled={busy}>
        <option value="">— Tech Lead —</option>
        {(users || []).filter((u) => u.id).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
      </select>
      <button type="button" className="btn" disabled={busy || !leadId} onClick={() => onPropose(req.productTsp, Number(leadId))}>Propose Tech Lead</button>
    </div>
  );
}

/** Sales asks Pre-Sales / Solution for support on this opportunity. */
function RequestHandoffForm({ busy, users, presalesUserId, onRequest }) {
  const [form, setForm] = useState({ title: '', requestedSupport: '', dueDate: '', assigneeUserId: presalesUserId ? String(presalesUserId) : '' });
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  return (
    <div className="panel col gap10">
      <h4 className="h2" style={{ margin: 0, fontSize: '1rem' }}>Request Pre-Sales support</h4>
      <label className="fl s13">Title<input className="in" maxLength={255} value={form.title} onChange={set('title')} disabled={busy} /></label>
      <label className="fl s13">Support needed<textarea className="in ta" rows={2} value={form.requestedSupport} onChange={set('requestedSupport')} disabled={busy} /></label>
      <div className="row gap10 wrap">
        <label className="fl s13">Due date<input className="in" type="date" value={form.dueDate} onChange={set('dueDate')} disabled={busy} /></label>
        <label className="fl s13">Pre-Sales person *<select className="in" value={form.assigneeUserId} onChange={set('assigneeUserId')} disabled={busy}>
          <option value="">Choose…</option>
          {presalesUsers(users).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </select></label>
      </div>
      <div><button type="button" className="btn-p" disabled={busy || !form.title.trim() || !form.assigneeUserId} onClick={() => onRequest(form)}>{busy ? 'Sending…' : 'Send to Pre-Sales'}</button></div>
    </div>
  );
}

function RequirementRow({ req, onMap, mapValue, onMapChange, canMap, busy, sm, users, proposeBusy, onPropose }) {
  return (
    <tr>
      <td className="w500">
        <div className="s13"><b>{req.title}</b></div>
        <RequirementTraceBlock req={req} />
      </td>
      <td><Badge tone={REQUIREMENT_STATUS_TONE[req.status] || 'gray'}>{req.status}</Badge></td>
      <td>
        {canMap ? (
          <div className="row gap6 wrap">
            <select className="in" style={{ minWidth: 120 }} value={mapValue} onChange={(e) => onMapChange(req.id, e.target.value)}>
              <option value="">— unmapped —</option>
              {PRODUCTS.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
            <button type="button" className="btn" disabled={busy} onClick={() => onMap(req.id, mapValue === '' ? null : mapValue)}>
              {busy ? '…' : 'Set product'}
            </button>
          </div>
        ) : (
          <span className="s12 muted">{orDash(req.productTsp)}</span>
        )}
        {sm && req.productTsp && <ProposeLead req={req} users={users} busy={proposeBusy} onPropose={onPropose} />}
      </td>
    </tr>
  );
}

function AssignmentCard({ assignment, sm, users, busy, onApprove, onReturn, onChange }) {
  const [comment, setComment] = useState('');
  const [leadId, setLeadId] = useState(assignment.proposedTechLeadUserId || '');
  const reqs = assignment.requirements || [];
  return (
    <section className="panel col gap10">
      <div className="row between wrap gap8">
        <h3 className="h2" style={{ margin: 0 }}>{assignment.productTsp} technical assignment</h3>
        <Badge tone={ASSIGNMENT_STATUS_TONE[assignment.status] || 'gray'}>{assignment.status}</Badge>
      </div>
      <p className="s13 muted" style={{ margin: 0 }}>
        <b>Pre-Sales / Solution & Tech Lead ownership</b> — {assignmentLeadLabel(assignment)}
        {assignment.version ? ` · v${assignment.version}` : ''}
      </p>
      {reqs.length > 0 && (
        <ul className="s13" style={{ margin: 0, paddingLeft: 18 }}>
          {reqs.map((r) => <li key={r.id}>{r.title}</li>)}
        </ul>
      )}
      {sm && assignment.status === 'PENDING_APPROVAL' && (
        <div className="col gap8" style={{ background: '#F7FAFE', padding: 12, borderRadius: 8 }}>
          <label className="fl s13">Comment<textarea className="in ta" rows={2} value={comment} onChange={(e) => setComment(e.target.value)} /></label>
          <label className="fl s13">Proposed Tech Lead (change)<select className="in" value={leadId} onChange={(e) => setLeadId(e.target.value)}>
            <option value="">—</option>
            {assignment.proposedTechLeadUserId && !users.some((u) => String(u.id) === String(assignment.proposedTechLeadUserId)) && (
              <option value={assignment.proposedTechLeadUserId}>{orDash(assignment.proposedTechLeadName)}</option>
            )}
            {users.filter((u) => u.id).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select></label>
          <div className="row gap8 wrap">
            <button type="button" className="btn-p" disabled={busy} onClick={() => onApprove(assignment.id, comment)}>Approve Tech Lead</button>
            <button type="button" className="btn" disabled={busy || !leadId} onClick={() => onChange(assignment.id, Number(leadId), comment)}>Change proposed lead</button>
            <button type="button" className="btn" disabled={busy || !comment.trim()} onClick={() => onReturn(assignment.id, comment)}>Return proposal</button>
          </div>
          <p className="s12 muted" style={{ margin: 0 }}>Approving notifies the Tech Lead; this is separate from Sales Manager product mapping on each requirement.</p>
        </div>
      )}
      {assignment.status === 'APPROVED' && (
        <p className="ok s13" style={{ margin: 0 }}>Approved — {orDash(assignment.techLeadName)} owns this product workstream.</p>
      )}
    </section>
  );
}

function presalesUsers(users) {
  return (users || []).filter((u) => isPresalesSolutionAssignee(u));
}

function HandoffWorkflowCard({
  handoff,
  opportunityId,
  profile,
  handoffBusy,
  onAccept,
  onReturn,
  onResubmit,
}) {
  const [returnNote, setReturnNote] = useState('');
  const [resubmitNote, setResubmitNote] = useState('');
  const actions = availableHandoffActions(handoff, { profile });
  const busyFor = handoffBusy?.id === handoff.id;
  const anyHandoffBusy = handoffBusy != null;
  const pending = Array.isArray(handoff.pendingInputs) ? handoff.pendingInputs : [];

  return (
    <article className="panel col gap10" data-handoff-id={handoff.id}>
      <div className="row between wrap gap8">
        <h4 className="h2" style={{ margin: 0, fontSize: '1rem' }}>{handoff.title}</h4>
        <Badge tone={handoffStatusTone(handoff.status)}>{handoff.status}</Badge>
      </div>
      <dl className="s13 col gap4" style={{ margin: 0 }}>
        <div className="row gap6"><dt className="muted" style={{ margin: 0 }}>Requested by</dt><dd style={{ margin: 0 }}>{orDash(handoff.requestedByName)}</dd></div>
        {handoff.requestedSupport && (
          <div><dt className="muted" style={{ display: 'inline' }}>Support needed</dt><dd style={{ margin: '4px 0 0' }}>{handoff.requestedSupport}</dd></div>
        )}
        {handoff.dueDate && <div className="row gap6"><dt className="muted" style={{ margin: 0 }}>Due</dt><dd style={{ margin: 0 }}>{handoff.dueDate}</dd></div>}
        {pending.length > 0 && (
          <div>
            <dt className="muted">Pending inputs</dt>
            <dd style={{ margin: '4px 0 0' }}><ul style={{ margin: 0, paddingLeft: 18 }}>{pending.map((p) => <li key={p}>{p}</li>)}</ul></dd>
          </div>
        )}
        {(handoff.assigneeName || handoff.assigneeUserId) && (
          <div className="row gap6"><dt className="muted" style={{ margin: 0 }}>Solutions owner</dt><dd style={{ margin: 0 }}>{orDash(handoff.assigneeName)}</dd></div>
        )}
        {handoff.returnNote && (
          <div className="warn">
            <dt className="muted">Return reason</dt>
            <dd style={{ margin: '4px 0 0' }}>{handoff.returnNote}</dd>
          </div>
        )}
      </dl>
      {actions.includes('accept') && (
        <div className="col gap8" style={{ background: '#F7FAFE', padding: 12, borderRadius: 8 }}>
          <p className="s12 muted" style={{ margin: 0 }}>Pre-Sales / Solution: accept this request for the person Sales named.</p>
          <button
            type="button"
            className="btn-p"
            disabled={anyHandoffBusy}
            onClick={() => onAccept(handoff.id)}
          >
            {busyFor && handoffBusy?.action === 'accept' ? 'Accepting…' : 'Accept handoff'}
          </button>
        </div>
      )}
      {actions.includes('return') && (
        <div className="col gap8">
          <label className="fl s13">Return to Sales — reason required
            <textarea className="in ta" rows={3} value={returnNote} onChange={(e) => setReturnNote(e.target.value)} disabled={anyHandoffBusy} />
          </label>
          <button
            type="button"
            className="btn"
            disabled={anyHandoffBusy || !returnNote.trim()}
            onClick={() => onReturn(handoff.id, returnNote)}
          >
            {busyFor && handoffBusy?.action === 'return' ? 'Returning…' : 'Return to Sales'}
          </button>
        </div>
      )}
      {actions.includes('resubmit') && (
        <div className="col gap8">
          <label className="fl s13">Optional note for Pre-Sales
            <textarea className="in ta" rows={2} value={resubmitNote} onChange={(e) => setResubmitNote(e.target.value)} disabled={anyHandoffBusy} />
          </label>
          <button
            type="button"
            className="btn-p"
            disabled={anyHandoffBusy}
            onClick={() => onResubmit(handoff.id, resubmitNote)}
          >
            {busyFor && handoffBusy?.action === 'resubmit' ? 'Sending…' : 'Resubmit to Pre-Sales'}
          </button>
        </div>
      )}
      {actions.length === 0 && handoff.status === 'REQUESTED' && (
        <p className="s12 muted" style={{ margin: 0 }}>Awaiting Pre-Sales / Solution acceptance.</p>
      )}
    </article>
  );
}

/** RFP-derived requirements → technical assignment & handoff visibility on an opportunity. */
export default function TechnicalAssignmentPanel({ opportunityId, presalesUserId, onMessage }) {
  const { profile, users } = useAuth();
  const { reloadWorkflow } = useBusinessData();
  const sm = canManageTechnicalAssignments(profile);
  const [state, setState] = useState({ status: 'loading' });
  const [busy, setBusy] = useState(false);
  const [mapDraft, setMapDraft] = useState({});
  const [mapBusyId, setMapBusyId] = useState(null);
  const [handoffBusy, setHandoffBusy] = useState(null);

  const load = useCallback(async () => {
    if (!opportunityId) return;
    setState({ status: 'loading' });
    try {
      const [workspace, handoffsRaw] = await Promise.all([
        assignmentService.forOpportunity(opportunityId),
        assignmentService.listHandoffs({ opportunityId }).catch(() => []),
      ]);
      const handoffs = Array.isArray(handoffsRaw) ? handoffsRaw : [];
      setState({ status: 'ready', workspace, handoffs });
    } catch (e) {
      setState({ status: 'error', message: e?.message || 'Could not load technical assignments' });
    }
  }, [opportunityId]);

  useEffect(() => { load(); }, [load]);

  const syncRfp = async () => {
    setBusy(true);
    try {
      const res = await assignmentService.autoAssignFromRfp(opportunityId);
      const parts = ['added', 'updated', 'unchanged']
        .map((k) => (res?.[k] != null ? `${res[k]} ${k}` : null))
        .filter(Boolean);
      const detail = parts.length ? ` (${parts.join(', ')})` : '';
      onMessage?.(`Synced confirmed RFP requirements and refreshed technical proposals${detail}`);
      await load();
    } catch (e) {
      onMessage?.(e?.message || 'RFP sync failed');
    } finally {
      setBusy(false);
    }
  };

  const wrap = async (fn, okMsg) => {
    setBusy(true);
    try {
      await fn();
      onMessage?.(okMsg);
      await load();
    } catch (e) {
      onMessage?.(e?.message || 'Action failed');
    } finally {
      setBusy(false);
    }
  };

  const runHandoffAction = async (handoffId, action, payload, successMsg) => {
    const v = validateHandoffAction(action, payload);
    if (!v.ok) {
      onMessage?.(v.message);
      return;
    }
    setHandoffBusy({ id: handoffId, action });
    try {
      if (action === 'accept') {
        await assignmentService.acceptHandoff(handoffId, {
          opportunityId: opportunityId || undefined,
        });
      } else if (action === 'return') {
        await assignmentService.returnHandoff(handoffId, payload.note);
      } else if (action === 'resubmit') {
        await assignmentService.resubmitHandoff(handoffId, payload.note || null);
      } else if (action === 'request') {
        await assignmentService.createHandoff({
          opportunityId,
          title: payload.title.trim(),
          requestedSupport: payload.requestedSupport.trim() || null,
          dueDate: payload.dueDate || null,
          assigneeUserId: Number(payload.assigneeUserId),
        });
      }
      onMessage?.(successMsg);
      // dashboards read the handoff queues from the shared store
      await Promise.all([load(), reloadWorkflow()]);
    } catch (e) {
      onMessage?.(e?.message || 'Handoff action failed');
    } finally {
      setHandoffBusy(null);
    }
  };

  const mapProduct = async (reqId, productTsp) => {
    setMapBusyId(reqId);
    try {
      await assignmentService.mapRequirementProduct(reqId, productTsp);
      onMessage?.(productTsp ? `Requirement mapped to ${productTsp}` : 'Requirement marked unmapped');
      await load();
    } catch (e) {
      onMessage?.(e?.message || 'Could not update requirement');
    } finally {
      setMapBusyId(null);
    }
  };

  if (!opportunityId) {
    return <EmptyPanel title="Technical assignment" message="Link an opportunity to manage RFP-derived technical ownership." />;
  }
  if (state.status === 'loading') return <LoadingPanel label="Loading technical assignments…" />;
  if (state.status === 'error') {
    return <ErrorPanel title="Technical assignment unavailable" message={state.message} onRetry={load} />;
  }

  const { workspace, handoffs } = state;
  const assignments = workspace.assignments || [];
  const reviewQueue = workspace.reviewQueue || [];
  const empty = assignments.length === 0 && reviewQueue.length === 0;

  return (
    <section className="col gap14" aria-label="Technical assignment and handoffs">
      <div className="row between wrap gap8">
        <div>
          <h2 className="h2" style={{ margin: 0 }}>Technical assignment (RFP requirements)</h2>
          <p className="s13 muted" style={{ margin: '4px 0 0' }}>
            Confirmed RFP requirements feed product workstreams. Sales Manager decisions set products; Pre-Sales / Solution approves Tech Leads.
          </p>
        </div>
        <div className="row gap8 wrap">
          <button type="button" className="btn" disabled={busy} onClick={load}>{busy ? '…' : 'Refresh'}</button>
          {sm && <button type="button" className="btn-p" disabled={busy} onClick={syncRfp}>{busy ? 'Syncing…' : 'Sync from RFP'}</button>}
        </div>
      </div>

      <section className="col gap10" aria-label="Pre-Sales handoffs">
        <h3 className="h2" style={{ margin: 0, fontSize: '1rem' }}>Pre-Sales handoffs</h3>
        {handoffs.length === 0 ? (
          <p className="s13 muted panel" style={{ margin: 0 }}>No Sales → Pre-Sales handoffs for this opportunity yet.</p>
        ) : (
          handoffs.map((h) => (
            <HandoffWorkflowCard
              key={h.id}
              handoff={h}
              opportunityId={opportunityId}
              profile={profile}
              handoffBusy={handoffBusy}
              onAccept={(id) => runHandoffAction(id, 'accept', {}, 'Handoff accepted')}
              onReturn={(id, note) => runHandoffAction(id, 'return', { note }, 'Handoff returned to Sales')}
              onResubmit={(id, note) => runHandoffAction(id, 'resubmit', { note }, 'Handoff resubmitted to Pre-Sales')}
            />
          ))
        )}
        {canRequestHandoff(handoffs, { profile }) && (
          <RequestHandoffForm
            busy={handoffBusy != null}
            users={users}
            presalesUserId={presalesUserId}
            onRequest={(form) => runHandoffAction('new', 'request', form, 'Handoff sent to Pre-Sales')}
          />
        )}
      </section>

      {empty ? (
        <EmptyPanel
          title="No RFP requirements in Assignment Service yet"
          message="Pre-Sales runs Sync from RFP after Sales confirms requirement products on the lead/RFP review. Unmapped items will appear in the review queue."
        />
      ) : (
        <>
          {assignments.map((a) => (
            <AssignmentCard
              key={a.id}
              assignment={a}
              sm={sm}
              users={users}
              busy={busy}
              onApprove={(id, c) => wrap(() => assignmentService.approve(id, c), 'Technical assignment approved')}
              onReturn={(id, c) => wrap(() => assignmentService.returnProposal(id, c), 'Proposal returned')}
              onChange={(id, lead, c) => wrap(() => assignmentService.changeTechLead(id, lead, c), 'Proposed Tech Lead updated')}
            />
          ))}
          {reviewQueue.length > 0 && (
            <section className="panel col gap10">
              <h3 className="h2" style={{ margin: 0, fontSize: '1rem' }}>Review queue (unmapped or unclear)</h3>
              <p className="s13 muted" style={{ margin: 0 }}>Map each requirement to a product workstream, or leave unmapped for manual follow-up.</p>
              <div className="tablewrap"><table>
                <thead><tr><th>Requirement</th><th>Status</th><th>Product</th></tr></thead>
                <tbody>
                  {reviewQueue.map((r) => (
                    <RequirementRow
                      key={r.id}
                      req={r}
                      canMap={sm}
                      busy={mapBusyId === r.id}
                      mapValue={mapDraft[r.id] ?? r.productTsp ?? ''}
                      onMapChange={(id, v) => setMapDraft((d) => ({ ...d, [id]: v }))}
                      onMap={mapProduct}
                      sm={sm}
                      users={users}
                      proposeBusy={busy}
                      onPropose={(product, leadId) => wrap(() => assignmentService.proposeTechLead(opportunityId, product, leadId), `Tech Lead proposed for ${product}`)}
                    />
                  ))}
                </tbody>
              </table></div>
            </section>
          )}
        </>
      )}
    </section>
  );
}