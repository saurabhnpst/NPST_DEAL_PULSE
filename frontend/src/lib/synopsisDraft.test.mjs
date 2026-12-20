import test from 'node:test';
import assert from 'node:assert/strict';
import { draftFromRfp, leadProducts, rfpWithoutSynopsis } from './synopsisDraft.ts';

const field = (portalTarget, extractedValue, dataType = 'string') => ({
  id: portalTarget, fieldKey: portalTarget, displayName: portalTarget, portalTarget, extractedValue, dataType,
  pageNumber: 1, reviewStatus: 'draft', metadata: { provider: 'openrouter-llm-v1', aiStatus: 'USED' },
});
const DRAFT = { leadId: 'lead-1', name: 'UPI tender', account: 'Demo Bank', products: 'UPI, BBPS', scope: '', submission: '', dealSize: '' };

test('the synopsis continues the newest RFP of the lead that has no synopsis yet', () => {
  const rfps = [
    { id: 'old', createdAt: '2026-12-01T00:00:00Z' }, { id: 'new', createdAt: '2026-12-20T00:00:00Z' },
    { id: 'written', synopsisStatus: 'Submitted', createdAt: '2026-12-21T00:00:00Z' }, { id: 'deal', opportunityId: 'OPP-1', createdAt: '2026-12-22T00:00:00Z' },
  ];
  assert.equal(rfpWithoutSynopsis(rfps).id, 'new');
  assert.equal(rfpWithoutSynopsis([rfps[2], rfps[3]]), null);
  assert.equal(rfpWithoutSynopsis([]), null);
});

test('all products of the lead go to the synopsis', () => {
  assert.equal(leadProducts({ productTsp: 'UPI', productTsp2: 'BBPS', productTsp3: '—', productTsp4: '' }), 'UPI, BBPS');
  assert.equal(leadProducts({ productTsp: 'UPI', productTsp2: 'UPI' }), 'UPI');
  assert.equal(leadProducts({}), '');
});

test('values found in the RFP fill the synopsis; what Sales confirmed on the lead stays', () => {
  const draft = draftFromRfp(DRAFT, { id: 'rfp-1', title: 'test-rfp-1' }, [
    field('rfp.issuerName', 'Another spelling'), field('rfp.scopeNotes', 'A UPI switch'), field('rfp.submissionDeadline', '2027-02-05', 'date'),
  ]);
  assert.equal(draft.id, 'rfp-1');
  assert.deepEqual([draft.account, draft.products, draft.scope, draft.submission], ['Demo Bank', 'UPI, BBPS', 'A UPI switch', '2027-02-05']);
  assert.equal(draft.aiTags.scope.source, 'ai');
});

test('an RFP without extracted fields is still the same record', () => {
  assert.deepEqual(draftFromRfp(DRAFT, { id: 'rfp-1' }, []), { ...DRAFT, id: 'rfp-1' });
});
