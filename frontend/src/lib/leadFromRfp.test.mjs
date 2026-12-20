import test from 'node:test';
import assert from 'node:assert/strict';
import { keepTyped, splitName } from './leadFromRfp.ts';
import { clearedFormValues, mapExtractedFieldsToUi, pendingAiFields, reviewDecision } from '../mappers/rfpExtractionMapper.js';
import { validateLead } from '../data/validators.js';

const ai = (portalTarget, extractedValue, extra = {}) => ({
  id: portalTarget, fieldKey: portalTarget, displayName: portalTarget, portalTarget, extractedValue, dataType: 'string',
  pageNumber: 2, sourceExcerpt: 'source', reviewStatus: 'draft', metadata: { provider: 'openrouter-llm-v1', aiStatus: 'USED' }, ...extra,
});
const RFP = [
  ai('rfp.issuerName', 'Demo Cooperative Bank'), ai('rfp.portal', 'GeM'), ai('lead.contactName', 'Ms. Anjali Deshmukh'),
  ai('lead.designation', 'Chief Information Officer'), ai('lead.email', 'cio@bank.example.com'), ai('lead.phone', '+91 233 555 0142'),
  ai('lead.website', 'www.bank.example.com.'), ai('lead.city', 'Sangli'),
  ai('lead.state', 'maharashtra'), ai('lead.zip', '416416'), ai('lead.street', '14 Example Road, Sangli, Maharashtra 416416'), ai('lead.timeline', '30 September 2027'),
  ai('lead.spocName', 'Mr. Rohan Patil'), ai('lead.spocEmail', 'rohan@bank.example.com'),
];

test('an RFP fills every required field of a new lead except the product, which comes from the mapping', () => {
  const { values, tags } = mapExtractedFieldsToUi(RFP, 'lead');
  assert.deepEqual(values, {
    company: 'Demo Cooperative Bank', leadSource: 'Tender Portal', salutation: 'Ms.', firstName: 'Anjali', lastName: 'Deshmukh',
    designation: 'Chief Information Officer', email: 'cio@bank.example.com', phone: '+91 233 555 0142', website: 'www.bank.example.com',
    city: 'Sangli', state: 'Maharashtra', zip: '416416', street: '14 Example Road, Sangli',
    timelineKnown: 'Yes', timeline: '30 September 2027', spocFirstName: 'Rohan', spocLastName: 'Patil', spocEmail: 'rohan@bank.example.com',
  });
  assert.deepEqual(validateLead({ ...values, productTsp: 'UPI', recordType: 'TSP', rating: 'Warm' }), {});
  assert.deepEqual([tags.lastName.page, tags.lastName.source, tags.productTsp, tags.mobile], [2, 'ai', 'missing', undefined]);
  assert.equal(pendingAiFields(RFP, 'lead').length, RFP.length);
});

test('names are split into the form fields', () => {
  assert.deepEqual(splitName('Dr R. K. Rao'), { salutation: 'Dr.', firstName: 'R.', middleName: 'K.', lastName: 'Rao' });
  assert.deepEqual(splitName('Asha'), { firstName: 'Asha' });
  assert.deepEqual(splitName('Ms. Anjali Deshmukh, Chief Information Officer'), { salutation: 'Ms.', firstName: 'Anjali', lastName: 'Deshmukh' });
  assert.deepEqual(splitName('Ms.'), {});
});

test('a value that is not in a form list stays empty', () => {
  assert.deepEqual(mapExtractedFieldsToUi([ai('lead.state', 'Rajasthan')], 'lead').values, {});
});

test('accept, correct and clear work on values spread over several fields', () => {
  const name = ai('lead.contactName', 'Ms. Anjali Deshmukh');
  const form = { salutation: 'Ms.', firstName: 'Anjali', lastName: 'Deshmukh' };
  assert.deepEqual(reviewDecision(name, 'lead', form), { action: 'accepted' });
  assert.deepEqual(reviewDecision(name, 'lead', { ...form, lastName: 'Desai' }), { action: 'corrected', value: 'Ms. Anjali Desai' });
  assert.deepEqual(clearedFormValues(name, 'lead', form), { salutation: '', firstName: '', lastName: '' });
  assert.deepEqual(reviewDecision(ai('rfp.portal', 'GeM'), 'lead', { leadSource: 'Tender Portal' }), { action: 'accepted' });
});

test('what Sales typed is never replaced by the RFP', () => {
  const defaults = { company: '', leadSource: 'Sales Outbound', email: '' };
  const filled = { company: 'From RFP', leadSource: 'Tender Portal', email: 'rfp@example.com' };
  const form = { company: 'Typed', leadSource: 'Sales Outbound', email: 'old@example.com' };
  assert.deepEqual(keepTyped(filled, form, defaults, null), { leadSource: 'Tender Portal' });
  assert.deepEqual(keepTyped(filled, form, defaults, { email: { source: 'ai' }, company: 'missing' }), { leadSource: 'Tender Portal', email: 'rfp@example.com' });
});
