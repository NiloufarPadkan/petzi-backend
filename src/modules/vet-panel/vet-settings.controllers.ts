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
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBody,
  ApiConsumes,
  ApiNoContentResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import ExcelJS from 'exceljs';
import type { Response } from 'express';
import { diskStorage } from 'multer';
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileHasExpectedSignature } from '../../common/utils/file-signature.js';
import {
  imageUploadOptions,
  saveImage,
} from '../../common/utils/image-upload.js';
import { removeUploadedFiles } from '../../common/utils/upload-cleanup.js';
import {
  DashboardQueryDto,
  ReportRangeDto,
  ReportTransactionsQueryDto,
} from '../clinic-panel/dto/reports.dto.js';
import { sendReservationsXlsx } from '../clinic-panel/reservations-export.js';
import {
  CreateVetClinicServiceDto,
  UpdateVetClinicServiceDto,
} from '../vets/dto/vet-clinic-service.dto.js';
import { SetVetWorkingDayDto } from '../vets/dto/vet-working-hours.dto.js';
import {
  QueryVetReviewsDto,
  ReplyToVetReviewDto,
} from '../vets/dto/vet-review.dto.js';
import { UploadVetDocumentDto } from '../vets/dto/vet-document.dto.js';
import { VetClinicServicesService } from '../vets/vet-clinic-services.service.js';
import { VetDocumentsService } from '../vets/vet-documents.service.js';
import { VetReviewsService } from '../vets/vet-reviews.service.js';
import { VetWorkingHoursService } from '../vets/vet-working-hours.service.js';
import { VetUpdateProfileDto } from './dto/vet-profile.dto.js';
import { VetAnalyticsService } from './vet-analytics.service.js';
import { CurrentVet, VetPanel } from './vet-panel.guard.js';
import type { VetContext } from './vet-panel.guard.js';
import { VetProfileService } from './vet-profile.service.js';

const PAYMENT_STATUS_LABELS: Record<string, string> = {
  pending: 'در انتظار پرداخت',
  success: 'موفق',
  failed: 'ناموفق',
  refunded: 'بازگشت وجه',
};

const DOCUMENT_MIME_EXTENSIONS: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
};
const documentDirectory = join(process.cwd(), 'uploads', 'vet-documents');
mkdirSync(documentDirectory, { recursive: true });

@ApiTags('Vet Dashboard')
@VetPanel()
@Controller('vet/dashboard')
export class VetDashboardController {
  constructor(private readonly analyticsService: VetAnalyticsService) {}

  @Get()
  @ApiOperation({
    summary:
      "Vet header, next reservation, today's overview, pending requests, today's schedule and charts",
  })
  get(@CurrentVet() ctx: VetContext, @Query() query: DashboardQueryDto) {
    return this.analyticsService.vetDashboard(ctx, query);
  }
}

@ApiTags('Vet Reports')
@VetPanel()
@Controller('vet/reports')
export class VetReportsController {
  constructor(private readonly analyticsService: VetAnalyticsService) {}

  @Get('financial')
  @ApiOperation({ summary: 'Revenue, trend, by service and recent payments' })
  financial(@CurrentVet() ctx: VetContext, @Query() query: ReportRangeDto) {
    return this.analyticsService.financial(ctx, query);
  }

  @Get('transactions')
  @ApiOperation({
    summary: 'Every payment created in the range, any status, newest first',
  })
  transactions(
    @CurrentVet() ctx: VetContext,
    @Query() query: ReportTransactionsQueryDto,
  ) {
    return this.analyticsService.transactions(ctx, query);
  }

