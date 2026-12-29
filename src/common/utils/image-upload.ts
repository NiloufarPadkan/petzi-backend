import { BadRequestException } from '@nestjs/common';
import type { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';
import { memoryStorage } from 'multer';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { hasExpectedFileSignature } from './file-signature.js';

const IMAGE_MIME_EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

/** Images plus PDF, for medical record attachments. */
const ATTACHMENT_MIME_EXTENSIONS: Record<string, string> = {
  ...IMAGE_MIME_EXTENSIONS,
  'application/pdf': '.pdf',
};

/** Multer options for one image or PDF kept in memory until it is verified. */
export function attachmentUploadOptions(maxBytes: number): MulterOptions {
  return {
    storage: memoryStorage(),
    limits: { fileSize: maxBytes },
    fileFilter: (_req, file, cb) => {
      if (!ATTACHMENT_MIME_EXTENSIONS[file.mimetype]) {
        cb(
          new BadRequestException(
            'فقط تصاویر JPG، PNG، WEBP و فایل PDF مجاز هستند',
          ),
          false,
        );
        return;
      }
      cb(null, true);
    },
  };
}

/** Multer options for one image kept in memory until it is verified. */
export function imageUploadOptions(maxBytes: number): MulterOptions {
  return {
    storage: memoryStorage(),
    limits: { fileSize: maxBytes },
    fileFilter: (_req, file, cb) => {
      if (!IMAGE_MIME_EXTENSIONS[file.mimetype]) {
        cb(
          new BadRequestException('فقط تصاویر JPG، PNG و WEBP مجاز هستند'),
          false,
        );
        return;
      }
      cb(null, true);
    },
  };
}

/**
 * Verifies the file really is an image, stores it under `uploads/<directory>`
 * and returns its public URL.
 */
export async function saveImage(
  file: Express.Multer.File | undefined,
  directory: string,
): Promise<string> {
  return save(file, directory, IMAGE_MIME_EXTENSIONS);
}

/** Like `saveImage`, and a PDF is accepted too. */
export function saveAttachment(
  file: Express.Multer.File | undefined,
  directory: string,
): Promise<string> {
  return save(file, directory, ATTACHMENT_MIME_EXTENSIONS);
}

async function save(
  file: Express.Multer.File | undefined,
  directory: string,
  extensions: Record<string, string>,
): Promise<string> {
  if (!file) {
    throw new BadRequestException('فایل تصویر ارسال نشد');
  }
  if (
    !extensions[file.mimetype] ||
    !hasExpectedFileSignature(file.buffer, file.mimetype)
  ) {
    throw new BadRequestException('محتوای فایل تصویر معتبر نیست');
  }

  const filename = `${randomUUID()}${extensions[file.mimetype]}`;
  const target = join(process.cwd(), 'uploads', directory);
  await mkdir(target, { recursive: true });
  await writeFile(join(target, filename), file.buffer);
  return `/uploads/${directory}/${filename}`;
}
