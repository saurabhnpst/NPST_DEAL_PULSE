// CXO demo configuration — role titles only; no individual identities.
import { CXO_DEMO_ROLES, CXO_ROLE_META } from './mock/mockRoles.js';
import { cxoProductMapping } from './mock/cxoProductMapping.js';
import { CXO_ROLE_PERMISSIONS } from './mock/mockPermissions.js';

export const CXO_ROLES = CXO_DEMO_ROLES;

export const ROLE_PERMISSIONS = CXO_ROLE_PERMISSIONS;

export const ROLE_META = Object.fromEntries(
  CXO_DEMO_ROLES.map((key) => [
    key,
    {
      ...CXO_ROLE_META[key],
      executive: false,
      dashboardKey: key.toLowerCase(),
    },
  ])
);

/** @deprecated Use cxoProductMapping — kept for legacy imports */
export const PRODUCT_CXO_MAP = (() => {
  const map = {};
  for (const [role, products] of Object.entries(cxoProductMapping)) {
    for (const product of products) {
      if (!map[product]) map[product] = [];
      if (!map[product].includes(role)) map[product].push(role);
    }
  }
  return map;
})();

export const EXECUTIVE_NAV = [
  { path: '/executive', label: 'Dashboard', end: true },
  { path: '/executive/products', label: 'Products', end: false },
];

/** Role label only — no personal names in CXO demo chrome. */
export const DEMO_USERS = Object.fromEntries(
  CXO_DEMO_ROLES.map((role) => [
    role,
    { name: role, initials: role, title: CXO_ROLE_META[role]?.label || role },
  ])
);