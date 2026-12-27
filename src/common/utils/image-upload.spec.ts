import { rm } from 'node:fs/promises';
import { saveAttachment, saveImage } from './image-upload.js';
import { removeUploadUrls } from './upload-cleanup.js';

const file = (mimetype: string, text: string) =>
  ({ mimetype, buffer: Buffer.from(text) }) as Express.Multer.File;

describe('record attachments', () => {
  const directory = 'spec-attachments';
  afterAll(() => rm(`uploads/${directory}`, { recursive: true, force: true }));

  it('accepts a PDF, which a photo upload does not', async () => {
    const pdf = file('application/pdf', '%PDF-1.4\n%%EOF\n');
    const url = await saveAttachment(pdf, directory);
    expect(url).toMatch(/^\/uploads\/spec-attachments\/[\w-]+\.pdf$/);
    await removeUploadUrls([url]);
    await expect(saveImage(pdf, directory)).rejects.toThrow();
  });

  it('refuses a PDF name on other content', async () => {
    await expect(
      saveAttachment(file('application/pdf', 'hello'), directory),
    ).rejects.toThrow();
  });
});
