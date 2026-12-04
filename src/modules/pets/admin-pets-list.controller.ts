import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import ExcelJS from 'exceljs';
import { AdminOnly } from '../../common/decorators/admin-only.decorator.js';
import {
  AdminPetListItemDto,
  AdminPetListResponseDto,
  CreateAdminPetDto,
  QueryAdminPetsDto,
} from './dto/query-admin-pets.dto.js';
import { PetsService } from './pets.service.js';

@ApiTags('Admin Pets')
@AdminOnly()
@Controller('admin/pets')
export class AdminPetsListController {
  constructor(private readonly petsService: PetsService) {}

  @Get()
  @ApiOperation({
    summary: 'List all pets across pet owners (User Management → پت‌ها)',
  })
  @ApiOkResponse({ type: AdminPetListResponseDto })
  findAll(@Query() query: QueryAdminPetsDto) {
    return this.petsService.adminListAll(query);
  }

  @Get('export')
  @ApiOperation({ summary: 'Export the filtered pets list as Excel' })
  async export(@Query() query: QueryAdminPetsDto, @Res() res: Response) {
    const items = await this.petsService.adminListAllForExport(query);
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Pets');
    sheet.columns = [
      { header: 'نام پت', key: 'name', width: 18 },
      { header: 'نوع حیوان', key: 'type', width: 14 },
      { header: 'نژاد', key: 'breed', width: 16 },
      { header: 'صاحب پت', key: 'owner', width: 22 },
      { header: 'موبایل صاحب', key: 'phone', width: 16 },
      { header: 'وضعیت', key: 'status', width: 12 },
      { header: 'تاریخ ثبت', key: 'createdAt', width: 22 },
    ];
    for (const item of items) {
      sheet.addRow({
        name: item.name ?? '',
        type: item.typeLabel ?? '',
        breed: item.breed ?? '',
        owner: item.owner.fullName ?? '',
        phone: item.owner.phoneNumber,
        status: item.statusLabel,
        createdAt: new Date(item.createdAt).toISOString(),
      });
    }
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader('Content-Disposition', 'attachment; filename="pets.xlsx"');
    await workbook.xlsx.write(res);
    res.end();
  }

  @Post()
  @ApiOperation({
    summary: 'Create an active pet for a pet owner from the global pets list',
  })
  @ApiCreatedResponse({ type: AdminPetListItemDto })
  create(@Body() dto: CreateAdminPetDto) {
    const { ownerId, ...pet } = dto;
    return this.petsService.adminCreateFromList(ownerId, pet);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a pet by id' })
  @ApiNoContentResponse()
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.petsService.adminRemoveById(id);
  }
}
