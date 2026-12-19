import { REQUIREMENT_STATUS } from '../common/statuses';
import { RfpRequirement } from '../entities/rfp-requirement.entity';
import { planIntakeUpdate } from './requirement-traceability-audit';
import { RequirementInput } from './requirement-rules';

const baseRow = (overrides: Partial<RfpRequirement> = {}): RfpRequirement => ({
  id: '1',
  opportunityId: 'OPP-2026-00001',
  rfpRequirementId: 'uuid-req-1',
  rfpId: 'uuid-rfp-1',
  requirementRef: '4.1',
  clauseRef: '4.1',
  title: 'UPI capacity',
  details: 'old evidence',
  pageNumber: 3,
  evidence: 'old evidence',
  extractionMethod: 'RULES',
  textStatus: 'VERIFIED',
  decisionAction: 'ACCEPTED',
  decisionAt: new Date('2026-01-01T00:00:00.000Z'),
  catalogueProductId: '8',
  catalogueModuleId: null,
  catalogueModuleName: null,
  productTsp: 'UPI',
  status: REQUIREMENT_STATUS.MAPPED,
  reviewReason: null,
  technicalAssignmentId: null,
  source: 'RFP',
  createdByUserId: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

const input = (overrides: Partial<RequirementInput> = {}): RequirementInput => ({
  title: 'UPI capacity',
  requirementRef: '4.1',
  rfpRequirementId: 'uuid-req-1',
  rfpId: 'uuid-rfp-1',
  productTsp: 'UPI',
  decisionAction: 'ACCEPTED',
  decisionAt: '2026-01-01T00:00:00.000Z',
  catalogueProductId: '8',
  pageNumber: 3,
  evidence: 'old evidence',
  details: 'old evidence',
  extractionMethod: 'RULES',
  textStatus: 'VERIFIED',
  ...overrides,
});

describe('requirement traceability audit', () => {
  it('detects metadata changes from an RFP pull', () => {
    const plan = planIntakeUpdate(
      baseRow(),
      input({ evidence: 'new evidence text', pageNumber: 5, decisionAction: 'CHANGED', decisionAt: '2026-02-01T00:00:00.000Z' }),
      'RFP',
      () => null,
    );
    expect(plan.hasChanges).toBe(true);
    expect(plan.metadataChanges?.evidence).toEqual({ from: 'old evidence', to: 'new evidence text' });
    expect(plan.metadataChanges?.decisionAction).toEqual({ from: 'ACCEPTED', to: 'CHANGED' });
  });

  it('is idempotent when the pull payload matches stored metadata', () => {
    const plan = planIntakeUpdate(baseRow(), input(), 'RFP', () => null);
    expect(plan.hasChanges).toBe(false);
    expect(plan.metadataChanges).toBeNull();
    expect(plan.classificationChanges).toBeNull();
  });

  it('records classification changes separately from metadata', () => {
    const plan = planIntakeUpdate(
      baseRow({ productTsp: null, status: REQUIREMENT_STATUS.UNMAPPED, catalogueProductId: null }),
      input({ productTsp: 'BBPS', catalogueProductId: '11' }),
      'RFP',
      () => null,
    );
    expect(plan.metadataChanges?.catalogueProductId).toEqual({ from: null, to: '11' });
    expect(plan.classificationChanges?.productTsp).toEqual({ from: null, to: 'BBPS' });
    expect(plan.fromStatus).toBe(REQUIREMENT_STATUS.UNMAPPED);
    expect(plan.toStatus).toBe(REQUIREMENT_STATUS.MAPPED);
  });

  it('does not re-classify when already linked to a technical assignment', () => {
    const plan = planIntakeUpdate(
      baseRow({ technicalAssignmentId: '99', productTsp: 'UPI' }),
      input({ productTsp: 'BBPS', catalogueProductId: '11', evidence: 'updated only' }),
      'RFP',
      () => null,
    );
    expect(plan.classificationChanges).toBeNull();
    expect(plan.patch.productTsp).toBeUndefined();
    expect(plan.metadataChanges?.evidence?.to).toBe('updated only');
  });

  it('drops catalogue ids in metadata diff when productTsp is cleared (invalid catalogue mapping)', () => {
    const plan = planIntakeUpdate(
      baseRow(),
      input({ productTsp: null, catalogueProductId: '8', decisionAction: 'REJECTED' }),
      'RFP',
      () => null,
    );
    expect(plan.metadataChanges?.decisionAction).toEqual({ from: 'ACCEPTED', to: 'REJECTED' });
    expect(plan.classificationChanges?.productTsp).toEqual({ from: 'UPI', to: null });
  });
});