import test from 'node:test';
import assert from 'node:assert/strict';
import { autoFillNote, needsReview, requirementNote } from './aiReview.ts';
import { clearedFormValues, formValueFor, pendingAiFields, reviewDecision, mapExtractedFieldsToUi } from '../mappers/rfpExtractionMapper.js';

const ai = (extra = {}) => ({
  id: 'f1', fieldKey: 'issuer_name', displayName: 'Issuer', portalTarget: 'rfp.issuerName', extractedValue: 'Northstar Bank',
  reviewStatus: 'draft', metadata: { provider: 'openrouter-llm-v1', aiStatus: 'USED' }, ...extra,
});
const deadline = ai({ id: 'f2', fieldKey: 'submission_deadline', displayName: 'Deadline', dataType: 'date', portalTarget: 'rfp.submissionDeadline', extractedValue: '2027-01-15T00:00:00.000Z' });

test('only AI values without a decision need a review', () => {
  assert.equal(needsReview(ai()), true);
  assert.equal(needsReview(ai({ reviewStatus: 'unresolved' })), true);
  for (const reviewStatus of ['accepted', 'corrected', 'rejected', 'confirmed']) assert.equal(needsReview(ai({ reviewStatus })), false);
  assert.equal(needsReview(ai({ metadata: { provider: 'rule-based-v1' } })), false);
  assert.equal(needsReview(ai({ extractedValue: null })), false);
});

test('a lead waits only for the fields it shows; a synopsis waits for all', () => {
  const names = (part) => pendingAiFields([ai(), deadline], part).map((f) => f.displayName);
  assert.deepEqual(names('lead'), ['Issuer']);
  assert.deepEqual(names('synopsis'), ['Issuer', 'Deadline']);
  assert.deepEqual(pendingAiFields(null, 'lead'), []);
});

test('accepting an unchanged value accepts it; an edited one is saved as a correction', () => {
  assert.deepEqual(reviewDecision(ai(), 'lead', { company: 'Northstar Bank' }), { action: 'accepted' });
  assert.deepEqual(reviewDecision(ai(), 'lead', { company: 'Northstar Co-op' }), { action: 'corrected', value: 'Northstar Co-op' });
  assert.deepEqual(reviewDecision(deadline, 'synopsis', { submission: '2027-01-15' }), { action: 'accepted' });
  assert.deepEqual(reviewDecision(deadline, 'synopsis', { submission: '2027-01-20' }), { action: 'corrected', value: '2027-01-20' });
});

test('a field the form does not show uses the extracted value', () => {
  assert.equal(formValueFor(deadline, 'lead', {}), '2027-01-15');
  assert.deepEqual(reviewDecision(ai({ portalTarget: 'rfp.portal', extractedValue: 'GeM' }), 'synopsis', {}), { action: 'accepted' });
});

test('clearing empties the AI value and what was derived from it, but keeps what Sales typed', () => {
  assert.deepEqual(clearedFormValues(deadline, 'synopsis', { submission: '2027-01-15', due: '2027-01-15' }), { submission: '', due: '' });
  assert.deepEqual(clearedFormValues(ai(), 'lead', { company: 'Typed by Sales' }), {});
  const emd = ai({ portalTarget: 'rfp.emdDetails', extractedValue: '500000' });
  assert.deepEqual(clearedFormValues(emd, 'synopsis', { emdAmount: '500000', emd: 'Yes' }), { emdAmount: '', emd: '' });
});

test('a cleared value is not filled in again', () => {
  assert.equal(mapExtractedFieldsToUi([ai({ reviewStatus: 'rejected' })], 'lead').values.company, undefined);
});

test('the portal says why AI did not help, and nothing when it did', () => {
  const run = (aiStatus) => autoFillNote([ai({ metadata: { provider: 'rule-based-v1', aiStatus } })]);
  assert.equal(run('USED'), null);
  assert.equal(run(undefined), null);
  assert.match(run('OFF'), /switched off/);
  assert.match(run('LLM_RFP_NOT_ALLOWED'), /synthetic/);
  assert.match(run('LLM_RATE_LIMITED'), /limit/);
  assert.match(run('SOMETHING_NEW'), /unavailable/);
  assert.equal(requirementNote(null), null);
  assert.match(requirementNote('LLM_CALL_LIMIT'), /Text rules were used/);
});
