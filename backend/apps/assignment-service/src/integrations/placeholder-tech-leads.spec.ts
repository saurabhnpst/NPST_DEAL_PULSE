import { loadTechLeadConfig, parseTechLeadConfig, UsersWithPlaceholders } from './placeholder-tech-leads';
import { MockUsersClient } from './users.client';

describe('placeholder Tech Leads', () => {
  const placeholders = [{ id: 9001, name: 'Tech Lead – UPI' }];

  it('finds a placeholder by id, with only the Tech Lead role', async () => {
    const users = new UsersWithPlaceholders(new MockUsersClient(), placeholders);
    expect(await users.getUser('9001')).toEqual({ id: '9001', name: 'Tech Lead – UPI', active: true, roles: ['TECH_LEAD'] });
  });

  it('asks the real lookup for everyone else', async () => {
    const users = new UsersWithPlaceholders(new MockUsersClient(), placeholders);
    expect((await users.getUser(1))?.name).toBe('Sales User');
    expect(await users.getUser(9999)).toBeNull();
  });

  it('the committed file names a lead for every product, and each placeholder is used', () => {
    const config = loadTechLeadConfig('apps/assignment-service/config/tech-leads.json');
    expect(Object.keys(config.productTechLeads)).toHaveLength(10);
    expect(new Set(config.placeholders.map((p) => p.id)).size).toBe(config.placeholders.length);
  });

  it('has no placeholders without a file, and refuses a broken one', () => {
    expect(loadTechLeadConfig('no-such-file.json').placeholders).toEqual([]);
    expect(() => parseTechLeadConfig({ placeholders: [{ id: 'x', name: 'A' }] })).toThrow(/placeholder/);
    expect(() => parseTechLeadConfig({ productTechLeads: { UPI: 'someone' } })).toThrow(/user id/);
  });
});
