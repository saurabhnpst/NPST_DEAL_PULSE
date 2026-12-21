import { Injectable, Logger } from '@nestjs/common';
import { createCanvas } from '@napi-rs/canvas';
import { dirname, join } from 'node:path';
import { PdfCorruptError } from '../common/exceptions/pdf-processing.errors';

const PDF_POINTS_PER_INCH = 72;
/** Keeps very large pages from using too much memory. */
const MAX_SIDE_PX = 5_000;

const assetDir = (name: string): string => `${join(dirname(require.resolve('pdfjs-dist/package.json')), name)}/`;

/** Draws a PDF page as an image with pdf.js, so scanned pages can be read without installing Poppler. */
@Injectable()
export class PdfJsPageRenderer {
  private readonly logger = new Logger(PdfJsPageRenderer.name);

  async renderToPng(pdf: Uint8Array, pageNumber: number, dpi: number, timeoutMs: number): Promise<Buffer> {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const loading = pdfjs.getDocument({
      data: new Uint8Array(pdf),
      useSystemFonts: true,
      // decoders for scanned images (JBIG2, JPEG 2000) and the standard fonts
      wasmUrl: assetDir('wasm'),
      standardFontDataUrl: assetDir('standard_fonts'),
      cMapUrl: assetDir('cmaps'),
    });
    const timer = setTimeout(() => void loading.destroy(), timeoutMs);
    try {
      const page = await (await loading.promise).getPage(pageNumber);
      const size = page.getViewport({ scale: 1 });
      const scale = Math.min(dpi / PDF_POINTS_PER_INCH, MAX_SIDE_PX / Math.max(size.width, size.height));
      const viewport = page.getViewport({ scale });
      const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
      await page.render({ canvas: canvas as unknown as HTMLCanvasElement, viewport }).promise;
      return await canvas.encode('png');
    } catch {
      this.logger.warn(`PDF.js could not draw page ${pageNumber}`);
      throw new PdfCorruptError(`Failed to render page ${pageNumber}`);
    } finally {
      clearTimeout(timer);
      await loading.destroy();
    }
  }
}
