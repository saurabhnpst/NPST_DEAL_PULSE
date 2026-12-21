import { apiFetch } from '../api/apiClient.js';
import { endpoints } from '../api/endpoints.js';
import { unwrapApiBody } from '../api/unwrap.js';
import { uploadFile } from './documentService.js';
import { PORTAL_TO_UI, reviewFields, uiValueForExtractedField } from '../mappers/rfpExtractionMapper.js';
import { isAiFilled, needsReview } from '../lib/aiReview.ts';
import { rfpWithoutSynopsis } from '../lib/synopsisDraft.ts';

const PDF_DONE = new Set(['completed', 'partial', 'failed']);
const PDF_ACTIVE = new Set(['pending', 'processing']);
const EXTRACT_DONE = new Set(['review_pending', 'partially_completed', 'failed', 'confirmed', 'completed']);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function call(path, init) {
  const body = await apiFetch(path, init);
  return unwrapApiBody(body);
}

async function poll(getStatus, isTerminal, { intervalMs = 2500, timeoutMs = 600000, onTick } = {}) {
  const deadline = Date.now() + timeoutMs;
  let last;
  while (Date.now() < deadline) {
    last = await getStatus();
    if (onTick) onTick(last);
    if (isTerminal(last)) return last;
    await sleep(intervalMs);
  }
  throw new Error('Processing timed out. Check the job status in the backend or try again later.');
}

