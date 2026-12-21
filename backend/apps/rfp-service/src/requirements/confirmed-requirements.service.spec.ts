import { ServiceUnavailableException } from '@nestjs/common';
import {
  DECISION_ACTION,
  EXTRACTION_METHOD,
  REQUIREMENT_JOB_STATUS,
  REQUIREMENT_TEXT_STATUS,
  SUGGESTION_STATUS,
} from '../common/constants/rfp-requirement.constants';
import { CatalogueProduct, CatalogueUnavailableError } from '../clients/catalogue.client';
import { RfpRequirementDecision } from '../entities/rfp-requirement-decision.entity';
import { RfpRequirementMappingJob } from '../entities/rfp-requirement-mapping-job.entity';
import { RfpRequirementRecord } from '../entities/rfp-requirement.entity';
import { ConfirmedRequirementsService } from './confirmed-requirements.service';

const CATALOGUE: CatalogueProduct[] = [
  { id: '8', name: 'UPI', description: null, active: true, modules: [{ id: '101', name: 'Mod A', description: null, active: true }] },
  { id: '11', name: 'BBPS', description: null, active: true, modules: [] },
];

const REQ_BASE: RfpRequirementRecord = {
  id: 'bbbb0001-0000-4000-8000-000000000001',
  jobId: 'job-1',
  rfpId: 'aaaa0001-0000-4000-8000-000000000001',
  versionId: 'ver-1',
  documentId: 'doc-1',
  seq: 1,
  requirementText: 'Provide UPI switch capacity',
  category: 'technical',
  pageNumber: 4,
  clauseRef: '4.1',
  evidence: 'The bidder shall provide UPI switch',
  extractionMethod: EXTRACTION_METHOD.LLM,
  textStatus: REQUIREMENT_TEXT_STATUS.VERIFIED,
  createdAt: new Date(),
};

function decision(partial: Partial<RfpRequirementDecision>): RfpRequirementDecision {
  return {
    id: 'dec-1',
    requirementId: REQ_BASE.id,
    rfpId: REQ_BASE.rfpId,
    action: DECISION_ACTION.ACCEPTED,
    productId: '8',
    productName: 'UPI',
    moduleId: '101',
    moduleName: 'Mod A',
    suggestionId: 'sug-1',
    note: null,
    decidedBy: 'sm-1',
    decidedAt: new Date('2026-01-01T00:00:00.000Z'),
    supersededAt: null,
    ...partial,
  };
}

function buildService(overrides: {
  rfps?: Array<{ id: string; opportunityId: string }>;
  job?: RfpRequirementMappingJob | null;
  requirements?: RfpRequirementRecord[];
  decisions?: RfpRequirementDecision[];
  catalogue?: CatalogueProduct[] | Error;
}) {
  const service = new ConfirmedRequirementsService(
    { find: jest.fn().mockResolvedValue(overrides.rfps ?? []) } as never,
    { findOne: jest.fn().mockResolvedValue(overrides.job ?? null) } as never,
    { find: jest.fn().mockResolvedValue(overrides.requirements ?? []) } as never,
    { find: jest.fn().mockResolvedValue(overrides.decisions ?? []) } as never,
    {
      activeCatalogue:
        overrides.catalogue instanceof Error
          ? jest.fn().mockRejectedValue(overrides.catalogue)
          : jest.fn().mockResolvedValue(overrides.catalogue ?? CATALOGUE),
    } as never,
  );
  return service;
}