  @Get('financial/export')
  @ApiOperation({ summary: 'Payments in the range as an .xlsx file' })
  async exportFinancial(
    @CurrentVet() ctx: VetContext,
    @Query() query: ReportRangeDto,
    @Res() res: Response,
  ) {
    const { range, rows } = await this.analyticsService.financialRows(
      ctx,
      query,
    );
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Payments');
    sheet.columns = [
      { header: 'کد تراکنش', key: 'code', width: 16 },
      { header: 'تاریخ', key: 'date', width: 14 },
      { header: 'پرداخت‌کننده', key: 'payer', width: 24 },
      { header: 'خدمت', key: 'service', width: 24 },
      { header: 'مبلغ نهایی (تومان)', key: 'amount', width: 18 },
      { header: 'بازگشتی', key: 'refunded', width: 12 },
      { header: 'وضعیت', key: 'status', width: 14 },
    ];
    for (const p of rows) {
      sheet.addRow({
        code: `TX-${p.number}`,
        date: (p.paidAt ?? p.createdAt).toISOString().slice(0, 10),
        payer: p.user?.fullName ?? '',
        service: p.reservation?.serviceName ?? '',
        amount: p.finalAmount,
        refunded: p.refundedAmount,
        status: PAYMENT_STATUS_LABELS[p.status] ?? p.status,
      });
    }
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="financial-${range.from}_${range.to}.xlsx"`,
    );
    await workbook.xlsx.write(res);
    res.end();
  }

  @Get('reservations')
  @ApiOperation({
    summary: 'Reservation volume, status distribution and top services',
  })
  reservations(@CurrentVet() ctx: VetContext, @Query() query: ReportRangeDto) {
    return this.analyticsService.reservationsSummary(ctx, query);
  }

  @Get('reservations/export')
  @ApiOperation({ summary: 'Reservations in the range as an .xlsx file' })
  async exportReservations(
    @CurrentVet() ctx: VetContext,
    @Query() query: ReportRangeDto,
    @Res() res: Response,
  ) {
    await sendReservationsXlsx(
      res,
      await this.analyticsService.reservationRows(ctx, query),
    );
  }
}

@ApiTags('Vet Profile')
@VetPanel()
@Controller('vet/profile')
export class VetProfileController {
  constructor(private readonly profileService: VetProfileService) {}

  @Get()
  @ApiOperation({
    summary: "The vet's professional profile (without admin-only fields)",
  })
  get(@CurrentVet() ctx: VetContext) {
    return this.profileService.getProfile(ctx);
  }

  @Patch()
  update(@CurrentVet() ctx: VetContext, @Body() dto: VetUpdateProfileDto) {
    return this.profileService.update(ctx, dto);
  }

  @Post('photo')
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @UseInterceptors(FileInterceptor('file', imageUploadOptions(5 * 1024 * 1024)))
  async uploadPhoto(
    @CurrentVet() ctx: VetContext,
    @UploadedFile() file: Express.Multer.File,
  ) {
    const url = await saveImage(file, 'profile-pictures');
    return this.profileService.setPhoto(ctx, url);
  }

  @Delete('photo')
  deletePhoto(@CurrentVet() ctx: VetContext) {
    return this.profileService.removePhoto(ctx);
  }
}

@ApiTags('Vet Services')
@VetPanel()
@Controller('vet/services')
export class VetServicesController {
  constructor(private readonly servicesService: VetClinicServicesService) {}

  @Get()
  list(@CurrentVet() ctx: VetContext) {
    return this.servicesService.findAll(ctx.vetId);
  }

  @Get(':serviceId')
  async get(
    @CurrentVet() ctx: VetContext,
    @Param('serviceId', ParseUUIDPipe) serviceId: string,
  ) {
    const services = await this.servicesService.findAll(ctx.vetId);
    const service = services.find((item) => item.id === serviceId);
    if (!service) throw new NotFoundException('خدمت یافت نشد');
    return service;
  }

  @Post()
  create(
    @CurrentVet() ctx: VetContext,
    @Body() dto: CreateVetClinicServiceDto,
  ) {
    return this.servicesService.create(ctx.vetId, dto);
  }

  @Patch(':serviceId')
  update(
    @CurrentVet() ctx: VetContext,
    @Param('serviceId', ParseUUIDPipe) serviceId: string,
    @Body() dto: UpdateVetClinicServiceDto,
  ) {
    return this.servicesService.update(ctx.vetId, serviceId, dto);
  }

  @Delete(':serviceId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  remove(
    @CurrentVet() ctx: VetContext,
    @Param('serviceId', ParseUUIDPipe) serviceId: string,
  ) {
    return this.servicesService.remove(ctx.vetId, serviceId);
  }
}

@ApiTags('Vet Reviews')
@VetPanel()
@Controller('vet/reviews')
export class VetReviewsController {
  constructor(private readonly reviewsService: VetReviewsService) {}

  @Get()
  @ApiOperation({ summary: 'Comments on the vet, newest first' })
  list(@CurrentVet() ctx: VetContext, @Query() query: QueryVetReviewsDto) {
    return this.reviewsService.findAll(ctx.vetId, query);
  }

  @Get('summary')
  @ApiOperation({ summary: 'Average rating, count and satisfaction' })
  summary(@CurrentVet() ctx: VetContext) {
    return this.reviewsService.getSummary(ctx.vetId);
  }

  @Post(':reviewId/reply')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reply to a comment (replaces an earlier reply)' })
  reply(
    @CurrentVet() ctx: VetContext,
    @Param('reviewId', ParseUUIDPipe) reviewId: string,
    @Body() dto: ReplyToVetReviewDto,
  ) {
    return this.reviewsService.reply(ctx.vetId, reviewId, dto.reply);
  }
}

@ApiTags('Vet Working Hours')
@VetPanel()
@Controller('vet/working-hours')
export class VetWorkingHoursController {
  constructor(private readonly hoursService: VetWorkingHoursService) {}

  @Get()
  @ApiOperation({ summary: 'All seven days; unconfigured days are closed' })
  list(@CurrentVet() ctx: VetContext) {
    return this.hoursService.findAll(ctx.vetId);
  }

  @Put(':day')
  @ApiOperation({ summary: 'Set one day (0 = Saturday … 6 = Friday)' })
  setDay(
    @CurrentVet() ctx: VetContext,
    @Param('day', ParseIntPipe) day: number,
    @Body() dto: SetVetWorkingDayDto,
  ) {
    if (day < 0 || day > 6) {
      throw new BadRequestException('روز هفته باید بین ۰ تا ۶ باشد');
    }
    return this.hoursService.setDay(ctx.vetId, day, dto);
  }
}

@ApiTags('Vet Documents')
@VetPanel()
@Controller('vet/documents')
export class VetDocumentsController {
  constructor(private readonly documentsService: VetDocumentsService) {}

  @Get()
  @ApiOperation({ summary: 'Verification documents and their review status' })
  list(@CurrentVet() ctx: VetContext) {
    return this.documentsService.findAll(ctx.vetId);
  }

  @Post()
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['title', 'file'],
      properties: {
        title: { type: 'string', example: 'کارت نظام دامپزشکی' },
        file: { type: 'string', format: 'binary' },
      },
    },
  })
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: documentDirectory,
        filename: (_req, file, cb) =>
          cb(null, `${randomUUID()}${DOCUMENT_MIME_EXTENSIONS[file.mimetype]}`),
      }),
      limits: { fileSize: 10 * 1024 * 1024 },
      fileFilter: (_req, file, cb) => {
        if (!DOCUMENT_MIME_EXTENSIONS[file.mimetype]) {
          cb(new BadRequestException('فرمت فایل مجاز نیست'), false);
          return;
        }
        cb(null, true);
      },
    }),
  )
  async upload(
    @CurrentVet() ctx: VetContext,
    @Body() dto: UploadVetDocumentDto,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    if (!file) throw new BadRequestException('فایل ارسال نشد');
    try {
      if (!(await fileHasExpectedSignature(file.path, file.mimetype))) {
        throw new BadRequestException('محتوای فایل معتبر نیست');
      }
      return await this.documentsService.create(ctx.vetId, dto.title, file);
    } catch (error) {
      await removeUploadedFiles([file]);
      throw error;
    }
  }

  @Delete(':documentId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  remove(
    @CurrentVet() ctx: VetContext,
    @Param('documentId', ParseUUIDPipe) documentId: string,
  ) {
    return this.documentsService.remove(ctx.vetId, documentId);
  }
}
