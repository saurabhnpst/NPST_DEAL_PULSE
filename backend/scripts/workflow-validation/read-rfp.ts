// Reads a PDF the way the RFP Service does (pdf.js, then tesseract.js for scanned pages) and prints one JSON line.
// Nothing is sent anywhere. Shows each page's fingerprint, needed to allow a new synthetic RFP.
// Usage (from backend/): node -r ts-node/register/transpile-only scripts/workflow-validation/read-rfp.ts <file.pdf>
import { ConfigService } from '@nestjs/config';
import { promises as fs } from 'node:fs';
import pdfProcessingConfig from '../../apps/rfp-service/src/config/pdf-processing.config';
import { pageFingerprint } from '../../apps/rfp-service/src/llm/synthetic-rfp.allowlist';
import { PageTextMerger } from '../../apps/rfp-service/src/pdf-adapters/page-text-merger';
import { PdfJsPageRenderer } from '../../apps/rfp-service/src/pdf-adapters/pdfjs-page-renderer';
import { PdfJsTextExtractor } from '../../apps/rfp-service/src/pdf-adapters/pdfjs-text.extractor';
import { PopplerRasterizerAdapter } from '../../apps/rfp-service/src/pdf-adapters/poppler-rasterizer.adapter';
import { TesseractOcrAdapter } from '../../apps/rfp-service/src/pdf-adapters/tesseract-ocr.adapter';

async function read(file: string) {
  const config = new ConfigService({ pdfProcessing: pdfProcessingConfig() });
  const [text, merger, ocr] = [new PdfJsTextExtractor(), new PageTextMerger(config), new TesseractOcrAdapter(config)];
  const raster = new PopplerRasterizerAdapter(config, new PdfJsPageRenderer());
  const pdf = await fs.readFile(file);
  const pages = [];
  for (let no = 1, count = await text.getPageCount(pdf); no <= count; no++) {
    const embedded = await text.extractPageText(pdf, no);
    let page = merger.buildEmbeddedResult(no, embedded);
    if (!page.hasUsableText) {
      const seen = await raster.withPdfTempFile(pdf, async (path, dir) => ocr.recognizeImage(await raster.renderPageToPng(path, no, dir)));
      page = merger.buildOcrResult(no, seen.text, seen.confidence, embedded);
    }
    pages.push({ page: no, method: page.extractionMethod, confidence: page.ocrConfidence, fingerprint: pageFingerprint(page.textContent), text: page.textContent });
  }
  return pages;
}

read(process.argv[2]).then((pages) => { console.log(JSON.stringify(pages)); process.exit(0); }, (error) => { console.error(error); process.exit(1); });
