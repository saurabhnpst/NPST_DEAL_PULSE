import { QueryRunner } from 'typeorm';
import { ComplianceTimestampsToIst1796200000000 } from './migrations/1796200000000-ComplianceTimestampsToIst';

describe('ComplianceTimestampsToIst migration', () => {
  const run = async (offsetMinutes: unknown, direction: 'up' | 'down' = 'up') => {
    const query = jest.fn(async (sql: string, _params?: number[]) => (sql.startsWith('SELECT') ? [{ offsetMinutes }] : undefined));
    await new ComplianceTimestampsToIst1796200000000()[direction]({ query } as unknown as QueryRunner);
    return query.mock.calls.filter(([sql]) => !sql.startsWith('SELECT'));
  };

  it('changes nothing when the database already runs in IST', async () => {
    expect(await run('330')).toHaveLength(0);
    expect(await run('330', 'down')).toHaveLength(0);
  });

  it('adds 5 h 30 min to created_at and updated_at on a UTC server, in all 8 tables', async () => {
    const updates = await run('0');
    expect(updates).toHaveLength(8);
    for (const [sql, params] of updates) {
      expect(sql).toMatch(/^UPDATE `compliance_\w+` SET `created_at` = .*`updated_at` = /);
      expect(params).toEqual([330, 330]);
    }
  });

  it('only ever updates those two columns: no schema change', async () => {
    const sql = (await run('0')).map(([s]) => s).join(' ');
    expect(sql).not.toMatch(/ALTER|DROP|CREATE|DELETE|submitted_at|signed_off_at|started_at|completed_at/);
  });

  it('down reverses the shift', async () => {
    expect((await run('0', 'down'))[0][1]).toEqual([-330, -330]);
  });

  it('stops if the time zone cannot be read', async () => {
    await expect(run(undefined)).rejects.toThrow(/time zone/);
  });
});
