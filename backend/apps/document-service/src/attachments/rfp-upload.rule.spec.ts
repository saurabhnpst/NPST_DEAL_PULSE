import { ForbiddenException, UnauthorizedException } from '@nestjs/common';

import type { InternalIdentity } from '../../../../libs/common/src/auth/internal-identity';
import { VersionsController } from '../versions/versions.controller';

import { AttachmentsController } from './attachments.controller';
import { isRfpLink } from './rfp-upload.rule';

const DOC = 'bbbb0001-0000-4000-8000-000000000001';
const user = (role: string) => ({ headers: {}, dealpulseIdentity: { kind: 'user', sub: '3', roles: [role] } as InternalIdentity });
const service = { headers: {}, dealpulseIdentity: { kind: 'service', svc: 'rfp-service' } as InternalIdentity };

describe('RFP documents are uploaded by Sales only', () => {
  const attachments = { attach: jest.fn(), listDocumentAttachments: jest.fn() };
  const versions = { uploadNewVersion: jest.fn() };
  const attachController = new AttachmentsController(attachments as never, {} as never);
  const versionController = new VersionsController(versions as never, {} as never, attachments as never);
  const onDeal = (relationshipType: string) => ({ entityType: 'OPPORTUNITY', entityId: 'OPP-1', relationshipType });

  beforeEach(() => jest.clearAllMocks());

  it('recognises RFP links, and only those', () => {
    expect(isRfpLink({ entityType: 'RFP' })).toBe(true);
    for (const t of ['RFP', 'rfp corrigendum', ' RFP', 'RFP_AMENDMENT']) expect(isRfpLink(onDeal(t))).toBe(true);
    for (const t of ['Proposal', 'PO', 'Compliance', 'Pre-PO deliverable']) expect(isRfpLink(onDeal(t))).toBe(false);
  });

  it.each(['presales', 'pl_head'])('%s cannot file a document as an RFP or corrigendum', (role) => {
    for (const t of ['RFP', 'RFP corrigendum']) {
      expect(() => attachController.attach(DOC, onDeal(t), user(role))).toThrow(ForbiddenException);
    }
    expect(attachments.attach).not.toHaveBeenCalled();
  });

  it('Sales and other services can; Pre-Sales can still file a proposal', () => {
    attachController.attach(DOC, onDeal('RFP'), user('sales'));
    attachController.attach(DOC, onDeal('RFP'), service);
    attachController.attach(DOC, onDeal('Proposal'), user('presales'));
    expect(attachments.attach).toHaveBeenCalledTimes(3);
  });

  it('refuses an RFP link when the caller is unknown', () => {
    expect(() => attachController.attach(DOC, onDeal('RFP'), { headers: {} })).toThrow(UnauthorizedException);
  });

  it('a new version of an RFP document is Sales only; other documents are not limited', async () => {
    const file = {} as Express.Multer.File;
    attachments.listDocumentAttachments.mockResolvedValue([onDeal('Other'), onDeal('RFP')]);
    await expect(versionController.uploadVersion(DOC, file, user('presales'))).rejects.toBeInstanceOf(ForbiddenException);
    expect(versions.uploadNewVersion).not.toHaveBeenCalled();
    await versionController.uploadVersion(DOC, file, user('sales'));
    attachments.listDocumentAttachments.mockResolvedValue([onDeal('Proposal')]);
    await versionController.uploadVersion(DOC, file, user('presales'));
    expect(versions.uploadNewVersion).toHaveBeenCalledTimes(2);
  });
});
