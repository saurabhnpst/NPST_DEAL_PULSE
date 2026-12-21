import { apiFetch } from '../api/apiClient.js';
import { endpoints } from '../api/endpoints.js';
import { unwrapApiBody } from '../api/unwrap.js';

async function call(path, init) {
  const body = await apiFetch(path, init);
  return unwrapApiBody(body);
}

function qs(params) {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v != null && v !== '') q.set(k, String(v));
  });
  const s = q.toString();
  return s ? `?${s}` : '';
}

/** Assignment Service: technical assignments, RFP requirements intake, review queue, handoffs. */
export const assignmentService = {
  forOpportunity: (opportunityId) => call(endpoints.assignmentOpportunity(opportunityId)),
  autoAssignFromRfp: (opportunityId) =>
    call(endpoints.assignmentAutoAssign(opportunityId), { method: 'POST', body: JSON.stringify({}) }),
  syncRfpRequirements: (opportunityId) =>
    call(endpoints.assignmentSyncRfp(opportunityId), { method: 'POST', body: JSON.stringify({}) }),
  /** Names a Tech Lead by hand when the product has no default one. */
  proposeTechLead: (opportunityId, productTsp, techLeadUserId) =>
    call(endpoints.assignmentPropose(opportunityId), {
      method: 'POST',
      body: JSON.stringify({ productTsp, techLeadUserId }),
    }),
  approve: (assignmentId, comment) =>
    call(endpoints.assignmentApprove(assignmentId), {
      method: 'POST',
      body: JSON.stringify({ comment: comment ?? null }),
    }),
  changeTechLead: (assignmentId, techLeadUserId, comment) =>
    call(endpoints.assignmentChange(assignmentId), {
      method: 'POST',
      body: JSON.stringify({ techLeadUserId, comment: comment ?? null }),
    }),
  returnProposal: (assignmentId, comment) =>
    call(endpoints.assignmentReturn(assignmentId), {
      method: 'POST',
      body: JSON.stringify({ comment }),
    }),
  mapRequirementProduct: (requirementId, productTsp) =>
    call(endpoints.requirementMap(requirementId), {
      method: 'PATCH',
      body: JSON.stringify({ productTsp }),
    }),
  listHandoffs: (params = {}) => call(`${endpoints.assignmentHandoffs}${qs(params)}`),
  createHandoff: (payload) =>
    call(endpoints.assignmentHandoffs, { method: 'POST', body: JSON.stringify(payload) }),
  acceptHandoff: (handoffId, body) =>
    call(endpoints.handoffAccept(handoffId), { method: 'POST', body: JSON.stringify(body) }),
  returnHandoff: (handoffId, note) =>
    call(endpoints.handoffReturn(handoffId), { method: 'POST', body: JSON.stringify({ note }) }),
  resubmitHandoff: (handoffId, note) =>
    call(endpoints.handoffResubmit(handoffId), { method: 'POST', body: JSON.stringify({ note: note ?? null }) }),
};