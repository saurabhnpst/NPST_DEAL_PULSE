import { Module } from '@nestjs/common';
import { PageTextMerger } from './page-text-merger';
import { PdfJsPageRenderer } from './pdfjs-page-renderer';
import { PdfJsTextExtractor } from './pdfjs-text.extractor';
import { PdfValidationService } from './pdf-validation.service';
import { PopplerRasterizerAdapter } from './poppler-rasterizer.adapter';
import { TesseractOcrAdapter } from './tesseract-ocr.adapter';

@Module({
  providers: [
    PdfJsPageRenderer,
    PdfJsTextExtractor,
    PdfValidationService,
    PopplerRasterizerAdapter,
    TesseractOcrAdapter,
    PageTextMerger,
  ],
  exports: [
    PdfJsTextExtractor,
    PdfValidationService,
    PopplerRasterizerAdapter,
    TesseractOcrAdapter,
    PageTextMerger,
  ],
})
export class PdfAdaptersModule {}