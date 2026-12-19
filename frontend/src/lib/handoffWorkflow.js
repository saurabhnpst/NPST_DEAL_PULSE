import { canActOnHandoffsAsManager, hasAuthRole } from './assignmentRoles.js';

export const HANDOFF_STATUS = {
  REQUESTED: 'REQUESTED',
  ACCEPTED: 'ACCEPTED',
  RETURNED: 'RETURNED',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
};

/**
 * Actions allowed by Assignment Service transitions (no invented states).
 * @param {Record<string, unknown>} handoff
 * @param {{ profile?: { id?: string, roles?: string[] } | null }} context
 */
export function availableHandoffActions(handoff, context = {}) {
  const { profile } = context;
  const status = String(handoff?.status || '');
  const sm = canActOnHandoffsAsManager(profile);
  const isSales = hasAuthRole(profile, 'sales') || hasAuthRole(profile, 'sales_head');
  const isRequester =
    profile?.id != null &&
    handoff?.requestedByUserId != null &&
    String(profile.id) === String(handoff.requestedByUserId);

  const actions = [];
  if (status === HANDOFF_STATUS.REQUESTED && sm) {
    actions.push('accept', 'return');
  }
  if (status === HANDOFF_STATUS.RETURNED && (isSales || isRequester)) {
    actions.push('resubmit');
  }
  return actions;
}

/** Sales may ask for Pre-Sales support while no handoff is still waiting on either team. */
export function canRequestHandoff(handoffs, { profile } = {}) {
  const isSales = hasAuthRole(profile, 'sales') || hasAuthRole(profile, 'sales_head');
  const open = [HANDOFF_STATUS.REQUESTED, HANDOFF_STATUS.RETURNED];
  return isSales && !(handoffs || []).some((h) => open.includes(h.status));
}

/**
 * Client-side validation matching backend DTOs before API calls.
 * @returns {{ ok: true } | { ok: false, message: string }}
 */
export function validateHandoffAction(action, payload) {
  switch (action) {
    case 'accept':
      return { ok: true }; // the person is the one Sales named
    case 'return': {
      const note = String(payload?.note ?? '').trim();
      if (!note) return { ok: false, message: 'A return reason is required.' };
      if (note.length > 2000) return { ok: false, message: 'Return reason is too long (max 2000 characters).' };
      return { ok: true };
    }
    case 'request': {
      const title = String(payload?.title ?? '').trim();
      if (!title) return { ok: false, message: 'A title is required to request Pre-Sales support.' };
      if (title.length > 255) return { ok: false, message: 'Title is too long (max 255 characters).' };
      if (!payload?.assigneeUserId) return { ok: false, message: 'Choose the Pre-Sales person for this request.' };
      return { ok: true };
    }
    case 'resubmit':
      return { ok: true };
    default:
      return { ok: false, message: 'This action is not available.' };
  }
}

export function handoffStatusTone(status) {
  if (status === HANDOFF_STATUS.ACCEPTED || status === HANDOFF_STATUS.COMPLETED) return 'green';
  if (status === HANDOFF_STATUS.RETURNED || status === HANDOFF_STATUS.CANCELLED) return 'red';
  return 'amber';
}