import {
  isStandaloneOpenQuestionRow,
  validateAmbiguousSyntheticRows,
} from './e2e-requirement-row-validation';

const r6WithEmbeddedQ = {
  seq: 6,
  clauseRef: 'R6',
  requirementText:
    'The solution should support partner onboarding, but the required network and settlement model are not defined. 4. Open questions Q1. Is the organisation seeking an open network?',
};

describe('e2e requirement row validation (Phase 4D)', () => {
  it('accepts six R1–R6 rows when Q text is only embedded in R6 body', () => {
    const rows = [
      { seq: 1, clauseRef: 'R1', requirementText: 'discovery of products' },
      { seq: 2, clauseRef: 'R2', requirementText: 'digital payments' },
      { seq: 3, clauseRef: 'R3', requirementText: 'bill payment services' },
      { seq: 4, clauseRef: 'R4', requirementText: 'unified mobile' },
      { seq: 5, clauseRef: 'R5', requirementText: 'operational dashboards' },
      r6WithEmbeddedQ,
    ];
    expect(isStandaloneOpenQuestionRow(r6WithEmbeddedQ)).toBe(false);
    expect(validateAmbiguousSyntheticRows(rows)).toEqual({ ok: true, defects: [] });
  });

  it('fails when Q1 is a standalone requirement row', () => {
    const rows = [
      { seq: 1, clauseRef: 'R1', requirementText: 'a' },
      { seq: 2, clauseRef: 'Q1', requirementText: 'Q1. Open network?' },
    ];
    expect(isStandaloneOpenQuestionRow(rows[1])).toBe(true);
    const v = validateAmbiguousSyntheticRows(rows);
    expect(v.ok).toBe(false);
    expect(v.defects.some((d) => d.includes('standalone'))).toBe(true);
  });

  it('fails when an extra seventh obligation row is present', () => {
    const base = [
      { seq: 1, clauseRef: 'R1', requirementText: 'x' },
      { seq: 2, clauseRef: 'R2', requirementText: 'x' },
      { seq: 3, clauseRef: 'R3', requirementText: 'x' },
      { seq: 4, clauseRef: 'R4', requirementText: 'x' },
      { seq: 5, clauseRef: 'R5', requirementText: 'x' },
      { seq: 6, clauseRef: 'R6', requirementText: 'x' },
    ];
    const v = validateAmbiguousSyntheticRows([...base, { seq: 7, clauseRef: 'R7', requirementText: 'extra' }]);
    expect(v.ok).toBe(false);
    expect(v.defects.some((d) => d.includes('got 7'))).toBe(true);
  });
});