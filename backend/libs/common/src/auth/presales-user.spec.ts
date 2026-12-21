import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { requirePresalesUser } from './presales-user';

describe('requirePresalesUser', () => {
  const realFetch = global.fetch;
  const saved = { url: process.env.AUTH_SERVICE_URL, secret: process.env.INTERNAL_AUTH_SECRET };
  const answer = (status: number, body: unknown) => {
    global.fetch = jest.fn(async () => ({ status, ok: status < 300, json: async () => body })) as never;
  };

  beforeEach(() => {
    process.env.AUTH_SERVICE_URL = 'http://auth.local';
    process.env.INTERNAL_AUTH_SECRET = 'x'.repeat(40);
  });
  afterAll(() => {
    global.fetch = realFetch;
    for (const [key, value] of [['AUTH_SERVICE_URL', saved.url], ['INTERNAL_AUTH_SECRET', saved.secret]] as const) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  it('returns an active Pre-Sales person', async () => {
    answer(200, { id: '3', name: 'Pre-Sales person', active: true, roles: ['presales'] });
    await expect(requirePresalesUser('test', 3)).resolves.toEqual({ id: '3', name: 'Pre-Sales person' });
  });

  it('refuses another role, an inactive person and an unknown id', async () => {
    answer(200, { id: '1', name: 'A', active: true, roles: ['sales'] });
    await expect(requirePresalesUser('test', 1)).rejects.toBeInstanceOf(BadRequestException);
    answer(200, { id: '3', name: 'A', active: false, roles: ['presales'] });
    await expect(requirePresalesUser('test', 3)).rejects.toBeInstanceOf(BadRequestException);
    answer(404, {});
    await expect(requirePresalesUser('test', 77)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('never assumes the person is fine when the Auth Service cannot answer', async () => {
    answer(500, {});
    await expect(requirePresalesUser('test', 3)).rejects.toBeInstanceOf(ServiceUnavailableException);
    global.fetch = jest.fn().mockRejectedValue(new Error('down')) as never;
    await expect(requirePresalesUser('test', 3)).rejects.toBeInstanceOf(ServiceUnavailableException);
    delete process.env.AUTH_SERVICE_URL;
    await expect(requirePresalesUser('test', 3)).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
