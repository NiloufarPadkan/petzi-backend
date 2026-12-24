import {
  BadRequestException,
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from '@nestjs/common';
import type { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';
import type { Request } from 'express';
import { diskStorage } from 'multer';
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { catchError, from, mergeMap, type Observable, throwError } from 'rxjs';
import { removeUploadedFiles } from '../../common/utils/upload-cleanup.js';

const documentUploadDirectory = join(process.cwd(), 'uploads', 'pet-documents');
mkdirSync(documentUploadDirectory, { recursive: true });

const DOCUMENT_MIME_EXTENSIONS: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/gif': '.gif',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
};

/** Multer options for pet medical documents, kept outside the public folders. */
export const petDocumentUploadOptions: MulterOptions = {
  storage: diskStorage({
    destination: documentUploadDirectory,
    filename: (_req, file, cb) => {
      cb(null, `${randomUUID()}${DOCUMENT_MIME_EXTENSIONS[file.mimetype]}`);
    },
  }),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!DOCUMENT_MIME_EXTENSIONS[file.mimetype]) {
      cb(new BadRequestException('فرمت فایل مجاز نیست'), false);
      return;
    }
    cb(null, true);
  },
};

/**
 * Deletes the stored file when the request fails, including when the body
 * fields do not validate (the pipe runs after multer has written the file).
 * List it after the file interceptor.
 */
@Injectable()
export class RemoveUploadOnErrorInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<Request>();
    return next
      .handle()
      .pipe(
        catchError((error: unknown) =>
          from(removeUploadedFiles(request.file ? [request.file] : [])).pipe(
            mergeMap(() => throwError(() => error)),
          ),
        ),
      );
  }
}
