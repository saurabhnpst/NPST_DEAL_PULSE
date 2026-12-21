import test from 'node:test';
import assert from 'node:assert/strict';
import { mapExtractedFieldsToUi, uiValueForExtractedField } from './rfpExtractionMapper.js';

const submissionField = (extractedValue, extra = {}) => ({
  portalTarget: 'rfp.submissionDeadline',
  extractedValue,
  dataType: 'date',
  ...extra,
});

const preBidField = (extractedValue) => ({
  portalTarget: 'rfp.preBidMeetingAt',
  extractedValue,
  dataType: 'date',
});

test('DD-Mon-YYYY submission stays on the same calendar day', () => {
  const { values } = mapExtractedFieldsToUi([submissionField('15-Dec-2026')], 'synopsis');
  assert.equal(values.submission, '2026-12-15');
  assert.equal(values.due, '2026-12-15');
});

test('ISO date-only submission is unchanged', () => {
  const { values } = mapExtractedFieldsToUi([submissionField('2026-12-15')], 'synopsis');
  assert.equal(values.submission, '2026-12-15');
});

test('ISO datetime submission uses date portion without UTC shift', () => {
  const { values } = mapExtractedFieldsToUi(
    [submissionField('2026-12-15T00:00:00.000Z')],
    'synopsis',
  );
  assert.equal(values.submission, '2026-12-15');
});

test('preBid date mapping matches submission rules', () => {
  const { values } = mapExtractedFieldsToUi([preBidField('01-Dec-2026')], 'synopsis');
  assert.equal(values.preBid, '2026-12-01');
});

test('confirm flow normalizes edited date inputs consistently', () => {
  const field = submissionField('15-Dec-2026');
  const v = uiValueForExtractedField(field, 'synopsis', { submission: '2026-12-15' });
  assert.equal(v, '2026-12-15');
});

test('tags carry rules vs LLM provenance from metadata.provider', () => {
  const { tags } = mapExtractedFieldsToUi(
    [
      {
        portalTarget: 'rfp.issuerName',
        extractedValue: 'Northstar Cooperative Bank',
        dataType: 'string',
        pageNumber: 1,
        sourceExcerpt: 'Fictional institution: Northstar',
        metadata: { provider: 'rule-based-v1' },
      },
      {
        portalTarget: 'rfp.referenceNumber',
        extractedValue: 'SYN-UPI-001',
        dataType: 'string',
        pageNumber: 1,
        metadata: { provider: 'openrouter-llm-v1', model: 'test/model' },
      },
    ],
    'synopsis',
  );
  assert.equal(tags.account.source, 'rules');
  assert.equal(tags.account.page, 1);
  assert.equal(tags.rfpRef.source, 'ai');
});