import { HoldFallbackJson } from '../entities/opportunity.entity';

/**
 * Re-evaluating a deal that is On Hold (decided 2026-12-19): the owning Sales user asks with a reason,
 * then the P&L Head either reopens the deal or declines with a comment (it stays On Hold).
 * The request is kept with the fallback plans in `holdFallbacks` (newest first).
 */
const OUTCOMES: HoldFallbackJson['kind'][] = ['Requested', 'Declined', 'Reopened'];

/** The request still waiting for the P&L Head, if any. */
export function openReevaluationRequest(entries: HoldFallbackJson[] | null | undefined): HoldFallbackJson | undefined {
  const latest = (entries ?? []).find((e) => OUTCOMES.includes(e.kind));
  return latest?.kind === 'Requested' ? latest : undefined;
}
