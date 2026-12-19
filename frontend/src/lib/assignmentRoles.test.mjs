import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canActOnHandoffsAsManager,
  canManageTechnicalAssignments,
  hasAuthRole,
  isPresalesSolutionAssignee,
  isPresalesSolutionTeam,
} from './assignmentRoles.js';
import { availableHandoffActions, HANDOFF_STATUS } from './handoffWorkflow.js';

const presalesUser = { id: '3', roles: ['presales'] };
const salesUser = { id: '1', roles: ['sales'] };
const plHead = { id: '2', roles: ['pl_head'] };

test('Auth presales role is the Pre-Sales/Solution team for assignment and handoff manager UI', () => {
  assert.equal(isPresalesSolutionTeam(presalesUser), true);
  assert.equal(canManageTechnicalAssignments(presalesUser), true);
  assert.equal(canActOnHandoffsAsManager(presalesUser), true);
});

test('Sales and P&L Head do not get Pre-Sales/Solution assignment or handoff manager actions', () => {
  assert.equal(isPresalesSolutionTeam(salesUser), false);
  assert.equal(isPresalesSolutionTeam(plHead), false);
  assert.equal(canManageTechnicalAssignments(salesUser), false);
  assert.equal(canActOnHandoffsAsManager(plHead), false);
  const requested = { status: HANDOFF_STATUS.REQUESTED };
  assert.deepEqual(availableHandoffActions(requested, { profile: salesUser }), []);
  assert.deepEqual(availableHandoffActions(requested, { profile: plHead }), []);
});

test('same presales user sees handoff accept and return on REQUESTED', () => {
  const actions = availableHandoffActions({ status: HANDOFF_STATUS.REQUESTED }, { profile: presalesUser });
  assert.deepEqual(actions.sort(), ['accept', 'return']);
});

test('sales may resubmit RETURNED handoffs only (existing rule)', () => {
  const returned = { status: HANDOFF_STATUS.RETURNED, requestedByUserId: '99' };
  assert.ok(availableHandoffActions(returned, { profile: salesUser }).includes('resubmit'));
  assert.equal(availableHandoffActions(returned, { profile: presalesUser }).length, 0);
});

test('assignee picker uses presales auth role from user directory', () => {
  assert.equal(isPresalesSolutionAssignee({ roles: ['presales'] }), true);
  assert.equal(isPresalesSolutionAssignee({ roles: ['sales'] }), false);
  assert.equal(hasAuthRole(presalesUser, 'presales'), true);
});