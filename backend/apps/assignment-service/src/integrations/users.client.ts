import { callService } from './http-call';
import { AUTH_ROLE_PRESALES_SOLUTION, expandAuthRolesForAssignment } from '../common/dealpulse-role-map';

/**
 * Users / roles from the Auth Service.
 * Real:  AUTH_SERVICE_URL set → GET {AUTH_SERVICE_URL}/api/v1/users/:id
 * Mock:  otherwise → the demo users below (same people as the frontend demo).
 */

export const ROLES = {
  SALES: 'SALES',
  SALES_HEAD: 'SALES_HEAD',
  PL_HEAD: 'PL_HEAD',
  /** Pre-Sales Manager; approves technical assignments. */
  SOLUTION_MANAGER: 'SOLUTION_MANAGER',
  PRESALES: 'PRESALES',
  TECH_LEAD: 'TECH_LEAD',
  /** Maintains master data such as the product catalogue (Auth Service role `admin`). */
  ADMIN: 'ADMIN',
} as const;

export type ServiceUser = {
  id: string;
  name: string;
  active: boolean;
  roles: string[];
};

/** The contract the rest of the service uses. */
export abstract class UsersClient {
  abstract readonly mode: 'mock' | 'real';
  /** null when the user doesn't exist. */
  abstract getUser(userId: string | number): Promise<ServiceUser | null>;
}

/**
 * Demo users when Auth Service user lookup is not wired.
 * Ids 1–3 align with auth-service `AUTH_LOCAL_USERS` (sales, pl_head, presales).
 * 4+ are additional demo Sales / Pre-Sales personas; 7–9 are demo Tech Leads.
 */
export const MOCK_USERS: ServiceUser[] = [
  { id: '1', name: 'Sales User', active: true, roles: [ROLES.SALES] },
  { id: '2', name: 'P&L Head User', active: true, roles: [ROLES.PL_HEAD] },
  /** Matches auth-service local `solution@…` (userId 3, role presales). */
  { id: '3', name: 'Pre-Sales User', active: true, roles: [AUTH_ROLE_PRESALES_SOLUTION] },
  { id: '4', name: 'Meera D.', active: true, roles: [ROLES.SALES] },
  { id: '5', name: 'Vikram N.', active: true, roles: [AUTH_ROLE_PRESALES_SOLUTION] },
  { id: '6', name: 'Sneha G.', active: true, roles: [AUTH_ROLE_PRESALES_SOLUTION, ROLES.TECH_LEAD] },
  { id: '7', name: 'Demo Tech Lead (UPI)', active: true, roles: [ROLES.TECH_LEAD] },
  { id: '8', name: 'Demo Tech Lead (BBPS)', active: true, roles: [ROLES.TECH_LEAD] },
  { id: '9', name: 'Demo Tech Lead (inactive)', active: false, roles: [ROLES.TECH_LEAD] },
  /** Same id as the Auth Service local `admin` user. */
  { id: '99', name: 'Demo Admin', active: true, roles: [ROLES.ADMIN] },
];

export class MockUsersClient extends UsersClient {
  readonly mode = 'mock' as const;

  async getUser(userId: string | number): Promise<ServiceUser | null> {
    const raw = MOCK_USERS.find((u) => u.id === String(userId)) ?? null;
    if (!raw) return null;
    return { ...raw, roles: expandAuthRolesForAssignment(raw.roles) };
  }
}

export class HttpUsersClient extends UsersClient {
  readonly mode = 'real' as const;

  constructor(private readonly baseUrl: string) {
    super();
  }

  async getUser(userId: string | number): Promise<ServiceUser | null> {
    // Field names are a best guess until the Auth team publishes its contract; adjust here only.
    const u = await callService<{
      id: string | number;
      name?: string;
      fullName?: string;
      active?: boolean;
      isActive?: boolean;
      roles?: string[];
    }>('Auth Service', this.baseUrl, `/api/v1/users/${userId}`);
    if (!u) return null;
    return {
      id: String(u.id),
      name: u.name ?? u.fullName ?? `User ${u.id}`,
      active: (u.active ?? u.isActive) !== false,
      roles: expandAuthRolesForAssignment(u.roles ?? []),
    };
  }
}
