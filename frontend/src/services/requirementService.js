import { apiFetch } from '../api/apiClient.js';
import { endpoints } from '../api/endpoints.js';
import { unwrapApiBody } from '../api/unwrap.js';

async function call(path, init) {
  return unwrapApiBody(await apiFetch(path, init));
}

/** Run states that are still working (poll until they change). */
export const RUN_ACTIVE = new Set(['QUEUED', 'PROCESSING']);

/** RFP requirement extraction, AI product/module suggestions and Sales Manager decisions (RFP Service). */
export const requirementService = {
  /** Queues a run for the latest (or given) document version; returns the run. */
  startRun: (rfpId, versionId) =>
    call(endpoints.rfpRequirementRun(rfpId), { method: 'POST', body: JSON.stringify(versionId ? { versionId } : {}) }),

  /** { job, items: [{ requirement, suggestion, decision }] } */
  review: async (rfpId, versionId) => {
    const q = versionId ? `?versionId=${encodeURIComponent(versionId)}` : '';
    const body = await call(`${endpoints.rfpRequirements(rfpId)}${q}`);
    return { job: body?.job ?? null, items: Array.isArray(body?.items) ? body.items : [] };
  },

  /** @param {{ action: 'ACCEPT'|'SELECT'|'REJECT'|'CLEAR', productId?: string, moduleId?: string|null, note?: string }} body */
  decide: (rfpId, requirementId, body) =>
    call(endpoints.rfpRequirementDecision(rfpId, requirementId), { method: 'PUT', body: JSON.stringify(body) }),

  history: async (rfpId, requirementId) => {
    const body = await call(endpoints.rfpRequirementHistory(rfpId, requirementId));
    return Array.isArray(body) ? body : [];
  },

  finalSelections: async (rfpId) => {
    const body = await call(endpoints.rfpRequirementSelections(rfpId));
    return Array.isArray(body) ? body : [];
  },

  /** Persist SM product decisions onto linked lead / opportunity (idempotent). */
  applyToBusiness: (rfpId) =>
    call(endpoints.rfpRequirementApply(rfpId), { method: 'POST', body: JSON.stringify({}) }),
};
