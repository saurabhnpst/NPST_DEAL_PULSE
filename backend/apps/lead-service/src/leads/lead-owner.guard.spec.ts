import { INestApplication, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { QualificationsController } from '../qualifications/qualifications.controller';
import { QualificationsService } from '../qualifications/qualifications.service';
import { LeadsController } from './leads.controller';
import { LeadsService } from './leads.service';

const ID = '00000000-0000-4000-8000-000000000001';
type Identity = { kind: 'user' | 'service'; sub?: string; roles?: string[]; svc?: string };

describe('Editing a lead: its owning Sales user or an admin', () => {
  let app: INestApplication;
  let identity: Identity | undefined;
  const leads = { findOne: jest.fn(), update: jest.fn(), moveToWorking: jest.fn(), assessNeed: jest.fn() };
  const qualifications = { create: jest.fn(), update: jest.fn(), findByLeadId: jest.fn() };
  const user = (sub: string, role: string): Identity => ({ kind: 'user', sub, roles: [role] });

  /** Status of every route that edits a lead, as `who`. */
  const editAll = async (who: Identity | undefined): Promise<number[]> => {
    identity = who;
    const http = request(app.getHttpServer());
    return [
      (await http.patch(`/leads/${ID}`).send({})).status,
      (await http.post(`/leads/${ID}/working`).send({})).status,
      (await http.post(`/leads/${ID}/assess-need`).send({ hasNeed: true })).status,
      (await http.post(`/leads/${ID}/qualification`).send({})).status,
      (await http.patch(`/leads/${ID}/qualification`).send({})).status,
    ];
  };
  const wrote = () => [leads.update, leads.moveToWorking, leads.assessNeed, qualifications.create, qualifications.update].some((f) => f.mock.calls.length > 0);

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [LeadsController, QualificationsController],
      providers: [{ provide: LeadsService, useValue: leads }, { provide: QualificationsService, useValue: qualifications }],
    }).compile();
    app = module.createNestApplication();
    app.use((req: { dealpulseIdentity?: Identity }, _res: unknown, next: () => void) => { req.dealpulseIdentity = identity; next(); });
    await app.init();
  });
  afterAll(() => app.close());
  beforeEach(() => {
    jest.clearAllMocks();
    leads.findOne.mockResolvedValue({ id: ID, ownerId: '1' });
  });

  it('the owning Sales user and an admin can', async () => {
    for (const who of [user('1', 'sales'), user('99', 'admin')]) {
      expect((await editAll(who)).every((s) => s < 300)).toBe(true);
    }
  });

  it.each([
    ['another Sales user', user('4', 'sales')],
    ['the P&L Head', user('2', 'pl_head')],
    ['Pre-Sales', user('3', 'presales')],
    ['the owner id without the Sales role', user('1', 'presales')],
  ])('%s cannot, on any route', async (_name, who) => {
    expect(await editAll(who)).toEqual([403, 403, 403, 403, 403]);
    expect(wrote()).toBe(false);
  });

  it('a lead without an owner is open to admins only', async () => {
    leads.findOne.mockResolvedValue({ id: ID, ownerId: null });
    expect(await editAll(user('1', 'sales'))).toEqual([403, 403, 403, 403, 403]);
    expect((await editAll(user('99', 'admin')))[0]).toBe(200);
  });

  it('no identity is 401, a missing lead 404; other services are not limited here', async () => {
    expect((await editAll(undefined))[0]).toBe(401);
    expect((await editAll({ kind: 'service', svc: 'rfp-service' }))[0]).toBe(200);
    leads.findOne.mockRejectedValue(new NotFoundException());
    expect((await editAll(user('1', 'sales')))[0]).toBe(404);
  });

  it('reading stays open to everyone signed in', async () => {
    identity = user('3', 'presales');
    await request(app.getHttpServer()).get(`/leads/${ID}`).expect(200);
  });
});
