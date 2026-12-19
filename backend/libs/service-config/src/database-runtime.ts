import { existsSync } from 'fs';
import { join, resolve } from 'path';
import { buildMysqlSslFromEnv, isMysqlTlsEnabled } from './mysql-ssl';

function findBackendRoot(fromDir: string): string {
  let current = resolve(fromDir);
  while (true) {
    if (existsSync(join(current, 'package.json')) && existsSync(join(current, 'apps'))) {
      return current;
    }
    const parent = resolve(current, '..');
    if (parent === current) throw new Error('Backend root not found');
    current = parent;
  }
}

/** One database per service. */
export const DATABASE_BY_SERVICE = {
  assignment: 'assignment_db',
  rfp: 'rfp_db',
  lead: 'lead_db',
  opportunity: 'opportunity_db',
  approval: 'approval_db',
  document: 'document_db',
} as const;

export type DatabaseServiceKey = keyof typeof DATABASE_BY_SERVICE;

function resolveDbUser(service: DatabaseServiceKey): string {
  switch (service) {
    case 'assignment':
      return (process.env.ASSIGNMENT_DB_USER || process.env.DB_USER || '').trim();
    case 'opportunity':
      return (process.env.OPPORTUNITY_DB_USER || process.env.DB_USER || '').trim();
    case 'approval':
      return (process.env.APPROVAL_DB_USER || process.env.DB_USER || '').trim();
    default:
      return (process.env.DB_USER || '').trim();
  }
}

/** Effective database name for a service (matches TypeORM loaders). */
export function resolveServiceDatabaseName(service: DatabaseServiceKey): string {
  switch (service) {
    case 'assignment':
      return (process.env.ASSIGNMENT_DB_NAME || 'assignment_db').trim();
    case 'opportunity':
      return (process.env.OPPORTUNITY_DB_NAME || process.env.DB_NAME || 'opportunity_db').trim();
    case 'approval':
      return (process.env.APPROVAL_DB_NAME || process.env.DB_NAME || 'approval_db').trim();
    default:
      return (process.env.DB_NAME || DATABASE_BY_SERVICE[service]).trim();
  }
}

function assertMigrationsDisabled(service: DatabaseServiceKey): void {
  const flags: Record<DatabaseServiceKey, string | undefined> = {
    assignment: process.env.ASSIGNMENT_DB_MIGRATE,
    opportunity: process.env.OPPORTUNITY_DB_MIGRATE,
    approval: process.env.APPROVAL_DB_MIGRATE,
    rfp: process.env.RFP_DB_MIGRATE,
    lead: process.env.LEAD_DB_MIGRATE,
    document: process.env.DOCUMENT_DB_MIGRATE,
  };
  const flag = flags[service];
  if (flag === 'true') {
    throw new Error(
      `${service}-service: automatic migrations are enabled (${service} DB_MIGRATE=true). Set it to false and run migrations from the command line.`,
    );
  }
}

function assertTls(serviceLabel: string): void {
  if (!isMysqlTlsEnabled(process.env)) {
    return;
  }
  const mode = (process.env.DB_SSL_MODE || '').trim().toUpperCase();
  if (mode === 'VERIFY_CA' || mode === 'VERIFY_IDENTITY') {
    const ca = process.env.DB_SSL_CA?.trim();
    if (!ca) {
      throw new Error(`${serviceLabel}: DB_SSL_CA is required when DB_SSL_MODE=${mode}`);
    }
  }
  const root = findBackendRoot(process.cwd());
  buildMysqlSslFromEnv(root, process.env);
}

function assertPasswordNotPlaceholder(serviceLabel: string): void {
  const pw = (process.env.ASSIGNMENT_DB_PASSWORD || process.env.DB_PASSWORD || '').trim();
  if (pw !== 'change_me' && pw.length > 0) return;
  if (process.env.NODE_ENV === 'test') return;
  throw new Error(
    `${serviceLabel}: DB_PASSWORD is missing or still the template placeholder. ` +
      'Set the local MySQL password in the service .env (do not commit it).',
  );
}

/**
 * Checks the database settings before a service starts: its own database, a user, a real password,
 * no automatic migrations, and a CA file when TLS is on.
 */
export function assertDatabaseRuntime(service: DatabaseServiceKey): void {
  const label = `${service}-service`;
  const expected = DATABASE_BY_SERVICE[service];
  const database = resolveServiceDatabaseName(service);
  if (database !== expected) {
    throw new Error(`${label}: database must be "${expected}" but resolved "${database}"`);
  }
  if (!resolveDbUser(service)) {
    throw new Error(`${label}: DB_USER (or service-specific override) is required`);
  }
  assertPasswordNotPlaceholder(label);
  assertMigrationsDisabled(service);
  assertTls(label);
}
