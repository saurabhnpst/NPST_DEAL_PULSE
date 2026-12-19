import { BadRequestException, ConflictException } from '@nestjs/common';
import { CommercialLineJson } from '../entities/opportunity.entity';
import { OpportunityCommercialsService } from './opportunity-commercials.service';

const line = (id: string, ...p: number[]): CommercialLineJson => ({ id, t: `Item ${id}`, q: 1, p });

function setup(stored: CommercialLineJson[]) {
  const row = { id: '1', currentCommercialLines: stored };
  const repo = { findOneOrFail: jest.fn().mockResolvedValue(row), save: jest.fn() };
  const dataSource = {
    transaction: (run: (m: unknown) => Promise<void>) => run({ getRepository: () => repo }),
  };
  const svc = new OpportunityCommercialsService(
    { find: jest.fn().mockResolvedValue([]) } as never,
    dataSource as never,
    { findEntity: jest.fn().mockResolvedValue(row) } as never,
    {} as never,
  );
  return { svc, repo, row };
}

describe('OpportunityCommercialsService.update', () => {
  it('edits the last price, adds a version column and adds a line', async () => {
    const { svc, repo, row } = setup([line('a', 100, 90)]);
    const next = [line('a', 100, 80, 80), line('b', 0, 0, 5)];
    await svc.update('1', { lines: next });
    expect(repo.save).toHaveBeenCalled();
    expect(row.currentCommercialLines).toEqual(next);
  });

  it.each([
    ['an empty list', []],
    ['a missing line', [line('b', 1, 1)]],
    ['a changed earlier price', [line('a', 99, 90)]],
    ['a dropped version', [line('a', 100)]],
  ])('refuses %s instead of overwriting stored commercials', async (_name, next) => {
    const { svc, repo } = setup([line('a', 100, 90)]);
    await expect(svc.update('1', { lines: next })).rejects.toThrow(ConflictException);
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('still rejects lines with different numbers of price columns', async () => {
    const { svc } = setup([]);
    await expect(svc.update('1', { lines: [line('a', 1), line('b', 1, 2)] })).rejects.toThrow(BadRequestException);
  });

  it('leaves the lines alone when only the terms change', async () => {
    const { svc, row } = setup([line('a', 100)]);
    await svc.update('1', { amcTerm: '5 years' });
    expect(row).toMatchObject({ amcTerm: '5 years', currentCommercialLines: [line('a', 100)] });
  });
});