export const rfpService = {
  list: async (query = '') => {
    const body = await call(`${endpoints.rfps}${query ? `?${query}` : ''}`);
    return Array.isArray(body) ? body : body?.data ?? [];
  },
  get: (id) => call(endpoints.rfp(id)),
  create: (payload) => call(endpoints.rfps, { method: 'POST', body: JSON.stringify(payload) }),
  update: (id, payload) => call(endpoints.rfp(id), { method: 'PATCH', body: JSON.stringify(payload) }),

  registerVersion: (rfpId, documentId, label) =>
    call(endpoints.rfpVersions(rfpId), {
      method: 'POST',
      body: JSON.stringify({
        documentId,
        versionType: 'initial',
        label: label || 'Initial RFP',
      }),
    }),

  startPdfProcessing: async (rfpId, documentId) => {
    try {
      return await call(endpoints.rfpDocumentProcessing(rfpId, documentId), { method: 'POST' });
    } catch (e) {
      if (e?.status === 409) {
        return rfpService.getPdfProcessingStatus(rfpId, documentId);
      }
      throw e;
    }
  },

  getPdfProcessingStatus: (rfpId, documentId) =>
    call(endpoints.rfpDocumentProcessing(rfpId, documentId)),

  pollPdfProcessing: (rfpId, documentId, opts) =>
    poll(
      () => rfpService.getPdfProcessingStatus(rfpId, documentId),
      (s) => PDF_DONE.has(String(s?.status || '').toLowerCase()),
      opts,
    ),

  startExtraction: async (rfpId, versionId) => {
    try {
      return await call(endpoints.rfpVersionExtraction(rfpId, versionId), { method: 'POST' });
    } catch (e) {
      if (e?.status === 409) {
        return rfpService.getExtractionStatus(rfpId, versionId);
      }
      throw e;
    }
  },

  getExtractionStatus: (rfpId, versionId) =>
    call(endpoints.rfpVersionExtraction(rfpId, versionId)),

  pollExtraction: (rfpId, versionId, opts) =>
    poll(
      () => rfpService.getExtractionStatus(rfpId, versionId),
      (s) => EXTRACT_DONE.has(String(s?.status || '').toLowerCase()),
      opts,
    ),

  listExtractedFields: (rfpId, versionId) => call(endpoints.rfpVersionFields(rfpId, versionId)),

  reviewField: (rfpId, versionId, fieldId, body) =>
    call(endpoints.rfpFieldReview(rfpId, versionId, fieldId), {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  confirmVersion: (rfpId, versionId) =>
    call(endpoints.rfpVersionConfirm(rfpId, versionId), { method: 'POST' }),

  /** Fields of the newest document version, to continue a review after the page was reopened. */
  latestFields: async (rfpId) => {
    const versions = await call(endpoints.rfpVersions(rfpId));
    const latest = Array.isArray(versions) ? versions[versions.length - 1] : null;
    if (!latest) return null;
    const fields = await rfpService.listExtractedFields(rfpId, latest.id);
    return { versionId: latest.id, fields: Array.isArray(fields) ? fields : fields?.data ?? [] };
  },

  /** The RFP uploaded for a lead that has no synopsis yet, with its extracted fields; null when there is none. */
  openForLead: async (leadId) => {
    const body = await call(`${endpoints.rfps}/lead/${leadId}`);
    const rfp = rfpWithoutSynopsis(Array.isArray(body) ? body : body?.data ?? []);
    if (!rfp) return null;
    const latest = await rfpService.latestFields(rfp.id);
    return { rfp, fields: latest?.fields ?? [] };
  },

  listConfirmedFields: (rfpId) => call(endpoints.rfpConfirmedFields(rfpId)),

  linkToLead: (rfpId, leadId) => rfpService.update(rfpId, { leadId }),

  /**
   * Full upload → extract pipeline. Reuses `existing.rfpId` when provided to avoid duplicate RFP rows.
   */
  async runExtractionWorkflow({
    file,
    part,
    existing = {},
    leadId,
    ownerId,
    title,
    issuerName,
    onStep,
  }) {
    if (!file) throw new Error('No file selected');
    const fileName = file.name || 'RFP.pdf';
    let { rfpId, documentId } = existing;

    onStep?.(0);
    const newDocumentId = await uploadFile(file);
    if (documentId && documentId === newDocumentId) {
      // same content deduped by document service
    }
    documentId = newDocumentId;

    onStep?.(1);
    const payload = {
      documentId,
      ownerId: ownerId || undefined,
      leadId: leadId || undefined,
      issuerName: issuerName || undefined,
      title: title || fileName.replace(/\.(pdf|docx?)$/i, '') || 'RFP document',
    };
    if (part === 'synopsis') payload.synopsisStatus = 'Draft';

    if (rfpId) {
      await rfpService.update(rfpId, payload);
    } else {
      const created = await rfpService.create({ ...payload, status: 'Draft' });
      rfpId = created.id;
    }

    onStep?.(2);
    const version = await rfpService.registerVersion(rfpId, documentId, fileName);
    const versionId = version.id;

    onStep?.(3);
    await rfpService.startPdfProcessing(rfpId, documentId);
    const pdfStatus = await rfpService.pollPdfProcessing(rfpId, documentId, {
      onTick: (s) => {
        if (PDF_ACTIVE.has(String(s?.status).toLowerCase())) onStep?.(3);
      },
    });
    const pdfState = String(pdfStatus?.status || '').toLowerCase();
    if (pdfState === 'failed') {
      throw new Error(pdfStatus?.errorMessage || 'PDF processing failed');
    }

    onStep?.(4);
    await rfpService.startExtraction(rfpId, versionId);
    const extractStatus = await rfpService.pollExtraction(rfpId, versionId);
    const exState = String(extractStatus?.status || '').toLowerCase();
    if (exState === 'failed') {
      throw new Error(extractStatus?.errorMessage || 'Information extraction failed');
    }

    const fields = await rfpService.listExtractedFields(rfpId, versionId);

    return {
      rfpId,
      documentId,
      versionId,
      fileName,
      fields: Array.isArray(fields) ? fields : fields?.data ?? [],
      pdfStatus,
      extractStatus,
    };
  },

  /** Explicit user confirmation: review each field from form, then bulk-confirm version. */
  async confirmExtractedFields(session, formValues, part) {
    const { rfpId, versionId, fields } = session;
    if (!rfpId || !versionId || !fields?.length) {
      throw new Error('Nothing to confirm. Run extraction first.');
    }

    if (reviewFields(fields, part).some(needsReview)) {
      throw new Error('Accept or clear the AI-filled fields first.');
    }
    for (const field of fields) {
      // AI values are decided one by one, never in bulk
      if (needsReview(field) || field.reviewStatus === 'rejected') continue;
      if (isAiFilled(field) && !PORTAL_TO_UI[field.portalTarget]?.[part]) continue;
      const uiVal = uiValueForExtractedField(field, part, formValues);
      const base = field.correctedValue ?? field.extractedValue ?? '';
      if (!uiVal && !base) continue;

      if (uiVal && uiVal !== base) {
        await rfpService.reviewField(rfpId, versionId, field.id, {
          action: 'corrected',
          value: uiVal,
        });
      } else if (base) {
        await rfpService.reviewField(rfpId, versionId, field.id, { action: 'accepted' });
      }
    }

    return rfpService.confirmVersion(rfpId, versionId);
  },
};