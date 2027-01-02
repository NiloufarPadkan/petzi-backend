import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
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
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto.js';
import {
  IMAGE_MAX_BYTES,
  clinicAttachmentUploadOptions,
  clinicImageUploadOptions,
  saveClinicAttachment,
} from '../clinics/clinic-media.js';
import { saveImage } from '../../common/utils/image-upload.js';
import { CalendarQueryDto } from '../clinic-panel/dto/panel-reservations.dto.js';
import {
  CancelReservationDto,
  ChangeReservationStatusDto,
  RescheduleReservationDto,
  ReservationNoteDto,
} from '../reservations/dto/reservation.dto.js';
import {
  VetCreateReservationDto,
  VetQueryReservationsDto,
  VetUpdateReservationDto,
} from './dto/vet-reservations.dto.js';
import {
  VetAddPatientDto,
  VetCreateRecordDto,
  VetQueryPatientsDto,
  VetUpdatePatientDto,
  VetUpdateRecordDto,
} from './dto/vet-patients.dto.js';
import { CurrentVet, VetPanel } from './vet-panel.guard.js';
import type { VetContext } from './vet-panel.guard.js';
import { VetPatientsService } from './vet-patients.service.js';
import { VetReservationsService } from './vet-reservations.service.js';

const FILE_BODY = {
  schema: {
    type: 'object',
    properties: { file: { type: 'string', format: 'binary' } },
  },
};

@ApiTags('Vet Reservations')
@VetPanel()
@Controller('vet/reservations')
export class VetReservationsController {
  constructor(private readonly reservationsService: VetReservationsService) {}

  @Get()
  @ApiOperation({
    summary: 'Reservations; scope=today for the day list, or filter and sort',
  })
  list(@CurrentVet() ctx: VetContext, @Query() query: VetQueryReservationsDto) {
    return this.reservationsService.list(ctx, query);
  }

  @Get('calendar')
  @ApiOperation({
    summary: 'Per-day counts (Tehran calendar) for a date range',
  })
  calendar(@CurrentVet() ctx: VetContext, @Query() query: CalendarQueryDto) {
    return this.reservationsService.calendar(ctx, query);
  }

  @Get(':id')
  get(@CurrentVet() ctx: VetContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.reservationsService.findOne(ctx, id);
  }

  @Post()
  @ApiOperation({
    summary: 'Add a reservation for a patient (confirmed by default)',
  })
  create(@CurrentVet() ctx: VetContext, @Body() dto: VetCreateReservationDto) {
    return this.reservationsService.create(ctx, dto);
  }

  @Patch(':id')
  update(
    @CurrentVet() ctx: VetContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VetUpdateReservationDto,
  ) {
    return this.reservationsService.update(ctx, id, dto);
  }

