import { assertDatabaseRuntime, resolveServiceDatabaseName } from './database-runtime';

describe('database settings at startup', () => {
  const env = process.env;
  const set = (over: NodeJS.ProcessEnv = {}) => {
    process.env = { NODE_ENV: 'development', DB_NAME: 'lead_db', DB_USER: 'dealpulse', DB_PASSWORD: 'secret', DB_SSL_MODE: 'DISABLED', ...over };
  };

  afterEach(() => {
    process.env = env;
  });

  it('accepts the local MySQL settings', () => {
    set();
    expect(() => assertDatabaseRuntime('lead')).not.toThrow();
  });

  it('resolves assignment database from ASSIGNMENT_DB_NAME', () => {
    set({ ASSIGNMENT_DB_NAME: 'assignment_db' });
    expect(resolveServiceDatabaseName('assignment')).toBe('assignment_db');
  });

  it.each([
    ["another service's database", { DB_NAME: 'rfp_db' }, /must be "lead_db"/],
    ['a missing user', { DB_USER: '' }, /DB_USER/],
    ['the placeholder password', { DB_PASSWORD: 'change_me' }, /placeholder/],
    ['automatic migrations', { LEAD_DB_MIGRATE: 'true' }, /automatic migrations/],
    ['TLS without a CA file', { DB_SSL_MODE: 'VERIFY_CA' }, /DB_SSL_CA/],
  ])('refuses %s', (_name, over, message) => {
    set(over);
    expect(() => assertDatabaseRuntime('lead')).toThrow(message);
  });
});
