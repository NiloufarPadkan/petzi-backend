import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  Res,
  StreamableFile,
  UploadedFile,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import {
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { createReadStream } from 'node:fs';
import { access } from 'node:fs/promises';
import { join } from 'node:path';
import { AdminOnly } from '../../common/decorators/admin-only.decorator.js';
import { fileHasExpectedSignature } from '../../common/utils/file-signature.js';
import {
  imageUploadOptions,
  saveImage,
} from '../../common/utils/image-upload.js';
import { removeUploadUrls } from '../../common/utils/upload-cleanup.js';
import type { AuthenticatedRequest } from '../auth/interfaces/auth.interface.js';
import { AdminPetFileService } from './admin-pet-file.service.js';
import {
  AdminAddDocumentDto,
  AdminAddVaccineDto,
  AdminUpdatePetDto,
  TransferPetOwnerDto,
} from './dto/admin-pet-file.dto.js';
import {
  petDocumentUploadOptions,
  RemoveUploadOnErrorInterceptor,
} from './pet-document-upload.js';

const IMAGE_MAX_BYTES = 5 * 1024 * 1024;
const GALLERY_BATCH = 10;

@ApiTags('Admin Pets')
@AdminOnly()
@ApiParam({ name: 'id', description: 'Pet UUID' })
@Controller('admin/pets/:id')
export class AdminPetFileController {
  constructor(private readonly petFile: AdminPetFileService) {}

  @Get()
  @ApiOperation({ summary: 'The whole file of one pet' })
  @ApiOkResponse({
    description:
      'Pet fields, owner, stats, vaccines, documents, gallery and recent history',
  })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.petFile.findDetail(id);
  }

  @Patch()
  @ApiOperation({ summary: 'Edit the pet (partial), including neutered state' })
  @ApiOkResponse({ description: '{ message, pet }' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminUpdatePetDto,
  ) {
    return this.petFile.update(id, dto);
  }

  @Post('photo')
  @ApiOperation({ summary: 'Upload or replace the photo (JPG/PNG/WEBP, 5MB)' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['photo'],
      properties: { photo: { type: 'string', format: 'binary' } },
    },
  })
  @ApiCreatedResponse({ description: '{ message, photoUrl }' })
  @UseInterceptors(
    FileInterceptor('photo', imageUploadOptions(IMAGE_MAX_BYTES)),
  )
  async uploadPhoto(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    // 404 before anything is written to disk.
    await this.petFile.assertExists(id);
    const photoUrl = await saveImage(file, 'pet-photos');
    try {
      return await this.petFile.setPhoto(id, photoUrl);
    } catch (error) {
      await removeUploadUrls([photoUrl]);
      throw error;
    }
  }

  @Delete('photo')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove the photo' })
  @ApiNoContentResponse()
  removePhoto(@Param('id', ParseUUIDPipe) id: string) {
    return this.petFile.removePhoto(id);
  }

  @Post('gallery')
  @ApiOperation({
    summary: 'Add gallery pictures (JPG/PNG/WEBP, 5MB each, 10 per request)',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['images'],
      properties: {
        images: { type: 'array', items: { type: 'string', format: 'binary' } },
      },
    },
  })
  @ApiCreatedResponse({ description: '{ message, gallery }' })
  @UseInterceptors(
    FilesInterceptor(
      'images',
      GALLERY_BATCH,
      imageUploadOptions(IMAGE_MAX_BYTES),
    ),
  )
  async uploadImages(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFiles() files: Express.Multer.File[] | undefined,
  ) {
    if (!files?.length) {
      throw new BadRequestException('حداقل یک تصویر باید ارسال شود');
    }
    await this.petFile.assertGalleryRoom(id, files.length);
    const urls: string[] = [];
    try {
      // One by one, so a bad file leaves nothing half written behind.
      for (const file of files) {
        urls.push(await saveImage(file, 'pet-gallery'));
      }
      return await this.petFile.addImages(id, urls);
    } catch (error) {
      await removeUploadUrls(urls);
      throw error;
    }
  }

  @Delete('gallery/:imageId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a gallery picture' })
  @ApiNoContentResponse()
  removeImage(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('imageId', ParseUUIDPipe) imageId: string,
  ) {
    return this.petFile.removeImage(id, imageId);
  }

  @Get('vaccines')
  @ApiOperation({ summary: 'Vaccination records, newest first' })
  listVaccines(@Param('id', ParseUUIDPipe) id: string) {
    return this.petFile.listVaccines(id);
  }

  @Post('vaccines')
  @ApiOperation({ summary: 'Add a vaccination record' })
  @ApiCreatedResponse({ description: '{ message, vaccine }' })
  addVaccine(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminAddVaccineDto,
  ) {
    return this.petFile.addVaccine(id, dto);
  }

  @Delete('vaccines/:vaccineId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a vaccination record' })
  @ApiNoContentResponse()
  removeVaccine(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('vaccineId', ParseUUIDPipe) vaccineId: string,
  ) {
    return this.petFile.removeVaccine(id, vaccineId);
  }

  @Get('documents')
  @ApiOperation({ summary: 'Medical documents, newest first' })
  listDocuments(@Param('id', ParseUUIDPipe) id: string) {
    return this.petFile.listDocuments(id);
  }

  @Post('documents')
  @ApiOperation({ summary: 'Upload one medical document (PDF or image, 10MB)' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file', 'type', 'title'],
      properties: {
        file: { type: 'string', format: 'binary' },
        type: { type: 'string' },
        title: { type: 'string' },
        documentDate: { type: 'string', format: 'date' },
        vetId: { type: 'string', format: 'uuid' },
        notes: { type: 'string' },
      },
    },
  })
  @ApiCreatedResponse({ description: '{ message, document }' })
  @UseInterceptors(
    FileInterceptor('file', petDocumentUploadOptions),
    RemoveUploadOnErrorInterceptor,
  )
  async addDocument(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminAddDocumentDto,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    if (!file) throw new BadRequestException('فایل مدرک ارسال نشد');
    if (!(await fileHasExpectedSignature(file.path, file.mimetype))) {
      throw new BadRequestException('محتوای فایل معتبر نیست');
    }
    return this.petFile.addDocument(id, dto, file);
  }

  @Get('documents/:documentId/download')
  @ApiOperation({ summary: 'Download a medical document' })
  @ApiProduces(
    'application/pdf',
    'image/png',
    'image/jpeg',
    'image/gif',
    'image/webp',
  )
  @ApiOkResponse({ description: 'Document file stream' })
  async downloadDocument(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('documentId', ParseUUIDPipe) documentId: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    const document = await this.petFile.getDocument(id, documentId);
    const path = join(process.cwd(), document.fileUrl.replace(/^[/\\]+/, ''));
    try {
      await access(path);
    } catch {
      throw new NotFoundException('فایل روی سرور یافت نشد');
    }
    response.set({
      'Content-Type': document.mimeType,
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(document.originalName)}`,
    });
    return new StreamableFile(createReadStream(path));
  }

  @Delete('documents/:documentId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a medical document' })
  @ApiNoContentResponse()
  removeDocument(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('documentId', ParseUUIDPipe) documentId: string,
  ) {
    return this.petFile.removeDocument(id, documentId);
  }

  @Post('transfer-owner')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Transfer the pet to another pet owner (logged, not undoable)',
    description:
      'Refused (409) while the pet has a pending or confirmed reservation in the future.',
  })
  @ApiOkResponse({ description: '{ message, pet }' })
  transferOwner(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TransferPetOwnerDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.petFile.transferOwner(id, dto, req.user.sub);
  }
}
