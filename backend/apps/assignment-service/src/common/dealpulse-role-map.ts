/**
 * Maps Auth Service business roles to assignment-service authorization checks.
 * NPST business groups: Sales, P&L Head, Pre-Sales/Solution (one team — not a separate "Solution Manager" role).
 */
export const AUTH_ROLE_PRESALES_SOLUTION = 'presales';

const PRESALES_ALIASES = new Set(['presales', 'presales_solution', 'solution']);

/** Expand auth roles for requireRole / presalesUser checks (does not change Auth Service storage). */
export function expandAuthRolesForAssignment(roles: string[]): string[] {
  const expanded = new Set<string>();
  const lower = roles.map((r) => String(r).toLowerCase());

  for (const r of roles) {
    expanded.add(String(r).toUpperCase());
  }

  if (lower.some((r) => PRESALES_ALIASES.has(r))) {
    expanded.add('PRESALES');
    /** Same business team as Pre-Sales/Solution — backs approve/accept handoff APIs. */
    expanded.add('SOLUTION_MANAGER');
  }
  if (lower.includes('sales')) expanded.add('SALES');
  if (lower.includes('sales_head')) expanded.add('SALES_HEAD');
  if (lower.includes('pl_head')) expanded.add('PL_HEAD');
  if (lower.includes('admin')) expanded.add('ADMIN');

  return Array.from(expanded);
}

export function assignmentRoleSatisfied(userRoles: string[], requiredRole: string): boolean {
  const expanded = expandAuthRolesForAssignment(userRoles);
  const want = requiredRole.toUpperCase();
  return expanded.some((r) => r.toUpperCase() === want);
}