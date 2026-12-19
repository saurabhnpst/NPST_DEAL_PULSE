import { RfpRequirement } from '../entities/rfp-requirement.entity';
import {
  ExistingRequirementRow,
  classificationPatch,
  shouldRefreshClassification,
  traceabilityFromInput,
  TraceabilityPatch,
} from './requirement-intake';
import { RequirementInput } from './requirement-rules';

export type FieldChange = { from: string | number | null; to: string | number | null };
export type FieldChanges = Record<string, FieldChange>;

const TRACEABILITY_KEYS = [
  'rfpRequirementId',
  'rfpId',
  'requirementRef',
  'clauseRef',
  'pageNumber',
  'evidence',
  'extractionMethod',
  'textStatus',
  'decisionAction',
  'decisionAt',
  'catalogueProductId',
  'catalogueModuleId',
  'catalogueModuleName',
  'title',
  'details',
] as const;

type TraceabilityKey = (typeof TRACEABILITY_KEYS)[number];

const iso = (value: Date | null | undefined): string | null =>
  value instanceof Date && !Number.isNaN(value.getTime()) ? value.toISOString() : null;

export function traceabilityFieldValues(row: Pick<RfpRequirement, TraceabilityKey | 'decisionAt'>): Record<TraceabilityKey, string | number | null> {
  return {
    rfpRequirementId: row.rfpRequirementId ?? null,
    rfpId: row.rfpId ?? null,
    requirementRef: row.requirementRef ?? null,
    clauseRef: row.clauseRef ?? null,
    pageNumber: row.pageNumber ?? null,
    evidence: row.evidence ?? null,
    extractionMethod: row.extractionMethod ?? null,
    textStatus: row.textStatus ?? null,
    decisionAction: row.decisionAction ?? null,
    decisionAt: iso(row.decisionAt),
    catalogueProductId: row.catalogueProductId ?? null,
    catalogueModuleId: row.catalogueModuleId ?? null,
    catalogueModuleName: row.catalogueModuleName ?? null,
    title: row.title ?? null,
    details: row.details ?? null,
  };
}

export function traceabilityFromPatch(patch: TraceabilityPatch): Record<TraceabilityKey, string | number | null> {
  return traceabilityFieldValues(patch as Pick<RfpRequirement, TraceabilityKey | 'decisionAt'>);
}

export function diffFieldRecords(before: Record<string, string | number | null>, after: Record<string, string | number | null>, keys: readonly string[]): FieldChanges | null {
  const changes: FieldChanges = {};
  for (const key of keys) {
    const from = before[key] ?? null;
    const to = after[key] ?? null;
    if (from !== to) changes[key] = { from, to };
  }
  return Object.keys(changes).length > 0 ? changes : null;
}

export type ClassificationFieldChanges = FieldChanges | null;

export type IntakeUpdatePlan = {
  patch: Partial<RfpRequirement>;
  hasChanges: boolean;
  metadataChanges: FieldChanges | null;
  classificationChanges: ClassificationFieldChanges;
  fromStatus: string | null;
  toStatus: string | null;
};

export function planIntakeUpdate(
  existing: RfpRequirement,
  input: RequirementInput,
  source: 'API' | 'RFP',
  leadProblem: (productTsp: string) => string | null,
): IntakeUpdatePlan {
  const trace = traceabilityFromInput(input);
  const patch: Partial<RfpRequirement> = { ...trace, source };
  const metadataChanges = diffFieldRecords(traceabilityFieldValues(existing), traceabilityFromPatch(trace), TRACEABILITY_KEYS);

  let classificationChanges: ClassificationFieldChanges = null;
  let fromStatus: string | null = null;
  let toStatus: string | null = null;

  if (shouldRefreshClassification(existing)) {
    const classPatch = classificationPatch(input, leadProblem);
    const classificationDiff = diffFieldRecords(
      {
        productTsp: existing.productTsp ?? null,
        status: existing.status,
        reviewReason: existing.reviewReason ?? null,
      },
      {
        productTsp: classPatch.productTsp ?? null,
        status: classPatch.status,
        reviewReason: classPatch.reviewReason ?? null,
      },
      ['productTsp', 'status', 'reviewReason'],
    );
    if (classificationDiff) {
      Object.assign(patch, classPatch);
      classificationChanges = classificationDiff;
      fromStatus = existing.status;
      toStatus = classPatch.status;
    }
  }

  const hasChanges = Boolean(metadataChanges || classificationChanges);
  return { patch, hasChanges, metadataChanges, classificationChanges, fromStatus, toStatus };
}

export function existingRowFromEntity(row: RfpRequirement): ExistingRequirementRow {
  return {
    id: row.id,
    requirementRef: row.requirementRef,
    rfpRequirementId: row.rfpRequirementId,
    technicalAssignmentId: row.technicalAssignmentId,
    status: row.status,
  };
}