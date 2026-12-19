import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { LeadsController } from './leads.controller';
import { LeadsService } from './leads.service';

/** Lead creation needs a signed-in Sales Manager once AUTH_SERVICE_URL is configured. */
describe('Lead creation authorization (Sales Manager)', () => {
  let app: INestApplication;
  const env = { ...process.env };
  const realFetch = global.fetch;
  const fetchMock = jest.fn();
  const leadsService = { create: jest.fn(), findAll: jest.fn().mockResolvedValue([]) };
  const me = (roles: string[], id = '1') =>
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ id, name: 'User', roles }) });
  const body = { firstName: 'Asha', company: 'Acme' };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [LeadsController],
      providers: [{ provide: LeadsService, useValue: leadsService }],
    }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
  });

  beforeEach(() => {
    process.env.AUTH_SERVICE_URL = 'http://auth.local';
    delete process.env.SALES_MANAGER_ROLES;
    global.fetch = fetchMock as unknown as typeof fetch;
    fetchMock.mockReset();
    leadsService.create.mockReset().mockResolvedValue({ id: '00000000-0000-4000-8000-000000000001' });
  });

  afterAll(async () => {
    process.env = { ...env };
    global.fetch = realFetch;
    await app.close();
  });

  it('a signed-in Sales Manager creates the lead, recorded under the verified id', async () => {
    me(['sales'], '1');
    await request(app.getHttpServer()).post('/leads').set('Cookie', 'session_id=abc').send(body).expect(201);
    expect(leadsService.create).toHaveBeenCalledWith(expect.objectContaining(body), '1');
  });

  it('P&L Head and Pre-Sales cannot create leads', async () => {
    for (const role of ['pl_head', 'presales']) {
      me([role]);
      await request(app.getHttpServer()).post('/leads').set('Cookie', 'session_id=abc').send(body).expect(403);
    }
    expect(leadsService.create).not.toHaveBeenCalled();
  });

  it('a header alone is not enough: no session → 401', async () => {
    await request(app.getHttpServer()).post('/leads').set('x-user-id', '1').send(body).expect(401);
    expect(leadsService.create).not.toHaveBeenCalled();
  });

  it('cannot create a lead in someone else\'s name', async () => {
    me(['sales'], '1');
    await request(app.getHttpServer()).post('/leads').set('Cookie', 'session_id=abc').set('x-changed-by', '4').send(body).expect(403);
  });

  it('reading leads is unchanged (no role check)', async () => {
    await request(app.getHttpServer()).get('/leads').expect(200);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
