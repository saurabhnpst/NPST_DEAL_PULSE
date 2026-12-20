/** Review of RFP values filled by AI. The RFP Service enforces the same rule when a synopsis is submitted. */
export interface ExtractedField {
  id: string;
  fieldKey: string;
  displayName: string;
  dataType?: string;
  extractedValue?: string | null;
  correctedValue?: string | null;
  reviewStatus?: string;
  portalTarget?: string | null;
  pageNumber?: number | null;
  sourceExcerpt?: string | null;
  metadata?: { provider?: string; aiStatus?: string } | null;
}

const OPEN = new Set(['draft', 'unresolved']);

export function isAiFilled(field: ExtractedField): boolean {
  return Boolean(field.extractedValue) && Boolean(field.metadata?.provider?.includes('llm'));
}

/** AI filled the value and nobody has accepted, corrected or cleared it yet. */
export function needsReview(field: ExtractedField): boolean {
  return isAiFilled(field) && OPEN.has(field.reviewStatus ?? 'draft');
}

const RULES_USED = 'The fields below were filled by text rules instead; check them and fill the rest by hand.';

/** Why AI did not help, by the code the RFP Service saves with the run. */
const PROBLEM: Record<string, string> = {
  OFF: 'AI is switched off on the server.',
  LLM_NOT_CONFIGURED: 'AI is switched off on the server.',
  LLM_RFP_NOT_ALLOWED: 'This RFP was not sent to the AI service: only the synthetic test RFPs may be sent to it.',
  LLM_RATE_LIMITED: 'The free AI service has reached its request limit. Try again later.',
  LLM_CALL_LIMIT: 'This RFP has used all its AI calls for today.',
  LLM_REQUEST_TOO_LARGE: 'This RFP is too long for the AI service.',
  LLM_INVALID_RESPONSE: 'The AI service gave an unusable answer.',
};

export function aiProblem(code: string | null | undefined): string | null {
  if (!code || code === 'USED') return null;
  return PROBLEM[code] ?? 'The AI service is unavailable right now.';
}

/** Message for the auto-fill box, or null when AI was used. */
export function autoFillNote(fields: ExtractedField[] | null | undefined): string | null {
  const problem = aiProblem(fields?.find((f) => f.metadata?.aiStatus)?.metadata?.aiStatus);
  return problem ? `${problem} ${RULES_USED}` : null;
}

/** Message for the requirement list when AI could not read some or all pages. */
export function requirementNote(code: string | null | undefined): string | null {
  const problem = aiProblem(code);
  return problem ? `${problem} Text rules were used for the pages AI did not read.` : null;
}
