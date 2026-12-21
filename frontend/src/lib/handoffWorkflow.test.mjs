import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HANDOFF_STATUS,
  availableHandoffActions,
  canRequestHandoff,
  validateHandoffAction,
} from './handoffWorkflow.js';

const presalesTeam = { id: '3', roles: ['presales'] };
const sales = { id: '2', roles: ['sales'] };
const plHead = { id: '2', roles: ['pl_head'] };
const other = { id: '7', roles: ['TECH_LEAD'] };

test('Pre-Sales/Solution (presales) sees accept and return on REQUESTED handoffs', () => {
  const actions = availableHandoffActions({ status: HANDOFF_STATUS.REQUESTED }, { profile: presalesTeam });
  assert.deepEqual(actions.sort(), ['accept', 'return']);
});

test('Sales and tech lead cannot accept or return', () => {
  assert.deepEqual(availableHandoffActions({ status: HANDOFF_STATUS.REQUESTED }, { profile: sales }), []);
  assert.deepEqual(availableHandoffActions({ status: HANDOFF_STATUS.REQUESTED }, { profile: other }), []);
});

test('sales or requester can resubmit RETURNED handoffs only', () => {
  const h = { status: HANDOFF_STATUS.RETURNED, requestedByUserId: '99' };
  assert.ok(availableHandoffActions(h, { profile: sales }).includes('resubmit'));
  assert.ok(availableHandoffActions(h, { profile: { id: '99', roles: [] } }).includes('resubmit'));
  assert.equal(availableHandoffActions(h, { profile: other }).length, 0);
  assert.equal(availableHandoffActions(h, { profile: plHead }).length, 0);
  assert.equal(availableHandoffActions(h, { profile: presalesTeam }).length, 0);
});

test('invalid transitions offer no actions', () => {
  assert.deepEqual(availableHandoffActions({ status: HANDOFF_STATUS.ACCEPTED }, { profile: presalesTeam }), []);
  assert.deepEqual(availableHandoffActions({ status: HANDOFF_STATUS.COMPLETED }, { profile: sales }), []);
});

test('validation matches API contracts', () => {
  assert.equal(validateHandoffAction('return', { note: '' }).ok, false);
  assert.equal(validateHandoffAction('return', { note: 'Need scope doc' }).ok, true);
  assert.equal(validateHandoffAction('accept', {}).ok, true);
});

test('ACCEPTED handoffs cannot be returned or resubmitted from UI rules', () => {
  const h = { status: HANDOFF_STATUS.ACCEPTED };
  assert.deepEqual(availableHandoffActions(h, { profile: presalesTeam }), []);
  assert.deepEqual(availableHandoffActions(h, { profile: sales }), []);
});

test('Sales can request a handoff only while none is open', () => {
  const sales = { profile: { id: '1', roles: ['sales'] } };
  assert.equal(canRequestHandoff([], sales), true);
  assert.equal(canRequestHandoff([{ status: 'ACCEPTED' }], sales), true);
  assert.equal(canRequestHandoff([{ status: 'REQUESTED' }], sales), false);
  assert.equal(canRequestHandoff([{ status: 'RETURNED' }], sales), false);
  assert.equal(canRequestHandoff([], { profile: { id: '3', roles: ['presales'] } }), false);
});

test('requesting a handoff needs a title and the Pre-Sales person', () => {
  assert.equal(validateHandoffAction('request', { title: ' ', assigneeUserId: '3' }).ok, false);
  assert.equal(validateHandoffAction('request', { title: 'Need sizing' }).ok, false);
  assert.equal(validateHandoffAction('request', { title: 'Need sizing', assigneeUserId: '3' }).ok, true);
});