  @Patch(':id/time')
  reschedule(
    @CurrentVet() ctx: VetContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RescheduleReservationDto,
  ) {
    return this.reservationsService.reschedule(ctx, id, dto);
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Confirm, complete or mark no-show' })
  changeStatus(
    @CurrentVet() ctx: VetContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ChangeReservationStatusDto,
  ) {
    return this.reservationsService.changeStatus(ctx, id, dto.status);
  }

  @Post(':id/accept')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Accept a pending request (confirms it)' })
  accept(
    @CurrentVet() ctx: VetContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.reservationsService.accept(ctx, id);
  }

  @Post(':id/decline')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reject a pending request with a reason' })
  decline(
    @CurrentVet() ctx: VetContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelReservationDto,
  ) {
    return this.reservationsService.decline(ctx, id, dto.reason);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  cancel(
    @CurrentVet() ctx: VetContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelReservationDto,
  ) {
    return this.reservationsService.cancel(ctx, id, dto.reason);
  }

  @Post(':id/notes')
  addNote(
    @CurrentVet() ctx: VetContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReservationNoteDto,
  ) {
    return this.reservationsService.addNote(ctx, id, dto.text);
  }

  @Delete(':id/notes/:noteId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  removeNote(
    @CurrentVet() ctx: VetContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('noteId', ParseUUIDPipe) noteId: string,
  ) {
    return this.reservationsService.removeNote(ctx, id, noteId);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  remove(
    @CurrentVet() ctx: VetContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.reservationsService.remove(ctx, id);
  }
}

@ApiTags('Vet Patients')
@VetPanel()
@Controller('vet/patients')
export class VetPatientsController {
  constructor(private readonly patientsService: VetPatientsService) {}

  @Get()
  @ApiOperation({
    summary: 'Patients: pets added by or booked with the vet (filter by type)',
  })
  list(@CurrentVet() ctx: VetContext, @Query() query: VetQueryPatientsDto) {
    return this.patientsService.list(ctx, query);
  }

  @Post()
  @ApiOperation({
    summary: 'Add a patient: an existing pet, or a new pet with its owner',
  })
  add(@CurrentVet() ctx: VetContext, @Body() dto: VetAddPatientDto) {
    return this.patientsService.add(ctx, dto);
  }

  @Get(':petId')
  @ApiOperation({
    summary: 'General info, weight history, medications and reservations',
  })
  get(
    @CurrentVet() ctx: VetContext,
    @Param('petId', ParseUUIDPipe) petId: string,
  ) {
    return this.patientsService.findOne(ctx, petId);
  }

  @Get(':petId/reservations')
  @ApiOperation({ summary: 'Past visits, newest first' })
  reservations(
    @CurrentVet() ctx: VetContext,
    @Param('petId', ParseUUIDPipe) petId: string,
    @Query() query: PaginationQueryDto,
  ) {
    return this.patientsService.listReservations(ctx, petId, query);
  }

  @Patch(':petId')
  update(
    @CurrentVet() ctx: VetContext,
    @Param('petId', ParseUUIDPipe) petId: string,
    @Body() dto: VetUpdatePatientDto,
  ) {
    return this.patientsService.update(ctx, petId, dto);
  }

  @Delete(':petId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Remove from the patient list (history and records are kept)',
  })
  @ApiNoContentResponse()
  archive(
    @CurrentVet() ctx: VetContext,
    @Param('petId', ParseUUIDPipe) petId: string,
  ) {
    return this.patientsService.archive(ctx, petId);
  }

  @Post(':petId/photo')
  @ApiOperation({
    summary: "Upload or replace the patient's photo (JPG/PNG/WEBP, 5MB)",
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody(FILE_BODY)
  @UseInterceptors(
    FileInterceptor('file', clinicImageUploadOptions(IMAGE_MAX_BYTES)),
  )
  async uploadPhoto(
    @CurrentVet() ctx: VetContext,
    @Param('petId', ParseUUIDPipe) petId: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    await this.patientsService.assertPatient(ctx, petId);
    const url = await saveImage(file, 'pet-photos');
    return this.patientsService.setPhoto(ctx, petId, url);
  }

  // ---- medical records ----

  @Get(':petId/records')
  records(
    @CurrentVet() ctx: VetContext,
    @Param('petId', ParseUUIDPipe) petId: string,
    @Query() query: PaginationQueryDto,
  ) {
    return this.patientsService.listRecords(ctx, petId, query);
  }

  @Get(':petId/records/:recordId')
  record(
    @CurrentVet() ctx: VetContext,
    @Param('petId', ParseUUIDPipe) petId: string,
    @Param('recordId', ParseUUIDPipe) recordId: string,
  ) {
    return this.patientsService.getRecord(ctx, petId, recordId);
  }

  @Post(':petId/records')
  createRecord(
    @CurrentVet() ctx: VetContext,
    @Param('petId', ParseUUIDPipe) petId: string,
    @Body() dto: VetCreateRecordDto,
  ) {
    return this.patientsService.createRecord(ctx, petId, dto);
  }

  @Patch(':petId/records/:recordId')
  updateRecord(
    @CurrentVet() ctx: VetContext,
    @Param('petId', ParseUUIDPipe) petId: string,
    @Param('recordId', ParseUUIDPipe) recordId: string,
    @Body() dto: VetUpdateRecordDto,
  ) {
    return this.patientsService.updateRecord(ctx, petId, recordId, dto);
  }

  @Delete(':petId/records/:recordId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  deleteRecord(
    @CurrentVet() ctx: VetContext,
    @Param('petId', ParseUUIDPipe) petId: string,
    @Param('recordId', ParseUUIDPipe) recordId: string,
  ) {
    return this.patientsService.deleteRecord(ctx, petId, recordId);
  }

  @Post(':petId/records/:recordId/images')
  @ApiConsumes('multipart/form-data')
  @ApiBody(FILE_BODY)
  @ApiOperation({ summary: 'Attach an image or a PDF report (5MB)' })
  @UseInterceptors(
    FileInterceptor('file', clinicAttachmentUploadOptions(IMAGE_MAX_BYTES)),
  )
  async uploadRecordImage(
    @CurrentVet() ctx: VetContext,
    @Param('petId', ParseUUIDPipe) petId: string,
    @Param('recordId', ParseUUIDPipe) recordId: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    await this.patientsService.getRecord(ctx, petId, recordId);
    const url = await saveClinicAttachment(file);
    return this.patientsService.addRecordImage(ctx, petId, recordId, url);
  }

  @Delete(':petId/records/:recordId/images/:index')
  deleteRecordImage(
    @CurrentVet() ctx: VetContext,
    @Param('petId', ParseUUIDPipe) petId: string,
    @Param('recordId', ParseUUIDPipe) recordId: string,
    @Param('index', ParseIntPipe) index: number,
  ) {
    return this.patientsService.removeRecordImage(ctx, petId, recordId, index);
  }
}