describe('ConfirmedRequirementsService', () => {
  const job: RfpRequirementMappingJob = {
    id: 'job-1',
    rfpId: REQ_BASE.rfpId,
    versionId: 'ver-1',
    documentId: 'doc-1',
    status: REQUIREMENT_JOB_STATUS.COMPLETED,
    requestedBy: null,
    requirementCount: 1,
    suggestionStatus: null,
    model: null,
    catalogueSnapshot: null,
    errorCode: null,
    createdAt: new Date(),
  };

  it('returns [] when no RFP is linked to the opportunity', async () => {
    await expect(buildService({ rfps: [] }).forOpportunity('OPP-2026-00001')).resolves.toEqual([]);
  });

  it('maps confirmed (ACCEPTED) decisions to productTsp using the live catalogue', () => {
    const dto = buildService({}).toDto(REQ_BASE, decision({ action: DECISION_ACTION.ACCEPTED }), CATALOGUE);
    expect(dto.productTsp).toBe('UPI');
    expect(dto.decision?.action).toBe(DECISION_ACTION.ACCEPTED);
    expect(dto.id).toBe(REQ_BASE.id);
    expect(dto.evidence).toContain('UPI');
    expect(dto.requirementRef).toBe('4.1');
  });

  it('does not expose AI suggestions as productTsp when there is no decision', () => {
    const dto = buildService({}).toDto(REQ_BASE, null, CATALOGUE);
    expect(dto.productTsp).toBeNull();
    expect(dto.decision).toBeNull();
  });

  it('leaves productTsp null for REJECTED, CLEARED and unmapped decisions', () => {
    const svc = buildService({});
    expect(svc.toDto(REQ_BASE, decision({ action: DECISION_ACTION.REJECTED, productId: null }), CATALOGUE).productTsp).toBeNull();
    expect(svc.toDto(REQ_BASE, decision({ action: DECISION_ACTION.CLEARED, productId: null }), CATALOGUE).productTsp).toBeNull();
  });

  it('exports CHANGED and MANUAL selections with validated product names', () => {
    const svc = buildService({});
    expect(svc.toDto(REQ_BASE, decision({ action: DECISION_ACTION.CHANGED, productId: '11', moduleId: null }), CATALOGUE).productTsp).toBe('BBPS');
    expect(svc.toDto(REQ_BASE, decision({ action: DECISION_ACTION.MANUAL, productId: '8', moduleId: null }), CATALOGUE).productTsp).toBe('UPI');
  });

  it('does not invent productTsp when the decision references an inactive or unknown catalogue id', () => {
    const svc = buildService({});
    const stale = decision({ productId: '999', productName: 'Invented' });
    expect(svc.toDto(REQ_BASE, stale, CATALOGUE).productTsp).toBeNull();
    const badModule = decision({ productId: '8', moduleId: '999' });
    expect(svc.toDto(REQ_BASE, badModule, CATALOGUE).productTsp).toBeNull();
  });

  it('503 when the catalogue is unreachable', async () => {
    await expect(
      buildService({
        rfps: [{ id: REQ_BASE.rfpId, opportunityId: 'OPP-2026-00001' }],
        catalogue: new CatalogueUnavailableError('down'),
      }).forOpportunity('OPP-2026-00001'),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('loads requirements only from the latest completed job', async () => {
    const rfps = [{ id: REQ_BASE.rfpId, opportunityId: 'OPP-2026-00001' }];
    const svc = buildService({
      rfps,
      job,
      requirements: [REQ_BASE],
      decisions: [decision({})],
    });
    const list = await svc.forOpportunity('opp-2026-00001');
    expect(list).toHaveLength(1);
    expect(list[0].productTsp).toBe('UPI');
  });

  it('AI-found requirements wait for Sales; rule-found ones are exported as before', async () => {
    const rule = { ...REQ_BASE, id: 'rule-1', extractionMethod: EXTRACTION_METHOD.RULES };
    const ids = async (decisions: RfpRequirementDecision[]) =>
      (await buildService({ rfps: [{ id: REQ_BASE.rfpId, opportunityId: 'OPP-2026-00001' }], job, requirements: [REQ_BASE, rule], decisions })
        .forOpportunity('OPP-2026-00001')).map((r) => r.id);
    expect(await ids([])).toEqual(['rule-1']);
    expect(await ids([decision({ action: DECISION_ACTION.CLEARED, productId: null })])).toEqual(['rule-1']);
    expect(await ids([decision({ action: DECISION_ACTION.KEPT, productId: null })])).toHaveLength(2);
    expect(await ids([decision({})])).toHaveLength(2);
  });

  it('ignores suggestion status in output (SM-only mapping)', () => {
    expect(SUGGESTION_STATUS.SUGGESTED).toBeDefined();
    const dto = buildService({}).toDto(REQ_BASE, null, CATALOGUE);
    expect(dto).not.toHaveProperty('suggestion');
  });
});