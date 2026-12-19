import { apiFetch, apiUpload, resolveApiBase } from '../api/apiClient.js';
import { endpoints } from '../api/endpoints.js';
import { unwrapApiBody } from '../api/unwrap.js';

/** Must match Document Service DOCUMENT_MAX_UPLOAD_BYTES (100 MB, the virus-scanner limit). */
const MAX_UPLOAD_MB = Number(import.meta.env.VITE_MAX_UPLOAD_MB) > 0 ? Number(import.meta.env.VITE_MAX_UPLOAD_MB) : 100;
export const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024;

/**
 * Checked before sending: an oversized upload is cut off by the server mid-stream,
 * which browsers report only as "Failed to fetch".
 */
export function assertUploadSize(file) {
  if (file && file.size > MAX_UPLOAD_BYTES) {
    const mb = (file.size / (1024 * 1024)).toFixed(1);
    throw new Error(`"${file.name}" is ${mb} MB. The maximum upload size is ${MAX_UPLOAD_MB} MB.`);
  }
}

/** Upload binary to Document Service; returns `documentId`. */
export async function uploadFile(file) {
  assertUploadSize(file);
  const fd = new FormData();
  fd.append('file', file);
  try {
    const raw = await apiUpload(endpoints.uploads, fd, { timeoutMs: 300000 });
    const body = unwrapApiBody(raw) ?? raw;
    const documentId = body?.documentId ?? body?.data?.documentId;
    if (!documentId) throw new Error('Upload response missing documentId');
    return documentId;
  } catch (e) {
    const duplicateId =
      e?.status === 409
        ? e.details?.documentId ?? e.details?.error?.details?.documentId
        : undefined;
    if (duplicateId) return duplicateId;
    throw e;
  }
}

/**
 * Link a document to an entity. Idempotent: Document Service answers 409 when the
 * same link already exists (e.g. RFP Service already linked it when the RFP got its
 * leadId), which is the desired end state, so it is not treated as an error.
 */
export async function attachDocument(documentId, entityType, entityId, relationshipType = 'RFP') {
  try {
    await apiFetch(`${endpoints.document(documentId)}/attachments`, {
      method: 'POST',
      body: JSON.stringify({
        entityType,
        entityId,
        relationshipType: String(relationshipType || 'ATTACHMENT').slice(0, 50),
      }),
    });
  } catch (e) {
    if (e?.status === 409) return;
    throw e;
  }
}

export async function listEntityDocuments(entityType, entityId) {
  const body = await apiFetch(
    `/entity-documents?entityType=${encodeURIComponent(entityType)}&entityId=${encodeURIComponent(entityId)}&limit=100`,
  );
  return body?.items || [];
}

/** Upload and attach to an entity (Opportunity PO, etc.). */
export async function uploadAndAttach(file, entityType, entityId, relationshipType) {
  const documentId = await uploadFile(file);
  await attachDocument(documentId, entityType, entityId, relationshipType);
  return documentId;
}

export const documentDownloadUrl = (documentId) =>
  `${resolveApiBase()}/documents/${documentId}/download`;