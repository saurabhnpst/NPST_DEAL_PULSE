import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assignmentLeadLabel,
  requirementTraceability,
  salesManagerDecisionSummary,
} from './technicalAssignmentMapper.js';
import { canManageTechnicalAssignments } from '../lib/assignmentRoles.js';

test('traceability tolerates missing fields without throwing', () => {
  const t = requirementTraceability({});
  assert.equal(t.rfpRequirementId, '—');
  assert.equal(t.pageNumber, '—');
  assert.equal(t.evidence, '—');
});

test('shows Sales Manager decision separately from technical assignment label', () => {
  const sm = salesManagerDecisionSummary({
    decisionAction: 'ACCEPTED',
    productTsp: 'UPI',
    catalogueModuleName: 'Issuer Switch',
    decisionAt: '2026-01-15T10:00:00.000Z',
  });
  assert.match(sm.label, /ACCEPTED/);
  assert.match(sm.label, /UPI/);
  assert.match(sm.detail, /Decided/);
  assert.equal(
    assignmentLeadLabel({ status: 'PENDING_APPROVAL', proposedTechLeadName: 'Asha P.' }),
    'Asha P. (proposed)',
  );
});

test('unmapped requirement has no SM decision label', () => {
  const sm = salesManagerDecisionSummary({ decisionAction: null, productTsp: null });
  assert.match(sm.label, /No Sales Manager/);
});

test('permissions use auth presales role for Pre-Sales/Solution team only', () => {
  assert.equal(canManageTechnicalAssignments({ roles: ['presales'] }), true);
  assert.equal(canManageTechnicalAssignments({ roles: ['sales'] }), false);
  assert.equal(canManageTechnicalAssignments({ roles: ['pl_head'] }), false);
});

test('requirement with REJECTED SM decision shows action without inventing a product', () => {
  const sm = salesManagerDecisionSummary({ decisionAction: 'REJECTED', productTsp: null });
  assert.match(sm.label, /REJECTED/);
  assert.doesNotMatch(sm.label, /UPI/);
});