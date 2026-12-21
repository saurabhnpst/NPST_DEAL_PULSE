import { CXO_ROLE_PERMISSIONS } from '../config/mock/mockPermissions.js';
import { registerPermissionProvider } from './permissionProvider.js';

function getPermissionsForRole(role) {
  const base = CXO_ROLE_PERMISSIONS[role];
  if (!base) {
    return {
      viewAll: false,
      readOnly: true,
      editOpportunity: false,
      editCommercial: false,
      editTechnical: false,
      editProduct: false,
      configurePermissions: false,
    };
  }
  return { ...base, readOnly: true };
}

export const mockPermissionProvider = registerPermissionProvider(getPermissionsForRole);