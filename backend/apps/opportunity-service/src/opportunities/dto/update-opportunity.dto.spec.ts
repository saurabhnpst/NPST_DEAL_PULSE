import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { UpdateOpportunityDto } from './update-opportunity.dto';

describe('UpdateOpportunityDto', () => {
  const pipe = new ValidationPipe({ whitelist: true, transform: true });
  const parse = (body: unknown): Promise<unknown> => pipe.transform(body, { type: 'body', metatype: UpdateOpportunityDto });
  const messages = async (body: unknown): Promise<string> => {
    const error = await parse(body).then(() => null, (e: unknown) => e);
    expect(error).toBeInstanceOf(BadRequestException);
    return JSON.stringify((error as BadRequestException).getResponse());
  };

  it('refuses a direct stage edit with a message that says what to use', async () => {
    expect(await messages({ name: 'Deal', stage: 'Closed Won' })).toContain('The stage cannot be edited directly');
    expect(await messages({ stage: null })).toContain('The stage cannot be edited directly');
  });

  it.each(['poReceived', 'poDate', 'poValue', 'closedValue'])('refuses a direct %s edit', async (field) => {
    expect(await messages({ [field]: '1' })).toContain('PO receipt cannot be edited directly');
  });

  it('still accepts an ordinary edit', async () => {
    expect(await parse({ name: 'Deal', arr: 10 })).toMatchObject({ name: 'Deal', arr: 10 });
  });
});
