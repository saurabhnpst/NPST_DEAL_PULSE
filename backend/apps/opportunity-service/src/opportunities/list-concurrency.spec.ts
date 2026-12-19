import { ConflictException } from '@nestjs/common';
import { Opportunity } from '../entities/opportunity.entity';
import { assertListsUnchanged, canonicalJson } from './list-concurrency';

const task = { id: 't1', t: 'Call bank', due: '18-12-2026', o: 'Priya S.', done: false };
const opp = (p: Partial<Opportunity>) => ({ stageTasks: null, dealTeam: null, reviews: null, ...p }) as Opportunity;

describe('assertListsUnchanged', () => {
  it('passes when the caller saw the stored lists (key order and null vs [] do not matter)', () => {
    const stored = opp({ stageTasks: [{ ...task }], dealTeam: null });
    const reordered = { done: false, o: 'Priya S.', due: '18-12-2026', t: 'Call bank', id: 't1' };
    expect(() => assertListsUnchanged(stored, { stageTasks: [reordered], dealTeam: [] })).not.toThrow();
  });

  it('refuses an older copy of the tasks and names the list', () => {
    const stored = opp({ stageTasks: [task, { ...task, id: 't2', t: 'Added by someone else' }] });
    expect(() => assertListsUnchanged(stored, { stageTasks: [task] })).toThrow(ConflictException);
    expect(() => assertListsUnchanged(stored, { stageTasks: [task] })).toThrow(/tasks changed/);
  });

  it('refuses when the deal team or reviews changed', () => {
    const stored = opp({ dealTeam: [{ n: 'Vikram N.', r: 'Tech Lead (UPI)' }], reviews: [] });
    expect(() => assertListsUnchanged(stored, { dealTeam: [] })).toThrow(/deal team/);
    expect(() => assertListsUnchanged(stored, { reviews: [{ id: 'r' }] })).toThrow(/proposal reviews/);
  });

  it('skips the check when the caller sends no expected lists (other services, older clients)', () => {
    expect(() => assertListsUnchanged(opp({ stageTasks: [task] }), undefined)).not.toThrow();
    expect(() => assertListsUnchanged(opp({ stageTasks: [task] }), { dealTeam: [] })).not.toThrow();
  });

  it('canonical form ignores key order but keeps list order', () => {
    expect(canonicalJson({ b: 1, a: [{ d: 1, c: 2 }] })).toBe(canonicalJson({ a: [{ c: 2, d: 1 }], b: 1 }));
    expect(canonicalJson([1, 2])).not.toBe(canonicalJson([2, 1]));
  });
});
