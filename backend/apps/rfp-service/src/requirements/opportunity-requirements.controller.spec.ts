import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { ConfirmedRequirementForAssignmentDto } from './confirmed-requirement.dto';
import { ConfirmedRequirementsService } from './confirmed-requirements.service';
import { OpportunityRequirementsController } from './opportunity-requirements.controller';
import { DECISION_ACTION } from '../common/constants/rfp-requirement.constants';

describe('Opportunity requirements HTTP (integration)', () => {
  let app: INestApplication;
  const forOpportunity = jest.fn<Promise<ConfirmedRequirementForAssignmentDto[]>, [string]>();

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [OpportunityRequirementsController],
      providers: [{ provide: ConfirmedRequirementsService, useValue: { forOpportunity } }],
    }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api/v1');
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => forOpportunity.mockReset());

  it('GET /api/v1/rfp/opportunities/:opp/requirements returns the service list', async () => {
    forOpportunity.mockResolvedValue([
      {
        id: 'req-1',
        rfpId: 'rfp-1',
        requirementRef: '4.1',
        title: 'UPI capacity',
        details: 'evidence',
        pageNumber: 4,
        clauseRef: '4.1',
        evidence: 'evidence',
        textStatus: 'VERIFIED',
        extractionMethod: 'LLM',
        decision: { action: DECISION_ACTION.ACCEPTED, decidedAt: '2026-01-01T00:00:00.000Z', decidedBy: 'sm-1' },
        productTsp: 'UPI',
        products: null,
      },
    ]);
    const res = await request(app.getHttpServer())
      .get('/api/v1/rfp/opportunities/OPP-2026-00042/requirements')
      .expect(200);
    expect(forOpportunity).toHaveBeenCalledWith('OPP-2026-00042');
    expect(res.body).toHaveLength(1);
    expect(res.body[0].productTsp).toBe('UPI');
  });
});