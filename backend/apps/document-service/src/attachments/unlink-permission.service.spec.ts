import { ForbiddenException, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { InternalIdentity } from '../../../../libs/common/src/auth/internal-identity';
import { DocumentsController } from '../documents/documents.controller';
import { DocumentsService } from '../documents/documents.service';

import { AttachmentsController } from './attachments.controller';
import { UnlinkPermissionService } from './unlink-permission.service';

const user = (sub: string, role: string) => ({ kind: 'user', sub, roles: [role] }) as InternalIdentity;
const owner = user('1', 'sales');
const LEAD = { entityType: 'LEAD', entityId: 'l1' };

describe('Unlinking a file: the owning Sales user or an admin', () => {
  const realFetch = global.fetch;
  const fetchMock = jest.fn();
  const permission = new UnlinkPermissionService(new ConfigService({}));
  const answers = (status: number, body: unknown) => fetchMock.mockResolvedValue({ status, ok: status < 300, json: async () => body });

  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock as unknown as typeof fetch;
  });
  afterAll(() => { global.fetch = realFetch; });

  it.each([
    ['LEAD', ':3002/api/v1/leads/x1', { ownerId: '1' }],
    ['RFP', ':3004/api/v1/rfps/x1', { ownerId: '1' }],
    ['OPPORTUNITY', ':3003/api/v1/opportunities/x1', { success: true, data: { ownerUserId: '1' } }],
  ])('%s: checks the owner of the linked record', async (entityType, url, body) => {
    answers(200, body);
    const link = { entityType, entityId: 'x1' };
    await expect(permission.assertMayUnlink(owner, link)).resolves.toBeUndefined();
    expect(fetchMock.mock.calls[0][0]).toContain(url);
    await expect(permission.assertMayUnlink(user('4', 'sales'), link)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('admins and other services can; Pre-Sales, the P&L Head and unknown callers cannot', async () => {
    answers(200, { ownerId: '1' });
    await permission.assertMayUnlink(user('99', 'admin'), LEAD);
    await permission.assertMayUnlink({ kind: 'service', svc: 'rfp-service' } as InternalIdentity, LEAD);
    for (const who of [user('1', 'presales'), user('2', 'pl_head')]) {
      await expect(permission.assertMayUnlink(who, LEAD)).rejects.toBeInstanceOf(ForbiddenException);
    }
    await expect(permission.assertMayUnlink(undefined, LEAD)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('refuses when the record has no owner, is gone, or is of another kind', async () => {
    answers(200, { ownerId: null });
    await expect(permission.assertMayUnlink(owner, LEAD)).rejects.toBeInstanceOf(ForbiddenException);
    answers(404, {});
    await expect(permission.assertMayUnlink(owner, LEAD)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(permission.assertMayUnlink(owner, { entityType: 'CONTRACT', entityId: 'c1' })).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('refuses (503) when the owner cannot be checked', async () => {
    fetchMock.mockRejectedValue(new Error('down'));
    await expect(permission.assertMayUnlink(owner, LEAD)).rejects.toBeInstanceOf(ServiceUnavailableException);
    answers(500, {});
    await expect(permission.assertMayUnlink(owner, LEAD)).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('the route ends the link only after the check passes', async () => {
    const service = { getAttachment: jest.fn().mockResolvedValue(LEAD), detach: jest.fn() };
    const controller = new AttachmentsController(service as never, permission);
    answers(200, { ownerId: '1' });
    await expect(controller.detach('d1', 'a1', {}, { headers: {}, dealpulseIdentity: user('4', 'sales') }, '4')).rejects.toBeInstanceOf(ForbiddenException);
    expect(service.detach).not.toHaveBeenCalled();
    await controller.detach('d1', 'a1', { reason: 'WRONG_FILE' }, { headers: {}, dealpulseIdentity: owner }, '1');
    expect(service.detach).toHaveBeenCalledWith('d1', 'a1', { reason: 'WRONG_FILE', endedBy: '1' });
  });
});

describe('Files are never permanently deleted', () => {
  it('the delete route refuses, and no delete code remains behind it', () => {
    expect(() => new DocumentsController({} as never).deleteDocument()).toThrow('Files cannot be deleted');
    expect('deleteDocument' in DocumentsService.prototype).toBe(false);
  });
});
