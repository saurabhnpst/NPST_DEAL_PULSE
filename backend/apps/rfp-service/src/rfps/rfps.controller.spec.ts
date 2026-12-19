import { ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import * as request from 'supertest';
import { RfpsController } from './rfps.controller';
import { RfpsService } from './rfps.service';
import { LeadRfpOpportunityBridgeService } from '../requirements/lead-rfp-opportunity-bridge.service';
import { SynopsisWorkflowService } from './synopsis-workflow.service';

describe('RfpsController (validation)', () => {
  let app: Awaited<ReturnType<typeof createApp>>;
  const rfpsService = {
    create: jest.fn(),
    findAll: jest.fn(),
    findOne: jest.fn(),
    findByLeadId: jest.fn(),
    findByOpportunityId: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
  };

  async function createApp() {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [RfpsController],
      providers: [
        { provide: RfpsService, useValue: rfpsService },
        { provide: SynopsisWorkflowService, useValue: { accept: jest.fn(), returnToSales: jest.fn() } },
        {
          provide: LeadRfpOpportunityBridgeService,
          useValue: { attachOpportunityToLeadRfps: jest.fn() },
        },
      ],
    }).compile();
    const nestApp = module.createNestApplication();
    nestApp.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    nestApp.setGlobalPrefix('api/v1');
    await nestApp.init();
    return nestApp;
  }

  beforeAll(async () => {
    app = await createApp();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('rejects create without title', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/rfps')
      .send({ issuerName: 'Bank' })
      .expect(400);
  });

  it('rejects invalid uuid path params', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/rfps/not-a-uuid')
      .expect(400);
  });

  it('rejects unknown dto properties', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/rfps')
      .send({ title: 'RFP', unknownField: true })
      .expect(400);
  });

  it('never deletes an RFP: DELETE answers 405 and nothing is removed', async () => {
    const res = await request(app.getHttpServer()).delete('/api/v1/rfps/00000000-0000-4000-8000-000000000001').expect(405);
    expect(res.body.message).toBe('RFPs cannot be deleted');
    expect(rfpsService.remove).not.toHaveBeenCalled();
  });

  describe('creating and editing an RFP is Sales only', () => {
    const id = '00000000-0000-4000-8000-000000000001';
    const env = { ...process.env };
    const realFetch = global.fetch;
    const signedInAs = (role: string) => {
      global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ id: '9', name: 'U', roles: [role] }) }) as unknown as typeof fetch;
    };
    beforeEach(() => {
      process.env.AUTH_SERVICE_URL = 'http://auth.local';
      delete process.env.SALES_MANAGER_ROLES;
    });
    afterEach(() => {
      process.env = { ...env };
      global.fetch = realFetch;
    });

    it.each(['presales', 'pl_head'])('%s is refused', async (role) => {
      signedInAs(role);
      await request(app.getHttpServer()).post('/api/v1/rfps').set('Cookie', 's=1').send({ title: 'RFP' }).expect(403);
      await request(app.getHttpServer()).patch(`/api/v1/rfps/${id}`).set('Cookie', 's=1').send({ title: 'RFP' }).expect(403);
      expect(rfpsService.create).not.toHaveBeenCalled();
      expect(rfpsService.update).not.toHaveBeenCalled();
    });

    it('Sales is allowed', async () => {
      signedInAs('sales');
      await request(app.getHttpServer()).post('/api/v1/rfps').set('Cookie', 's=1').send({ title: 'RFP' }).expect(201);
      await request(app.getHttpServer()).patch(`/api/v1/rfps/${id}`).set('Cookie', 's=1').send({ title: 'RFP' }).expect(200);
    });
  });

  it('accepts valid create payload', async () => {
    rfpsService.create.mockResolvedValue({
      id: '00000000-0000-4000-8000-000000000001',
      title: 'BBPS RFP',
    });
    await request(app.getHttpServer())
      .post('/api/v1/rfps')
      .send({ title: 'BBPS RFP', leadId: '00000000-0000-4000-8000-000000000002' })
      .expect(201);
  });
});