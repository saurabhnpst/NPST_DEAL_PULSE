import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { isSyntheticRfp } from '../llm/synthetic-rfp.allowlist';

const BACKEND = join(__dirname, '../../../..');

interface ReadPage { page: number; method: string; confidence: number | null; text: string }

/** Real pdf.js and tesseract.js. Jest cannot load pdf.js, so the reader runs in its own Node process. */
function readRfp(file: string): ReadPage[] {
  const out = execFileSync(
    process.execPath,
    ['-r', 'ts-node/register/transpile-only', 'scripts/workflow-validation/read-rfp.ts', `scripts/fixtures/${file}`],
    { cwd: BACKEND, encoding: 'utf8', env: { ...process.env, POPPLER_BINARY_PATH: '', TESSERACT_BINARY_PATH: '' } },
  );
  return JSON.parse(out.trim().split('\n').pop() ?? '[]') as ReadPage[];
}

describe('reading an RFP with a scanned page', () => {
  it('uses pdf.js for the text page and tesseract.js for the scan', () => {
    const pages = readRfp('04_synthetic_rfp_with_scanned_page.pdf');
    expect(pages.map((p) => p.method)).toEqual(['embedded', 'ocr']);
    expect(pages[1].confidence).toBeGreaterThan(80);
    expect(pages[1].text).toContain('Ms. Anjali Deshmukh, Chief Information Officer');
    expect(pages[1].text).toContain('cio@kvdcb.example.com');
    expect(isSyntheticRfp(pages.map((p) => ({ pageNumber: p.page, text: p.text })))).toBe(true);
  }, 120_000);
});
