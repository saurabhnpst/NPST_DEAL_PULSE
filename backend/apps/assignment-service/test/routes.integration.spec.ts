import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { configureApp } from '../src/app.setup';
import { AssignmentsController } from '../src/assignments/assignments.controller';
import { RequirementsController } from '../src/assignments/requirements.controller';
import { AssignmentsService } from '../src/assignments/assignments.service';
import { HandoffsController } from '../src/handoffs/handoffs.controller';
import { HandoffsService } from '../src/handoffs/handoffs.service';
import { ProductVerticalsController } from '../src/product-verticals/product-verticals.controller';
import { ProductVerticalsService } from '../src/product-verticals/product-verticals.service';
import { ProductCatalogueService } from '../src/product-verticals/product-catalogue.service';
import { HistoryService } from '../src/history/history.service';

/** Routes + validation (same setup as main.ts); services are mocked. */
describe('Assignment Service routes', () => {
  let app: INestApplication;
  /** Roles of the signed-in person; in the running service the signature middleware sets the identity. */
  let roles: string[] = [];
  const assignments = {
    list: jest.fn().mockResolvedValue({ items: [], total: 0, page: 1, limit: 50 }),
    addRequirements: jest.fn().mockResolvedValue({}),
    syncFromRfp: jest.fn().mockResolvedValue({ added: 0 }),
    autoAssign: jest.fn().mockResolvedValue({ assignments: [] }),
    forOpportunity: jest.fn().mockResolvedValue({ assignments: [], reviewQueue: [] }),
    get: jest.fn().mockResolvedValue({ id: '1', requirements: [] }),
    approve: jest.fn().mockResolvedValue({}),
    returnAssignment: jest.fn().mockResolvedValue({}),
    mapRequirement: jest.fn().mockResolvedValue({}),
  };
  const handoffs = {
    create: jest.fn().mockResolvedValue({}),
    accept: jest.fn().mockResolvedValue({}),
    returnToSales: jest.fn().mockResolvedValue({}),
    resubmit: jest.fn().mockResolvedValue({}),
    get: jest.fn().mockResolvedValue({ id: '1' }),
    list: jest.fn().mockResolvedValue({ items: [], total: 0, page: 1, limit: 50 }),
  };
  const productVerticals = { create: jest.fn().mockResolvedValue({}) };
  const catalogue = { catalogue: jest.fn().mockResolvedValue([]), createModule: jest.fn().mockResolvedValue({}) };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [AssignmentsController, RequirementsController, HandoffsController, ProductVerticalsController],
      providers: [
        { provide: AssignmentsService, useValue: assignments },
        { provide: HandoffsService, useValue: handoffs },
        { provide: ProductVerticalsService, useValue: productVerticals },
        { provide: ProductCatalogueService, useValue: catalogue },
        { provide: HistoryService, useValue: { list: jest.fn() } },
      ],
    }).compile();
    app = module.createNestApplication();
    app.use((req: { dealpulseIdentity?: unknown }, _res: unknown, next: () => void) => {
      req.dealpulseIdentity = { kind: 'user', sub: '1', roles };
      next();
    });
    configureApp(app);
    await app.init();
  });
  afterAll(() => app.close());
  beforeEach(() => {
    jest.clearAllMocks();
    roles = ['presales'];
  });

  const http = () => request(app.getHttpServer());

  it('list returns pagination meta', async () => {
    const res = await http().get('/api/v1/assignments?status=PENDING_APPROVAL').expect(200);
    expect(res.body.meta).toMatchObject({ page: 1, total: 0 });
  });

  it('rejects an unknown status filter', async () => {
    const res = await http().get('/api/v1/assignments?status=DONE').expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it.each([['sales'], ['pl_head']])('%s cannot sync, auto-assign, add or edit requirements, or propose a Tech Lead', async (role) => {
    roles = [role];
    const deal = '/api/v1/assignments/opportunity/OPP-2026-00001';
    await http().post(`${deal}/sync-rfp-requirements`).send({}).expect(403);
    await http().post(`${deal}/auto-assign`).send({}).expect(403);
    await http().post(`${deal}/requirements`).send({ requirements: [{ title: 'x' }] }).expect(403);
    await http().post(deal).send({ productTsp: 'UPI', techLeadUserId: 7 }).expect(403);
    await http().patch('/api/v1/requirements/1').send({ productTsp: 'UPI' }).expect(403);
  });

  it('only Sales raises or edits a support request', async () => {
    await http().post('/api/v1/handoffs').send({ title: 'Sizing', assigneeUserId: 3 }).expect(403);
    await http().patch('/api/v1/handoffs/1').send({ title: 'Sizing' }).expect(403);
    expect(handoffs.create).not.toHaveBeenCalled();
  });

  it('sync-rfp-requirements delegates to syncFromRfp', async () => {
    await http().post('/api/v1/assignments/opportunity/OPP-2026-00001/sync-rfp-requirements')
      .set('x-user-id', '3')
      .send({})
      .expect(200);
    expect(assignments.syncFromRfp).toHaveBeenCalledWith('OPP-2026-00001', 3);
  });

  it('requirements: title is required, products is a list', async () => {
    await http().post('/api/v1/assignments/opportunity/OPP-2026-00001/requirements')
      .send({ requirements: [{ productTsp: 'UPI' }] }).expect(400);
    await http().post('/api/v1/assignments/opportunity/OPP-2026-00001/requirements')
      .send({ requirements: [{ title: 'x', products: 'UPI' }] }).expect(400);
    await http().post('/api/v1/assignments/opportunity/OPP-2026-00001/requirements')
      .set('x-user-id', '2')
      .send({ requirements: [{ title: 'UPI switch', productTsp: 'UPI' }] }).expect(200);
    expect(assignments.addRequirements).toHaveBeenCalledWith('OPP-2026-00001', [expect.objectContaining({ title: 'UPI switch' })], 2);
  });

  it('approve passes the x-user-id header as the actor (header wins over body)', async () => {
    await http().post('/api/v1/assignments/7/approve').set('x-user-id', '5').send({ changedByUserId: 9 }).expect(200);
    expect(assignments.approve).toHaveBeenCalledWith('7', undefined, 5);
  });

  it('return needs a reason', async () => {
    await http().post('/api/v1/assignments/7/return').set('x-user-id', '5').send({}).expect(400);
    await http().post('/api/v1/assignments/7/return').set('x-user-id', '5').send({ comment: 'Wrong lead' }).expect(200);
  });

  it("requirement mapping: '' means not mapped (null)", async () => {
    await http().patch('/api/v1/requirements/3').send({ productTsp: '' }).expect(200);
    expect(assignments.mapRequirement).toHaveBeenCalledWith('3', null, undefined);
  });

  it('handoff: title required, due date must be a date', async () => {
    roles = ['sales'];
    await http().post('/api/v1/handoffs').send({}).expect(400);
    await http().post('/api/v1/handoffs').send({ title: 'AePS RFP', dueDate: 'soon' }).expect(400);
    await http().post('/api/v1/handoffs').send({ title: 'AePS RFP', dueDate: '2026-12-01', pendingInputs: ['NDA'] }).expect(201);
  });

  it('handoff return requires a note; accept and resubmit pass actor from x-user-id', async () => {
    await http().post('/api/v1/handoffs/1/return').set('x-user-id', '5').send({}).expect(400);
    await http().post('/api/v1/handoffs/1/return').set('x-user-id', '5').send({ note: 'Need signed NDA' }).expect(200);
    expect(handoffs.returnToSales).toHaveBeenCalledWith('1', 'Need signed NDA', 5);

    await http().post('/api/v1/handoffs/1/accept').set('x-user-id', '5').send({ assigneeUserId: 7, opportunityId: 'OPP-1' }).expect(200);
    expect(handoffs.accept).toHaveBeenCalledWith('1', expect.objectContaining({ assigneeUserId: 7, opportunityId: 'OPP-1' }), 5);

    await http().post('/api/v1/handoffs/1/resubmit').set('x-user-id', '2').send({ note: 'NDA attached' }).expect(200);
    expect(handoffs.resubmit).toHaveBeenCalledWith('1', 'NDA attached', 2);
  });

  it('product master: vertical must be TSP or EVOK', async () => {
    await http().post('/api/v1/product-verticals').send({ productTsp: 'UPI', vertical: 'XYZ' }).expect(400);
    await http().post('/api/v1/product-verticals').send({ productTsp: 'UPI', vertical: 'TSP', techLeadUserId: 7 }).expect(201);
  });

  it('catalogue: status filter is validated and passed through', async () => {
    await http().get('/api/v1/product-verticals/catalogue?status=maybe').expect(400);
    await http().get('/api/v1/product-verticals/catalogue?status=active&q=upi').expect(200);
    expect(catalogue.catalogue).toHaveBeenCalledWith(expect.objectContaining({ status: 'active', q: 'upi' }));
  });

  it('catalogue: a module needs a name; the actor comes from x-user-id', async () => {
    await http().post('/api/v1/product-verticals/3/modules').set('x-user-id', '99').send({}).expect(400);
    await http().post('/api/v1/product-verticals/3/modules').set('x-user-id', '99').send({ name: 'Issuer module' }).expect(201);
    expect(catalogue.createModule).toHaveBeenCalledWith('3', expect.objectContaining({ name: 'Issuer module' }), 99);
  });
});
