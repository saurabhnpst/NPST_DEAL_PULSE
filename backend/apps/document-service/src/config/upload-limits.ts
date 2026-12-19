/**
 * Fallback when DOCUMENT_MAX_UPLOAD_BYTES is unset or invalid: 100 MB, the
 * largest stream the bundled ClamAV accepts (its INSTREAM limit), so every
 * accepted file can still be virus-scanned.
 */
export const DEFAULT_MAX_UPLOAD_BYTES = 100 * 1024 * 1024;

/**
 * Single source of truth for the upload size limit (new documents and new
 * versions). Multer interceptors read it when their controller module loads,
 * so the service `.env` must already be in `process.env` by then (see load-env.ts).
 */
export function resolveMaxUploadBytes(
  raw: string | undefined = process.env.DOCUMENT_MAX_UPLOAD_BYTES,
): number {
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_MAX_UPLOAD_BYTES;
}
