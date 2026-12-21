/** Configurable CXO → product portfolio mapping (replace with API RBAC later). */
export const cxoProductMapping = {
  CTO: ['UPI', 'IMPS', 'Superapp'],
  CBO: ['MMS', 'TMS', 'RIDP', 'Qynx', 'Evok'],
  CPO: ['BBPS'],
};

export function productsForCxoRole(role) {
  return cxoProductMapping[role] || [];
}