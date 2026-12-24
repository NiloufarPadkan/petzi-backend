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
  Req,
  Res,
} from '@nestjs/common';
import { ApiNoContentResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import ExcelJS from 'exceljs';
import { AdminOnly } from '../../common/decorators/admin-only.decorator.js';
import type { AuthenticatedRequest } from '../auth/interfaces/auth.interface.js';
import {
  CancelReservationDto,
  ChangeReservationStatusDto,
  CreateReservationDto,
  QueryReservationsDto,
  RescheduleReservationDto,
  ReservationNoteDto,
  UpdateReservationDto,
} from './dto/reservation.dto.js';
import { ReservationsService } from './reservations.service.js';

@ApiTags('Admin Reservations')
@AdminOnly()
@Controller('admin/reservations')
export class AdminReservationsController {
  constructor(private readonly reservationsService: ReservationsService) {}

  @Get()
  @ApiOperation({
    summary:
      'List reservations (filter by owner/pet/vet/clinic for detail tabs)',
  })
  findAll(@Query() query: QueryReservationsDto) {
    return this.reservationsService.findAll(query);
  }

  @Get('stats')
  @ApiOperation({ summary: 'Counts by status and today’s active bookings' })
  stats() {
    return this.reservationsService.getStats();
  }

  @Get('export')
  @ApiOperation({ summary: 'Export the filtered reservation list as Excel' })
  async export(@Query() query: QueryReservationsDto, @Res() res: Response) {
    const items = await this.reservationsService.findAllForExport(query);
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Reservations');
    sheet.columns = [
      { header: 'شناسه رزرو', key: 'code', width: 14 },
      { header: 'صاحب پت', key: 'owner', width: 22 },
      { header: 'موبایل', key: 'phone', width: 16 },
      { header: 'کلینیک/مرکز', key: 'clinic', width: 24 },
      { header: 'دامپزشک', key: 'vet', width: 22 },
      { header: 'اسم خدمت', key: 'service', width: 22 },
      { header: 'تاریخ و ساعت', key: 'scheduledAt', width: 22 },
      { header: 'وضعیت رزرو', key: 'status', width: 16 },
      { header: 'وضعیت پرداخت', key: 'payment', width: 16 },
      { header: 'مبلغ', key: 'price', width: 12 },
      { header: 'اولویت', key: 'priority', width: 12 },
    ];
    for (const item of items) {
      sheet.addRow({
        code: item.code,
        owner: item.owner.fullName ?? '',
        phone: item.owner.phoneNumber,
        clinic: item.clinic?.name ?? '',
        vet: item.vet?.fullName ?? '',
        service: item.serviceName,
        scheduledAt: new Date(item.scheduledAt).toISOString(),
        status: item.statusLabel,
        payment: item.paymentStatusLabel,
        price: item.price,
        priority: item.priorityLabel,
      });
    }
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="reservations.xlsx"',
    );
    await workbook.xlsx.write(res);
    res.end();
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Full detail: parties, payment, notes and history timeline',
  })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.reservationsService.findOne(id);
  }

  @Post()
  create(@Body() dto: CreateReservationDto, @Req() req: AuthenticatedRequest) {
    return this.reservationsService.create(dto, req.user.sub);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateReservationDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.reservationsService.update(id, dto, req.user.sub);
  }

  @Patch(':id/time')
  @ApiOperation({ summary: 'Change the reservation time' })
  reschedule(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RescheduleReservationDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.reservationsService.reschedule(id, dto, req.user.sub);
  }

  @Patch(':id/status')
  changeStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ChangeReservationStatusDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.reservationsService.changeStatus(id, dto.status, req.user.sub);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelReservationDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.reservationsService.cancel(id, dto.reason, req.user.sub);
  }

  @Post(':id/notes')
  addNote(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReservationNoteDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.reservationsService.addNote(id, dto.text, req.user.sub, dto);
  }

  @Delete(':id/notes/:noteId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  removeNote(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('noteId', ParseUUIDPipe) noteId: string,
  ) {
    return this.reservationsService.removeNote(id, noteId);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.reservationsService.remove(id);
  }
}
