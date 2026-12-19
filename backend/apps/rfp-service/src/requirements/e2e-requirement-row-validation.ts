/**
 * E2E orchestration validators for synthetic requirement rows (not used in production extraction).
 */

export type E2eRequirementRow = {
  seq?: number | null;
  clauseRef?: string | null;
  requirementText?: string | null;
};

/** Open-question rows are identified by clause or leading Q-label, not substring mentions inside R6 body. */
export function isStandaloneOpenQuestionRow(row: E2eRequirementRow): boolean {
  const clause = String(row.clauseRef ?? '').trim();
  if (/^Q\d+$/i.test(clause)) return true;
  const text = String(row.requirementText ?? '').trim();
  return /^Q\d+\./i.test(text);
}

export function validateAmbiguousSyntheticRows(rows: E2eRequirementRow[]): {
  ok: boolean;
  defects: string[];
} {
  const defects: string[] = [];
  const standalones = rows.filter(isStandaloneOpenQuestionRow);
  if (standalones.length > 0) {
    defects.push(
      `open questions extracted as ${standalones.length} standalone row(s): ${standalones.map((r) => r.clauseRef || 'text').join(', ')}`,
    );
  }
  if (rows.length !== 6) {
    defects.push(`expected 6 R1–R6 rows, got ${rows.length}`);
  }
  for (const clause of ['R1', 'R2', 'R3', 'R4', 'R5', 'R6']) {
    if (!rows.some((r) => r.clauseRef === clause)) {
      defects.push(`missing clause ${clause}`);
    }
  }
  const dupSeq = rows.map((r) => r.seq).filter((s) => s != null);
  if (dupSeq.length !== new Set(dupSeq).size) {
    defects.push('duplicate requirement sequence numbers');
  }
  return { ok: defects.length === 0, defects };
}