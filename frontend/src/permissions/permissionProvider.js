/**
 * Permission provider interface — swap implementation when backend RBAC is wired.
 * @typedef {object} ExecutivePermissions
 * @property {boolean} viewAll
 * @property {boolean} readOnly
 * @property {boolean} editOpportunity
 * @property {boolean} editCommercial
 * @property {boolean} editTechnical
 * @property {boolean} editProduct
 * @property {boolean} configurePermissions
 */

/** @type {Record<string, ExecutivePermissions>} */
let cache = {};

export function registerPermissionProvider(getPermissionsForRole) {
  return {
    forRole(role) {
      if (!cache[role]) cache[role] = getPermissionsForRole(role);
      return cache[role];
    },
    clearCache() {
      cache = {};
    },
  };
}