import { BadRequestException } from '@nestjs/common';

/** PDF 1.x/2.0: the `%PDF-` header must appear within the first 1024 bytes. */
const PDF_HEADER = Buffer.from('%PDF-');
const HEADER_SEARCH_BYTES = 1024;

export const INVALID_PDF_MESSAGE =
  'File is not a valid or readable PDF. It may be corrupted, truncated or not a PDF at all.';

/** The slice of pdf.js this check needs; lets tests pass a fake opener. */
export interface PdfOpener {
  getDocument(source: { data: Uint8Array; useSystemFonts: boolean }): {
    promise: Promise<{ numPages: number; getPage(pageNumber: number): Promise<unknown> }>;
    destroy(): Promise<void>;
  };
}

let pdfjsPromise: Promise<PdfOpener> | undefined;

function loadPdfJs(): Promise<PdfOpener> {
  pdfjsPromise ??= import('pdfjs-dist/legacy/build/pdf.mjs');
  return pdfjsPromise;
}

function isPasswordError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const text = `${error.name} ${error.message}`.toLowerCase();
  return text.includes('password');
}

/**
 * Rejects uploads that claim to be PDFs but cannot be opened: no `%PDF-` header,
 * no pages, or a first page that does not parse. Password-protected PDFs are
 * valid documents and are accepted (they are only locked).
 */
export async function assertReadablePdf(
  buffer: Buffer,
  loadOpener: () => Promise<PdfOpener> = loadPdfJs,
): Promise<void> {
  if (buffer.subarray(0, HEADER_SEARCH_BYTES).indexOf(PDF_HEADER) === -1) {
    throw new BadRequestException(INVALID_PDF_MESSAGE);
  }
  const pdfjs = await loadOpener();
  const task = pdfjs.getDocument({ data: new Uint8Array(buffer), useSystemFonts: true });
  try {
    const document = await task.promise;
    if (document.numPages < 1) {
      throw new BadRequestException(INVALID_PDF_MESSAGE);
    }
    await document.getPage(1);
  } catch (error) {
    if (error instanceof BadRequestException) throw error;
    if (isPasswordError(error)) return;
    throw new BadRequestException(INVALID_PDF_MESSAGE);
  } finally {
    await task.destroy().catch(() => undefined);
  }
}
