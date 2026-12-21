import { BadRequestException } from '@nestjs/common';

import { assertReadablePdf, INVALID_PDF_MESSAGE, PdfOpener } from './pdf-integrity';

const PDF = Buffer.from('%PDF-1.7\n...');

function opener(open: () => Promise<{ numPages: number; getPage(n: number): Promise<unknown> }>) {
  const destroy = jest.fn().mockResolvedValue(undefined);
  const fake: PdfOpener = { getDocument: () => ({ promise: open(), destroy }) };
  return { load: async () => fake, destroy };
}

describe('assertReadablePdf', () => {
  it('rejects a file without a %PDF- header without opening it', async () => {
    const load = jest.fn();
    await expect(assertReadablePdf(Buffer.from('not a pdf'), load)).rejects.toThrow(INVALID_PDF_MESSAGE);
    expect(load).not.toHaveBeenCalled();
  });

  it('accepts a PDF whose first page opens', async () => {
    const { load, destroy } = opener(async () => ({ numPages: 3, getPage: async () => ({}) }));
    await expect(assertReadablePdf(PDF, load)).resolves.toBeUndefined();
    expect(destroy).toHaveBeenCalled();
  });

  it('rejects a PDF with zero pages (broken page tree)', async () => {
    const { load } = opener(async () => ({ numPages: 0, getPage: async () => ({}) }));
    await expect(assertReadablePdf(PDF, load)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects a PDF that pdf.js cannot parse (truncated / corrupt)', async () => {
    const { load, destroy } = opener(async () => {
      throw Object.assign(new Error('Invalid PDF structure.'), { name: 'InvalidPDFException' });
    });
    await expect(assertReadablePdf(PDF, load)).rejects.toThrow(INVALID_PDF_MESSAGE);
    expect(destroy).toHaveBeenCalled();
  });

  it('rejects a PDF whose first page fails to load', async () => {
    const { load } = opener(async () => ({
      numPages: 1,
      getPage: async () => {
        throw new Error('Invalid page request.');
      },
    }));
    await expect(assertReadablePdf(PDF, load)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('accepts a password-protected PDF (locked, not broken)', async () => {
    const { load } = opener(async () => {
      throw Object.assign(new Error('No password given'), { name: 'PasswordException' });
    });
    await expect(assertReadablePdf(PDF, load)).resolves.toBeUndefined();
  });
});
