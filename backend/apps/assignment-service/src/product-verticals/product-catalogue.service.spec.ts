import { ConflictException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { LookupService } from '../common/lookup.service';
import { MockUsersClient } from '../integrations/users.client';
import { CatalogueAccessService } from './catalogue-access.service';
import { ProductCatalogueService } from './product-catalogue.service';
import { ProductVerticalsService } from './product-verticals.service';

const ADMIN = 99;
const SALES = 2;

/** Real role checks (mock Auth users), in-memory repositories, history captured. */
function setup() {
  const history: Array<{ subjectType: string; action: string; snapshot?: object | null }> = [];
  const historyService = {
    record: jest.fn(async (_m: unknown, entry: { subjectType: string; action: string; snapshot?: object | null }) => { history.push(entry); }),
    list: jest.fn(async () => []),
  };
  const dataSource = { transaction: jest.fn(async (fn: (m: { save: (x: object) => Promise<object> }) => Promise<object>) => fn({ save: async (x) => ({ id: '1', ...x }) })) };
  const products = {
    findOneBy: jest.fn(),
    find: jest.fn(),
    create: jest.fn((x: object) => ({ ...x })),
  };
  const modules = {
    findOneBy: jest.fn(),
    find: jest.fn(),
    create: jest.fn((x: object) => ({ ...x })),
  };
  const lookup = new LookupService(new MockUsersClient(), {} as never);
  const access = new CatalogueAccessService(lookup);
  const productService = new ProductVerticalsService(products as never, dataSource as never, lookup, historyService as never, access);
  const catalogue = new ProductCatalogueService(products as never, modules as never, dataSource as never, historyService as never, access);
  return { history, products, modules, productService, catalogue };
}

describe('Product catalogue: products', () => {
  it('only an admin may create a product; Sales is refused', async () => {
    const { productService, products } = setup();
    products.findOneBy.mockResolvedValue(null);
    await expect(productService.create({ productTsp: 'ONDC' }, SALES)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(productService.create({ productTsp: 'ONDC' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(productService.create({ productTsp: ' ONDC ', pnlOwner: ' Pavan ', description: '' }, ADMIN))
      .resolves.toMatchObject({ productTsp: 'ONDC', pnlOwner: 'Pavan', description: null, active: true });
  });

  it('a duplicate product name is refused', async () => {
    const { productService, products } = setup();
    products.findOneBy.mockResolvedValue({ id: '3', productTsp: 'UPI' });
    await expect(productService.create({ productTsp: 'upi' }, ADMIN)).rejects.toBeInstanceOf(ConflictException);
  });

  it('updates the P&L owner and records the change in history', async () => {
    const { productService, products, history } = setup();
    products.findOneBy.mockResolvedValue({ id: '3', productTsp: 'UPI', pnlOwner: 'Rajiv', active: true });
    const saved = await productService.update('3', { pnlOwner: 'New Owner' }, ADMIN);
    expect(saved.pnlOwner).toBe('New Owner');
    expect(history).toEqual([expect.objectContaining({ subjectType: 'PRODUCT_TECH_LEAD', action: 'UPDATED' })]);
  });

  it('deactivation keeps the record and is logged as DEACTIVATED', async () => {
    const { productService, products, history } = setup();
    products.findOneBy.mockResolvedValue({ id: '3', productTsp: 'UPI', active: true });
    const saved = await productService.update('3', { active: false }, ADMIN);
    expect(saved).toMatchObject({ id: '3', productTsp: 'UPI', active: false });
    expect(history[0].action).toBe('DEACTIVATED');
  });
});

describe('Product catalogue: modules', () => {
  it('admin adds a module; duplicate names in the same product are refused', async () => {
    const { catalogue, products, modules, history } = setup();
    products.findOneBy.mockResolvedValue({ id: '3', productTsp: 'UPI' });
    modules.findOneBy.mockResolvedValueOnce(null);
    await expect(catalogue.createModule('3', { name: ' Test Module A ' }, ADMIN))
      .resolves.toMatchObject({ productId: '3', name: 'Test Module A', active: true });
    expect(history[0]).toMatchObject({ subjectType: 'PRODUCT_MODULE', action: 'CREATED' });

    modules.findOneBy.mockResolvedValueOnce({ id: '8', name: 'Test Module A' });
    await expect(catalogue.createModule('3', { name: 'test module a' }, ADMIN)).rejects.toBeInstanceOf(ConflictException);
  });

  it('Sales cannot add or change modules', async () => {
    const { catalogue } = setup();
    await expect(catalogue.createModule('3', { name: 'X' }, SALES)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(catalogue.updateModule('3', '8', { active: false }, SALES)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('renames and deactivates a module, keeping its id (historical references stay valid)', async () => {
    const { catalogue, modules, history } = setup();
    modules.findOneBy.mockResolvedValueOnce({ id: '8', productId: '3', name: 'Old name', active: true }).mockResolvedValueOnce(null);
    const saved = await catalogue.updateModule('3', '8', { name: 'New name', active: false }, ADMIN);
    expect(saved).toMatchObject({ id: '8', name: 'New name', active: false });
    expect(history[0].action).toBe('DEACTIVATED');
  });
});

describe('Product catalogue: listing', () => {
  const rows = [
    { id: '1', productTsp: 'BBPS', description: null, pnlOwner: 'Ben & Pavan', vertical: 'TSP', active: true, updatedAt: new Date(), modules: [] },
    { id: '2', productTsp: 'UPI', description: 'Payments switch', pnlOwner: 'Rajiv', vertical: 'TSP', active: true, updatedAt: new Date(),
      modules: [{ id: '8', name: 'Test Module A', description: null, active: true }, { id: '9', name: 'Retired module', description: null, active: false }] },
  ];

  it('active view hides inactive modules (what AI mapping receives)', async () => {
    const { catalogue, products } = setup();
    products.find.mockResolvedValue(rows);
    const list = await catalogue.catalogue({ status: 'active' });
    expect(products.find).toHaveBeenCalledWith(expect.objectContaining({ where: { active: true } }));
    expect(list[1].modules.map((m) => m.name)).toEqual(['Test Module A']);
  });

  it('search matches product, P&L owner and module names', async () => {
    const { catalogue, products } = setup();
    products.find.mockResolvedValue(rows);
    expect((await catalogue.catalogue({ q: 'pavan' })).map((p) => p.name)).toEqual(['BBPS']);
    expect((await catalogue.catalogue({ q: 'retired' })).map((p) => p.name)).toEqual(['UPI']);
    expect(await catalogue.catalogue({ q: 'nothing-like-this' })).toEqual([]);
  });
});
