import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { CreateLeadDto } from './create-lead.dto';
import { FIRST_NAME_REQUIRED_MESSAGE, FIRST_NAME_TOO_LONG_MESSAGE } from './first-name';
import { UpdateLeadDto } from './update-lead.dto';

async function firstNameErrors<T extends object>(cls: new () => T, body: object): Promise<string[]> {
  const errors = await validate(plainToInstance(cls, body));
  return errors
    .filter((e) => e.property === 'firstName')
    .flatMap((e) => Object.values(e.constraints ?? {}));
}

describe('First Name is the mandatory lead name', () => {
  it.each([{}, { firstName: '' }, { firstName: '   ' }, { firstName: null }])(
    'create rejects %p',
    async (body) => {
      expect(await firstNameErrors(CreateLeadDto, { lastName: 'Rao', ...body })).toEqual([
        FIRST_NAME_REQUIRED_MESSAGE,
      ]);
    },
  );

  it('a too-long first name gets only the length message', async () => {
    expect(await firstNameErrors(CreateLeadDto, { firstName: 'A'.repeat(41) })).toEqual([
      FIRST_NAME_TOO_LONG_MESSAGE,
    ]);
  });

  it('create accepts a first name without a last name, trimmed', async () => {
    const dto = plainToInstance(CreateLeadDto, { firstName: '  Asha ' });
    expect(await validate(dto)).toEqual([]);
    expect(dto.firstName).toBe('Asha');
  });

  it('update may leave the first name out', async () => {
    expect(await firstNameErrors(UpdateLeadDto, { company: 'Acme' })).toEqual([]);
  });

  it.each([{ firstName: '' }, { firstName: '  ' }, { firstName: null }])(
    'update cannot blank it: %p',
    async (body) => {
      expect(await firstNameErrors(UpdateLeadDto, body)).toContain(FIRST_NAME_REQUIRED_MESSAGE);
    },
  );
});
