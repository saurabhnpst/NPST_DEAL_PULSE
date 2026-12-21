import { BadRequestException } from '@nestjs/common';

import { DocumentIngestionService } from './document-ingestion.service';

describe('DocumentIngestionService.validateAndScan', () => {
  const validated = { buffer: Buffer.from('%PDF-1.4'), extension: 'pdf', mimeType: 'application/pdf' };
  const fileValidation = { validate: jest.fn(), assertReadable: jest.fn() };
  const clamav = { scan: jest.fn() };
  const service = new DocumentIngestionService({} as never, {} as never, clamav as never, fileValidation as never, {} as never);
  const file = {} as Express.Multer.File;
  const previous = process.env.CLAMAV_ENABLED;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.CLAMAV_ENABLED = 'true';
    fileValidation.validate.mockResolvedValue(validated);
    fileValidation.assertReadable.mockResolvedValue(undefined);
  });
  afterAll(() => { process.env.CLAMAV_ENABLED = previous; });

  it('reports malware as malware and never opens an infected file', async () => {
    clamav.scan.mockResolvedValue('INFECTED');
    await expect(service.validateAndScan(file)).rejects.toThrow('File rejected: malware detected');
    expect(fileValidation.assertReadable).not.toHaveBeenCalled();
  });

  it('checks readability only after a clean scan', async () => {
    clamav.scan.mockResolvedValue('CLEAN');
    fileValidation.assertReadable.mockRejectedValue(new BadRequestException('File is not a valid or readable PDF'));
    await expect(service.validateAndScan(file)).rejects.toThrow('File is not a valid or readable PDF');
    expect(clamav.scan.mock.invocationCallOrder[0]).toBeLessThan(fileValidation.assertReadable.mock.invocationCallOrder[0]);
  });

  it('still checks readability when scanning is disabled (local dev)', async () => {
    process.env.CLAMAV_ENABLED = 'false';
    await expect(service.validateAndScan(file)).resolves.toBe(validated);
    expect(clamav.scan).not.toHaveBeenCalled();
    expect(fileValidation.assertReadable).toHaveBeenCalledWith(validated);
  });
});
