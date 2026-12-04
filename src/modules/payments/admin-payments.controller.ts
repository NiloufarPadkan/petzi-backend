import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { ApiNoContentResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import ExcelJS from 'exceljs';
import { AdminOnly } from '../../common/decorators/admin-only.decorator.js';
import {
  CreatePaymentDto,
  PaymentStatsQueryDto,
  QueryPaymentsDto,
  RefundPaymentDto,
  UpdatePaymentDto,
} from './dto/payment.dto.js';
import { PaymentsService } from './payments.service.js';

@ApiTags('Admin Payments')
@AdminOnly()
@Controller('admin/payments')
export class AdminPaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Get()
  @ApiOperation({
    summary: 'List payments (filter by user/reservation for tabs)',
  })
  findAll(@Query() query: QueryPaymentsDto) {
    return this.paymentsService.findAll(query);
  }

  @Get('stats')
  @ApiOperation({ summary: 'Revenue and counts by status' })
  stats(@Query() query: PaymentStatsQueryDto) {
    return this.paymentsService.getStats(query);
  }

  @Get('export')
  @ApiOperation({ summary: 'Export the filtered payment list as Excel' })
  async export(@Query() query: QueryPaymentsDto, @Res() res: Response) {
    const items = await this.paymentsService.findAllForExport(query);
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Payments');
    sheet.columns = [
      { header: 'شناسه تراکنش', key: 'code', width: 14 },
      { header: 'شناسه رزرو', key: 'reservation', width: 14 },
      { header: 'صاحب پت', key: 'owner', width: 22 },
      { header: 'موبایل', key: 'phone', width: 16 },
      { header: 'مرکز/خدمت', key: 'service', width: 28 },
      { header: 'مبلغ', key: 'amount', width: 12 },
      { header: 'وضعیت', key: 'status', width: 18 },
      { header: 'روش', key: 'method', width: 12 },
      { header: 'درگاه', key: 'gateway', width: 14 },
      { header: 'تاریخ پرداخت', key: 'paidAt', width: 22 },
    ];
    for (const item of items) {
      sheet.addRow({
        code: item.code,
        reservation: item.reservation?.code ?? '',
        owner: item.user?.fullName ?? '',
        phone: item.user?.phoneNumber ?? '',
        service: item.reservation
          ? `${item.reservation.clinicName ?? ''} / ${item.reservation.serviceName}`
          : item.purpose,
        amount: item.finalAmount,
        status: item.statusLabel,
        method: item.method,
        gateway: item.gateway ?? '',
        paidAt: item.paidAt ? new Date(item.paidAt).toISOString() : '',
      });
    }
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="payments.xlsx"',
    );
    await workbook.xlsx.write(res);
    res.end();
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.paymentsService.findOne(id);
  }

  @Get(':id/receipt')
  @ApiOperation({ summary: 'Receipt data for a successful payment' })
  receipt(@Param('id', ParseUUIDPipe) id: string) {
    return this.paymentsService.getReceipt(id);
  }

  @Post()
  @ApiOperation({ summary: 'Record a payment manually' })
  create(@Body() dto: CreatePaymentDto) {
    return this.paymentsService.create(dto);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePaymentDto,
  ) {
    return this.paymentsService.update(id, dto);
  }

  @Post(':id/refund')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Record a (partial) refund; does not call the gateway',
  })
  refund(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RefundPaymentDto,
  ) {
    return this.paymentsService.refund(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.paymentsService.remove(id);
  }
}
