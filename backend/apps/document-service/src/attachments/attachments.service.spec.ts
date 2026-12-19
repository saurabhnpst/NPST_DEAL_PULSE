import { ConflictException, NotFoundException } from '@nestjs/common';
import { IsNull } from 'typeorm';

import { AttachmentsService } from './attachments.service';

const DOC = 'bbbb0001-0000-4000-8000-000000000001';

describe('AttachmentsService (soft-ended links)', () => {
  const documents = { findOne: jest.fn() };
  const attachments = {
    findOne: jest.fn(),
    find: jest.fn(),
    create: jest.fn((value: object) => value),
    save: jest.fn(async (value: object) => ({ id: 'a-new', ...value })),
    update: jest.fn(),
  };
  const service = new AttachmentsService(documents as never, attachments as never);

  beforeEach(() => {
    jest.clearAllMocks();
    documents.findOne.mockResolvedValue({ id: DOC });
  });

  it('only an active link blocks re-attaching (ended links are history)', async () => {
    attachments.findOne.mockResolvedValue(null);
    await service.attach(DOC, { entityType: 'LEAD', entityId: 'l1', relationshipType: 'RFP' });
    expect(attachments.findOne).toHaveBeenCalledWith({
      where: { documentId: DOC, entityType: 'LEAD', entityId: 'l1', relationshipType: 'RFP', endedAt: IsNull() },
    });
    expect(attachments.save).toHaveBeenCalled();
  });

  it('an active duplicate link is a 409', async () => {
    attachments.findOne.mockResolvedValue({ id: 'a1' });
    await expect(service.attach(DOC, { entityType: 'LEAD', entityId: 'l1' })).rejects.toBeInstanceOf(ConflictException);
  });

  it('detach ends the link instead of deleting it, recording who and why', async () => {
    attachments.findOne.mockResolvedValue({ id: 'a1', documentId: DOC, endedAt: null });
    await service.detach(DOC, 'a1', { endedBy: ' 7 ', reason: 'WRONG_LEAD' });
    expect(attachments.update).toHaveBeenCalledWith('a1', {
      endedAt: expect.any(Date),
      endedBy: '7',
      endReason: 'WRONG_LEAD',
    });
  });

  it('detach defaults the reason and leaves an already-ended link untouched', async () => {
    attachments.findOne.mockResolvedValueOnce({ id: 'a1', documentId: DOC, endedAt: null });
    await service.detach(DOC, 'a1');
    expect(attachments.update).toHaveBeenCalledWith('a1', expect.objectContaining({ endedBy: null, endReason: 'MANUALLY_DETACHED' }));

    attachments.update.mockClear();
    attachments.findOne.mockResolvedValueOnce({ id: 'a1', documentId: DOC, endedAt: new Date() });
    await service.detach(DOC, 'a1');
    expect(attachments.update).not.toHaveBeenCalled();
  });

  it('detach of an unknown link is a 404', async () => {
    attachments.findOne.mockResolvedValue(null);
    await expect(service.detach(DOC, 'missing')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('ends only the active links of the entity, filtered by document and relationship', async () => {
    attachments.update.mockResolvedValue({ affected: 2 });
    const result = await service.endLinksForEntity(
      { entityType: 'LEAD', entityId: 'l1', documentId: DOC, relationshipType: 'RFP', reason: 'RFP_MOVED_TO_OTHER_LEAD' },
      '7',
    );
    expect(attachments.update).toHaveBeenCalledWith(
      { entityType: 'LEAD', entityId: 'l1', endedAt: IsNull(), documentId: DOC, relationshipType: 'RFP' },
      expect.objectContaining({ endedBy: '7', endReason: 'RFP_MOVED_TO_OTHER_LEAD' }),
    );
    expect(result).toEqual({ entityType: 'LEAD', entityId: 'l1', endedCount: 2 });
  });

  it('ending links again is a no-op (0 ended)', async () => {
    attachments.update.mockResolvedValue({ affected: 0 });
    const result = await service.endLinksForEntity({ entityType: 'RFP', entityId: 'r1', reason: 'RFP_DELETED' });
    expect(result.endedCount).toBe(0);
  });

  it('lists active links by default and all links with includeEnded', async () => {
    attachments.find.mockResolvedValue([]);
    await service.listDocumentAttachments(DOC);
    expect(attachments.find).toHaveBeenLastCalledWith(expect.objectContaining({ where: { documentId: DOC, endedAt: IsNull() } }));
    await service.listDocumentAttachments(DOC, true);
    expect(attachments.find).toHaveBeenLastCalledWith(expect.objectContaining({ where: { documentId: DOC } }));
  });
});
