/** Display helpers for Assignment Service requirements and technical assignments. */

const DASH = '—';

export function orDash(value) {
  const t = value == null ? '' : String(value).trim();
  return t ? t : DASH;
}

/**
 * Sales Manager decision fields from assignment intake (not Solution Manager assignment).
 * @param {Record<string, unknown> | null | undefined} req
 */
export function salesManagerDecisionSummary(req) {
  if (!req) return { label: DASH, detail: '' };
  const action = orDash(req.decisionAction);
  if (action === DASH) {
    return { label: 'No Sales Manager product decision on file', detail: '' };
  }
  const parts = [action];
  const product = orDash(req.catalogueProductId === null && !req.productTsp ? null : req.productTsp);
  if (product !== DASH) parts.push(product);
  const mod = req.catalogueModuleName || req.catalogueModuleId;
  if (mod) parts.push(String(mod));
  const at = req.decisionAt ? String(req.decisionAt).slice(0, 19).replace('T', ' ') : null;
  return {
    label: parts.join(' · '),
    detail: at ? `Decided ${at}` : '',
  };
}

/**
 * @param {Record<string, unknown> | null | undefined} req
 */
export function requirementTraceability(req) {
  if (!req) {
    return {
      rfpRequirementId: DASH,
      rfpId: DASH,
      clauseRef: DASH,
      requirementRef: DASH,
      pageNumber: DASH,
      evidence: DASH,
      extractionMethod: DASH,
      textStatus: DASH,
      source: DASH,
    };
  }
  return {
    rfpRequirementId: orDash(req.rfpRequirementId),
    rfpId: orDash(req.rfpId),
    clauseRef: orDash(req.clauseRef ?? req.requirementRef),
    requirementRef: orDash(req.requirementRef),
    pageNumber: req.pageNumber != null && req.pageNumber !== '' ? String(req.pageNumber) : DASH,
    evidence: orDash(req.evidence ?? req.details),
    extractionMethod: orDash(req.extractionMethod),
    textStatus: orDash(req.textStatus),
    source: orDash(req.source),
  };
}

export const ASSIGNMENT_STATUS_TONE = {
  PENDING_APPROVAL: 'amber',
  APPROVED: 'green',
  RETURNED: 'red',
  CANCELLED: 'gray',
};

export const REQUIREMENT_STATUS_TONE = {
  MAPPED: 'green',
  UNMAPPED: 'gray',
  NEEDS_REVIEW: 'amber',
};

export function assignmentLeadLabel(assignment) {
  if (!assignment) return DASH;
  if (assignment.status === 'APPROVED' && assignment.techLeadName) {
    return `${assignment.techLeadName} (approved)`;
  }
  if (assignment.proposedTechLeadName) {
    return `${assignment.proposedTechLeadName} (proposed)`;
  }
  return DASH;
}