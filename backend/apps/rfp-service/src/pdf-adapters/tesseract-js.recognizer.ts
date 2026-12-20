import { dirname, join } from 'node:path';
import { createWorker, OEM, Worker } from 'tesseract.js';
import { PdfToolTimeoutError, PdfToolUnavailableError } from '../common/exceptions/pdf-processing.errors';

export interface OcrPageResult {
  text: string;
  confidence: number | null;
}

/** Folder of the language data installed with npm; nothing is downloaded while running. */
function languageDir(lang: string): string {
  try {
    return join(dirname(require.resolve(`@tesseract.js-data/${lang}/package.json`)), '4.0.0_best_int');
  } catch {
    throw new PdfToolUnavailableError(`Tesseract language data "${lang}"`);
  }
}

/** Reads one page image with tesseract.js. The worker is closed after each page, so no memory stays in use. */
export async function recognizeWithTesseractJs(imagePath: string, lang: string, timeoutMs: number): Promise<OcrPageResult> {
  const starting = createWorker(lang, OEM.LSTM_ONLY, {
    langPath: languageDir(lang),
    gzip: true,
    cacheMethod: 'none',
    errorHandler: () => undefined, // the failed call rejects; without this tesseract.js also throws outside it
  });
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new PdfToolTimeoutError('Tesseract')), timeoutMs);
  });
  const recognise = async (): Promise<OcrPageResult> => {
    const { data } = await (await starting).recognize(imagePath);
    return { text: data.text.trim(), confidence: Number.isFinite(data.confidence) ? data.confidence : null };
  };
  try {
    return await Promise.race([recognise(), timeout]);
  } finally {
    clearTimeout(timer);
    void starting.then((worker: Worker) => worker.terminate()).catch(() => undefined);
  }
}
