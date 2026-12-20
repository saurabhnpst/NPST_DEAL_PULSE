export const RFP_REQUIREMENT_QUEUE = 'rfp-requirement-mapping';

export const REQUIREMENT_JOB_STATUS = {
  QUEUED: 'QUEUED',
  PROCESSING: 'PROCESSING',
  COMPLETED: 'COMPLETED',
  FAILED: 'FAILED',
} as const;
export type RequirementJobStatus = (typeof REQUIREMENT_JOB_STATUS)[keyof typeof REQUIREMENT_JOB_STATUS];

/** Outcome of the AI product/module suggestion step for a job. */
export const SUGGESTION_RUN_STATUS = {
  SUGGESTED: 'SUGGESTED',
  PARTIAL: 'PARTIAL',
  AI_NOT_CONFIGURED: 'AI_NOT_CONFIGURED',
  /** AI reads requirements, but product suggestions are switched off. */
  SUGGESTIONS_OFF: 'SUGGESTIONS_OFF',
  AI_FAILED: 'AI_FAILED',
  CATALOGUE_UNAVAILABLE: 'CATALOGUE_UNAVAILABLE',
  NO_REQUIREMENTS: 'NO_REQUIREMENTS',
} as const;
export type SuggestionRunStatus = (typeof SUGGESTION_RUN_STATUS)[keyof typeof SUGGESTION_RUN_STATUS];

export const EXTRACTION_METHOD = { LLM: 'LLM', RULES: 'RULES' } as const;
export type ExtractionMethod = (typeof EXTRACTION_METHOD)[keyof typeof EXTRACTION_METHOD];

/** VERIFIED: the requirement text was found verbatim in the page; UNVERIFIED: not found (shown flagged). */
export const REQUIREMENT_TEXT_STATUS = { VERIFIED: 'VERIFIED', UNVERIFIED: 'UNVERIFIED' } as const;
export type RequirementTextStatus = (typeof REQUIREMENT_TEXT_STATUS)[keyof typeof REQUIREMENT_TEXT_STATUS];

export const REQUIREMENT_CATEGORIES = [
  'functional',
  'technical',
  'security',
  'compliance',
  'integration',
  'commercial',
  'eligibility',
  'submission',
  'support',
  'other',
] as const;

/** What the AI said for one requirement (the record is never edited afterwards). */
export const SUGGESTION_STATUS = {
  /** A catalogue product (and maybe module) was suggested. */
  SUGGESTED: 'SUGGESTED',
  /** The AI found no matching catalogue product. */
  UNCLASSIFIED: 'UNCLASSIFIED',
  /** The AI named a product that is not in the catalogue; discarded, kept for audit. */
  DISCARDED_INVALID: 'DISCARDED_INVALID',
  /** No AI suggestion (AI off, provider down, or catalogue unreachable). */
  NOT_AVAILABLE: 'NOT_AVAILABLE',
} as const;
export type SuggestionStatus = (typeof SUGGESTION_STATUS)[keyof typeof SUGGESTION_STATUS];

/** Sales Manager decision on a requirement (append-only; the latest one is current). */
export const DECISION_ACTION = {
  /** Took the AI suggestion unchanged. */
  ACCEPTED: 'ACCEPTED',
  /** Chose a different product/module than the AI. */
  CHANGED: 'CHANGED',
  /** Filled product/module where the AI had no suggestion. */
  MANUAL: 'MANUAL',
  /** Rejected the AI suggestion; requirement left without a product. */
  REJECTED: 'REJECTED',
  /** Reviewed: a real requirement, kept without a product. */
  KEPT: 'KEPT',
  /** Cleared an earlier decision: back to "not filled". */
  CLEARED: 'CLEARED',
} as const;
export type DecisionAction = (typeof DECISION_ACTION)[keyof typeof DECISION_ACTION];

/** What the Sales Manager sends; the server derives ACCEPTED / CHANGED / MANUAL from it. */
export const DECISION_REQUEST = ['ACCEPT', 'SELECT', 'REJECT', 'KEEP', 'CLEAR'] as const;
export type DecisionRequest = (typeof DECISION_REQUEST)[number];
