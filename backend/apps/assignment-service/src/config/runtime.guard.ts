import { assertDatabaseRuntime } from '../../../../libs/service-config/src/database-runtime';

const INTEGRATION_URLS = [
  'RFP_SERVICE_URL',
  'OPPORTUNITY_SERVICE_URL',
  'AUTH_SERVICE_URL',
] as const;

/** Startup checks: database settings and real inter-service URLs (no mock RFP client). */
export function assertAssignmentRuntime(): void {
  assertDatabaseRuntime('assignment');

  const missing = INTEGRATION_URLS.filter((k) => !(process.env[k] || '').trim());
  if (missing.length === 0) return;

  // eslint-disable-next-line no-console
  console.error(
    `assignment-service: set ${missing.join(', ')} (real RFP/opportunity/auth clients).`,
  );
  process.exit(1);
}