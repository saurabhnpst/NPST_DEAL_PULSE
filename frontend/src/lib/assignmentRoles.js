/**
 * Auth Service business roles: sales, pl_head, presales (Pre-Sales/Solution — one team).
 * Assignment/handoff manager actions use presales only — not a separate Solution Manager group.
 */
export function hasAuthRole(profile, role) {
  const want = String(role || '').toLowerCase();
  return (profile?.roles || []).some((r) => String(r).toLowerCase() === want);
}

/** Pre-Sales / Solution team (synopsis accept, technical assignment, handoff accept/return). */
export function isPresalesSolutionTeam(profile) {
  return hasAuthRole(profile, 'presales');
}

export function canManageTechnicalAssignments(profile) {
  return isPresalesSolutionTeam(profile);
}

export function canActOnHandoffsAsManager(profile) {
  return isPresalesSolutionTeam(profile);
}

/** User directory rows eligible as Solutions owners on handoff accept. */
export function isPresalesSolutionAssignee(user) {
  return hasAuthRole(user, 'presales');
}