import { ForbiddenException, UnauthorizedException } from '@nestjs/common';

import type { InternalIdentity } from '../../../../libs/common/src/auth/internal-identity';

/** A link that files a document as an RFP: on an RFP, or typed "RFP" / "RFP corrigendum" on a lead or deal. */
export function isRfpLink(link: { entityType: string; relationshipType?: string | null }): boolean {
  return link.entityType.toUpperCase() === 'RFP' || /^RFP(\W|_|$)/i.test((link.relationshipType ?? '').trim());
}

/**
 * RFP files are uploaded by Sales only (decided 2026-12-19). Uploading itself is generic, so the rule
 * applies where a file becomes an RFP document or an RFP document gets a new version.
 * Other DealPulse services check their own callers.
 */
export function assertMayUploadRfp(identity: InternalIdentity | undefined): void {
  if (!identity) throw new UnauthorizedException('Sign in to continue');
  if (identity.kind === 'service') return;
  if (!(identity.roles ?? []).some((r) => r.toLowerCase() === 'sales')) {
    throw new ForbiddenException('Only Sales can upload RFP documents');
  }
}
