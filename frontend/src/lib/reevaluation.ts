/** Re-evaluating a deal that is On Hold. Same rules as the Opportunity Service, which enforces them. */
export interface FallbackEntry {
  kind: 'Fallback' | 'Reopened' | 'Requested' | 'Declined';
  by: string;
  at: string;
  plan: string;
  suggestion?: string;
  comment: string;
  stage?: string;
}

/** The owner's request still waiting for the P&L Head (entries are newest first). */
export function openRequest(entries: FallbackEntry[] | null | undefined): FallbackEntry | null {
  const latest = (entries ?? []).find((e) => e.kind !== 'Fallback');
  return latest?.kind === 'Requested' ? latest : null;
}

/** Heading and colour of one entry in the Fallback & reopen list. */
export function entryLabel(entry: FallbackEntry): { text: string; tone: string } {
  switch (entry.kind) {
    case 'Reopened':
      return { text: `Reopened at ${entry.stage ?? '—'}`, tone: 'green' };
    case 'Requested':
      return { text: 'Re-evaluation requested', tone: 'blue' };
    case 'Declined':
      return { text: 'Re-evaluation declined', tone: 'red' };
    default:
      return { text: 'Fallback', tone: 'amber' };
  }
}
