import { RuleBasedExtractorService } from './rule-based-extractor.service';
import { SYNTHETIC_UNIFIED_PAYMENTS_PAGE_TEXT } from './synthetic-unified-payments.fixture';

describe('RuleBasedExtractorService', () => {
  const extractor = new RuleBasedExtractorService();

  it('extracts tender reference from explicit text', () => {
    const pages = [
      {
        pageNumber: 1,
        text: 'Tender No: GEM/2025/12345 Submission due on 12-Jan-2026',
      },
    ];
    const results = extractor.extract(pages, [
      {
        fieldKey: 'tender_reference_number',
        patterns: ['(?:tender|rfp)\\s*(?:no|number)[:\\s\\-]*([A-Z0-9\\-/]+)'],
      },
    ]);
    expect(results).toHaveLength(1);
    expect(results[0].value).toContain('GEM/2025/12345');
    expect(results[0].pageNumber).toBe(1);
    expect(results[0].metadata?.provider).toBe('rule-based-v1');
  });

  it('stops at the end of the issuer name', () => {
    const name = (text: string) => extractor.extract([{ pageNumber: 1, text }], [{ fieldKey: 'issuer_name', patterns: ['(?:issued by)[:\\s\\-]*(.{3,120})'] }])[0]?.value;
    expect(name('Issued by: Example Cooperative Bank Ltd Last date for bid submission: 15 January 2027')).toBe('Example Cooperative Bank Ltd');
    expect(name('Issued by: State Bank of Example 1. The bidder shall provide a switch')).toBe('State Bank of Example');
    expect(name('Issued by: Somebody Else 2027')).toBe('Somebody Else 2027');
  });

  it('does not extract portal from arrangements substring (synthetic regression)', () => {
    const pages = [{ pageNumber: 1, text: SYNTHETIC_UNIFIED_PAYMENTS_PAGE_TEXT }];
    const results = extractor.extract(pages, [
      { fieldKey: 'portal', patterns: ['(GeM|GEM|eProcurement|CPPP|NIC)', 'portal[:\\s\\-]*(.{3,60})'] },
    ]);
    expect(results.find((r) => r.fieldKey === 'portal')).toBeUndefined();
  });

  it('extracts issuer and reference from synthetic unified payments fixture', () => {
    const pages = [{ pageNumber: 1, text: SYNTHETIC_UNIFIED_PAYMENTS_PAGE_TEXT }];
    const dbPatterns = [
      {
        fieldKey: 'issuer_name',
        patterns: ['(?:issued by|organisation|organization|department|inviting authority)[:\\s\\-]*(.{3,120})'],
      },
      {
        fieldKey: 'tender_reference_number',
        patterns: ['(?:tender|rfp|bid)\\s*(?:no|number|id)[:\\s\\-]*([A-Z0-9\\-/]{4,80})'],
      },
      { fieldKey: 'submission_deadline', patterns: ['(?:last date|submission deadline)[:\\s\\-]*(.{6,80})'] },
      { fieldKey: 'portal', patterns: ['(GeM|GEM|eProcurement|CPPP|NIC)'] },
    ];
    const results = extractor.extract(pages, dbPatterns);
    const issuer = results.find((r) => r.fieldKey === 'issuer_name');
    const tender = results.find((r) => r.fieldKey === 'tender_reference_number');
    const deadline = results.find((r) => r.fieldKey === 'submission_deadline');
    expect(issuer?.value).toBe('Northstar Cooperative Bank');
    expect(issuer?.sourceExcerpt).toContain('Fictional institution');
    expect(tender?.value).toBe('SYN-UPI-001');
    expect(deadline).toBeUndefined();
    expect(results.find((r) => r.fieldKey === 'portal')).toBeUndefined();
  });
});