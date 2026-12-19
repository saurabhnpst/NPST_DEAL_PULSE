import test from 'node:test';
import assert from 'node:assert/strict';
import { entryLabel, openRequest } from './reevaluation.ts';

const entry = (kind) => ({ kind, by: '1', at: '', plan: '', comment: 'x' });

test('a request stays open until the P&L Head reopens or declines', () => {
  assert.equal(openRequest([]), null);
  assert.equal(openRequest(null), null);
  assert.equal(openRequest([entry('Requested')]).kind, 'Requested');
  assert.equal(openRequest([entry('Fallback'), entry('Requested')]).kind, 'Requested');
  assert.equal(openRequest([entry('Declined'), entry('Requested')]), null);
  assert.equal(openRequest([entry('Reopened'), entry('Requested')]), null);
});

test('every entry kind has a label', () => {
  assert.equal(entryLabel({ ...entry('Reopened'), stage: 'Proposal' }).text, 'Reopened at Proposal');
  assert.equal(entryLabel(entry('Declined')).tone, 'red');
  assert.equal(entryLabel(entry('Fallback')).text, 'Fallback');
});
