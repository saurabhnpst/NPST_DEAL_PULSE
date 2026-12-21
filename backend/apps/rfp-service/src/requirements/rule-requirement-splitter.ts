import {
  EXTRACTION_METHOD,
  REQUIREMENT_TEXT_STATUS,
} from '../common/constants/rfp-requirement.constants';
import { PageTextInput } from '../field-mapping/extraction-provider.interface';
import { normalizeForMatch } from '../llm/evidence';
import { RequirementDraft } from './requirement-draft';

const MIN_LENGTH = 25;
const MAX_LENGTH = 800;
/** Words that mark an obligation on the bidder / solution. */
const OBLIGATION = /\b(shall|must|should|required|requires|mandatory|is expected to|will be responsible)\b/i;
/** New clause (e.g. "4.2.1 The") or bullet; sentence ends. */
const SPLIT = /(?<=[.;])\s+(?=[A-Z(\d])|\s+(?=\d{1,2}(?:\.\d{1,3}){1,4}\.?\s+[A-Z])|\s*[•●▪]\s*/;
const CLAUSE = /^(\d{1,2}(?:\.\d{1,3}){1,4}|\(?[a-z]\)|\(?[ivx]{1,4}\))\.?\s+/i;
const R_LABEL = /^R(\d+)\.\s+/i;
const R_SPLIT = /(?=R\d+\.\s)/gi;
/** Section headings after R-labeled obligations (synthetic PDFs); keep obligation text only. */
const TAIL_SECTION = /\s+\d+\.\s+(Open questions|Bidder response)\b/i;

function trimNonRequirementTail(text: string): string {
  const m = TAIL_SECTION.exec(text);
  if (m && m.index > 20) return text.slice(0, m.index).trim();
  return text;
}

function requirementEvidence(segment: string, clauseRef: string | null): string | null {
  const trimmed = segment.trim();
  if (!trimmed) return null;
  if (clauseRef) {
    const label = trimmed.match(/^R\d+\./i)?.[0]?.trim();
    if (label) return label;
  }
  const slice = trimmed.slice(0, Math.min(120, trimmed.length));
  return slice.length >= 8 ? slice : null;
}

function toDraft(segment: string, pageNumber: number, clauseOverride?: string | null): RequirementDraft | null {
  let text = segment.trim();
  let clauseRef = clauseOverride ?? null;
  const rLabel = R_LABEL.exec(text);
  if (rLabel) {
    clauseRef = `R${rLabel[1]}`;
    text = trimNonRequirementTail(text.slice(rLabel[0].length).trim());
  }
  if (text.length < MIN_LENGTH || !OBLIGATION.test(text)) return null;
  if (!clauseRef) {
    const clause = CLAUSE.exec(text);
    clauseRef = clause ? clause[1].replace(/[()]/g, '') : null;
    if (clause) text = text.slice(clause[0].length).trim();
  }
  const body = text.slice(0, MAX_LENGTH);
  return {
    text: body,
    pageNumber,
    clauseRef,
    category: null,
    evidence: requirementEvidence(segment, clauseRef),
    method: EXTRACTION_METHOD.RULES,
    textStatus: REQUIREMENT_TEXT_STATUS.VERIFIED,
  };
}

function segmentsForPage(text: string): string[] {
  if (/\bR\d+\.\s/.test(text)) {
  return text
    .split(R_SPLIT)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  }
  return text.split(SPLIT);
}

/**
 * Fallback requirement extraction when AI is off or fails: obligation sentences
 * ("shall", "must", "required" ...) copied verbatim with their page and clause.
 * Never invents text; may include noise the Sales Manager can ignore.
 */
export function splitRequirements(pages: PageTextInput[], maxRequirements: number): RequirementDraft[] {
  const seen = new Set<string>();
  const out: RequirementDraft[] = [];
  for (const page of pages) {
    for (const segment of segmentsForPage(page.text ?? '')) {
      const draft = toDraft(segment ?? '', page.pageNumber);
      if (!draft) continue;
      const key = normalizeForMatch(draft.text.replace(CLAUSE, ''));
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(draft);
      if (out.length >= maxRequirements) return out;
    }
  }
  return out;
}