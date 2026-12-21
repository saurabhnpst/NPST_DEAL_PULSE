import { Classification, RequirementInput, classifyRequirement, productsOf } from './requirement-rules';
import { RfpRequirement } from '../entities/rfp-requirement.entity';

export type ExistingRequirementRow = Pick<
  RfpRequirement,
  'id' | 'requirementRef' | 'rfpRequirementId' | 'technicalAssignmentId' | 'status'
>;

export type TraceabilityPatch = Pick<
  RfpRequirement,
  | 'rfpRequirementId'
  | 'rfpId'
  | 'requirementRef'
  | 'clauseRef'
  | 'title'
  | 'details'
  | 'pageNumber'
  | 'evidence'
  | 'extractionMethod'
  | 'textStatus'
  | 'decisionAction'
  | 'decisionAt'
  | 'catalogueProductId'
  | 'catalogueModuleId'
  | 'catalogueModuleName'
>;

const trimOrNull = (value: string | null | undefined, max: number): string | null => {
  const t = value?.trim();
  if (!t) return null;
  return t.length <= max ? t : t.slice(0, max);
};

/** Stable dedupe key: RFP requirement uuid preferred over clause ref. */
export function intakeDedupeKey(input: RequirementInput): string | null {
  const id = input.rfpRequirementId?.trim();
  if (id) return `uuid:${id}`;
  const ref = input.requirementRef?.trim() || input.clauseRef?.trim();
  return ref ? `ref:${ref}` : null;
}

export function findExistingIntakeRow(
  input: RequirementInput,
  byUuid: Map<string, Pick<ExistingRequirementRow, 'id' | 'requirementRef' | 'rfpRequirementId' | 'technicalAssignmentId' | 'status'>>,
  byRef: Map<string, Pick<ExistingRequirementRow, 'id' | 'requirementRef' | 'rfpRequirementId' | 'technicalAssignmentId' | 'status'>>,
): ExistingRequirementRow | undefined {
  const id = input.rfpRequirementId?.trim();
  if (id && byUuid.has(id)) return byUuid.get(id);
  const ref = input.requirementRef?.trim() || input.clauseRef?.trim();
  if (ref && byRef.has(ref)) return byRef.get(ref);
  return undefined;
}

export function traceabilityFromInput(input: RequirementInput): TraceabilityPatch {
  const decisionAt =
    input.decisionAt?.trim() ?
      (Number.isNaN(Date.parse(input.decisionAt)) ? null : new Date(input.decisionAt))
    : null;
  return {
    rfpRequirementId: trimOrNull(input.rfpRequirementId, 36),
    rfpId: trimOrNull(input.rfpId, 36),
    requirementRef: trimOrNull(input.requirementRef ?? input.clauseRef, 64),
    clauseRef: trimOrNull(input.clauseRef ?? input.requirementRef, 64),
    title: input.title.trim().slice(0, 255),
    details: input.details ?? null,
    pageNumber: input.pageNumber != null && Number.isFinite(input.pageNumber) ? input.pageNumber : null,
    evidence: input.evidence ?? input.details ?? null,
    extractionMethod: trimOrNull(input.extractionMethod, 16),
    textStatus: trimOrNull(input.textStatus, 16),
    decisionAction: trimOrNull(input.decisionAction, 16),
    decisionAt,
    catalogueProductId: input.productTsp ? trimOrNull(input.catalogueProductId, 32) : null,
    catalogueModuleId: input.productTsp ? trimOrNull(input.catalogueModuleId, 32) : null,
    catalogueModuleName: input.productTsp ? trimOrNull(input.catalogueModuleName, 128) : null,
  };
}

/** Re-classify product mapping from intake only when not yet attached to a technical assignment. */
export function shouldRefreshClassification(existing: ExistingRequirementRow): boolean {
  return !existing.technicalAssignmentId;
}

export function classificationPatch(
  input: RequirementInput,
  leadProblem: (productTsp: string) => string | null,
): Pick<RfpRequirement, 'productTsp' | 'status' | 'reviewReason'> {
  const result: Classification = classifyRequirement(productsOf(input), leadProblem);
  return { productTsp: result.productTsp, status: result.status, reviewReason: result.reviewReason };
}