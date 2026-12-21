import type { InternalIdentity } from './internal-identity';

const hasRole = (identity: InternalIdentity, role: string): boolean =>
  (identity.roles ?? []).some((r) => r.toLowerCase() === role);

/**
 * The Sales user who owns a record, or an admin (decided 2026-12-19: lead edits and unlinking files).
 * A record without an owner is open to admins only.
 */
export function isOwningSalesOrAdmin(identity: InternalIdentity, ownerId: string | number | null | undefined): boolean {
  if (hasRole(identity, 'admin')) return true;
  const owner = ownerId == null ? '' : String(ownerId).trim();
  return hasRole(identity, 'sales') && owner !== '' && identity.sub === owner;
}
