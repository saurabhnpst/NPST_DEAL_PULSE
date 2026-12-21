import { REQUIREMENT_STATUS } from '../common/statuses';
import {
  findExistingIntakeRow,
  intakeDedupeKey,
  shouldRefreshClassification,
  traceabilityFromInput,
} from './requirement-intake';
import { classificationPatch } from './requirement-intake';
import { RequirementInput } from './requirement-rules';

const UUID = 'bbbb0001-0000-4000-8000-000000000001';
const baseInput = (overrides: Partial<RequirementInput> = {}): RequirementInput => ({
  title: 'UPI switch capacity',
  requirementRef: '4.1',
  rfpRequirementId: UUID,
  rfpId: 'aaaa0001-0000-4000-8000-000000000001',
  productTsp: 'UPI',
  decisionAction: 'ACCEPTED',
  decisionAt: '2026-01-01T00:00:00.000Z',
  catalogueProductId: '8',
  catalogueModuleId: '101',
  catalogueModuleName: 'Mod A',
  pageNumber: 4,
  evidence: 'The bidder shall provide',
  extractionMethod: 'LLM',
  textStatus: 'VERIFIED',
  ...overrides,
});

describe('requirement intake traceability', () => {
  it('dedupes by rfp requirement uuid before clause ref', () => {
    expect(intakeDedupeKey({ title: 't', rfpRequirementId: UUID, requirementRef: '4.1' })).toBe(`uuid:${UUID}`);
    expect(intakeDedupeKey({ title: 't', requirementRef: '4.1' })).toBe('ref:4.1');
    expect(intakeDedupeKey({ title: 't' })).toBeNull();
  });

  it('finds an existing row by uuid or ref', () => {
    const row = { id: '1', requirementRef: '4.1', rfpRequirementId: UUID, technicalAssignmentId: null, status: REQUIREMENT_STATUS.UNMAPPED };
    const byUuid = new Map([[UUID, row]]);
    const byRef = new Map([['4.1', row]]);
    expect(findExistingIntakeRow(baseInput(), byUuid, byRef)?.id).toBe('1');
    expect(findExistingIntakeRow(baseInput({ rfpRequirementId: undefined }), byUuid, byRef)?.id).toBe('1');
  });

  it('maps traceability fields and drops catalogue ids when productTsp is null (invalid mapping)', () => {
    const mapped = traceabilityFromInput(baseInput());
    expect(mapped).toMatchObject({
      rfpRequirementId: UUID,
      clauseRef: '4.1',
      decisionAction: 'ACCEPTED',
      catalogueProductId: '8',
      catalogueModuleId: '101',
    });
    const unmapped = traceabilityFromInput(
      baseInput({ productTsp: null, catalogueProductId: '8', decisionAction: 'REJECTED' }),
    );
    expect(unmapped.catalogueProductId).toBeNull();
    expect(unmapped.catalogueModuleId).toBeNull();
    expect(unmapped.decisionAction).toBe('REJECTED');
  });

  it('handles missing optional metadata safely', () => {
    const sparse = traceabilityFromInput({ title: 'Only title', productTsp: null });
    expect(sparse.rfpRequirementId).toBeNull();
    expect(sparse.pageNumber).toBeNull();
    expect(sparse.decisionAt).toBeNull();
    expect(sparse.evidence).toBeNull();
  });

  it('classifies unmapped requirements for manual review when productTsp is absent', () => {
    const patch = classificationPatch({ title: 'DR drill', productTsp: null }, () => null);
    expect(patch).toMatchObject({ productTsp: null, status: REQUIREMENT_STATUS.UNMAPPED });
  });

  it('does not refresh classification when already linked to a technical assignment', () => {
    expect(shouldRefreshClassification({ id: '1', requirementRef: '4.1', rfpRequirementId: UUID, technicalAssignmentId: '99', status: REQUIREMENT_STATUS.MAPPED })).toBe(false);
    expect(shouldRefreshClassification({ id: '1', requirementRef: '4.1', rfpRequirementId: UUID, technicalAssignmentId: null, status: REQUIREMENT_STATUS.UNMAPPED })).toBe(true);
  });
});