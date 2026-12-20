import { createHash } from 'node:crypto';
import { PageTextInput } from '../field-mapping/extraction-provider.interface';

/**
 * Fingerprints of the pages of our own made-up test RFPs. Content decides, not the
 * file name. To add a synthetic RFP, add the fingerprint of each of its pages
 * (scripts/workflow-validation/read-rfp.ts prints them).
 */
const SYNTHETIC_PAGES: ReadonlySet<string> = new Set([
  'b6871c07a4c0bf6e8927a741632970a05dddbe3a125c6fac260846a48cd029bc', // 01_synthetic_rfp_unified_payments.pdf
  '060397c140cabbbb04c04d1f759b8c5380bebe97f7feb8020f1053568c1889b2', // 02_synthetic_rfp_bill_payments_and_remittance.pdf
  'e990ca091ae4b5052b991743a454324b55453abb1df5e970a2bb015bf7bf2de6', // 03_synthetic_rfp_ambiguous_multi-domain.pdf
  'd9c851ac64461e543f8fcc8787cf9795aa248727ee7746b17d331156a01f075e', // sample-rfp.pdf
  'ebb1bb3f294c5474f9d5d7349f39d66a6a5a6eb6c1c7f4ba09f908d0b3add1fa', // 04_synthetic_rfp_with_scanned_page.pdf, page 1
  '34cae48d5e8c0e42af57bf89173551487c7fd85f3891a49b9f43e90398a9c27b', // the same file, page 2 as read by tesseract.js
]);

/** Letters and digits only, so line breaks and spacing do not matter but any other change does. */
export function pageFingerprint(text: string): string {
  return createHash('sha256').update(text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')).digest('hex');
}

/** True only when there is text and every page is a known synthetic page. */
export function isSyntheticRfp(pages: PageTextInput[]): boolean {
  return pages.length > 0 && pages.every((p) => SYNTHETIC_PAGES.has(pageFingerprint(p.text)));
}
