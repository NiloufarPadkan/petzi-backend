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
  Req,
  Res,
} from '@nestjs/common';
import {
  ApiNoContentResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { AdminOnly } from '../../common/decorators/admin-only.decorator.js';
import { sendXlsx, XLSX_MIME } from '../../common/utils/excel.js';
import type { AuthenticatedRequest } from '../auth/interfaces/auth.interface.js';
import { CreateReportDto, QueryReportsDto } from './dto/report.dto.js';
import { ReportsService } from './reports.service.js';

@ApiTags('Admin Reports')
@AdminOnly()
@Controller('admin/reports')
export class AdminReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get()
  @ApiOperation({ summary: 'List generated reports' })
  findAll(@Query() query: QueryReportsDto) {
    return this.reportsService.findAll(query);
  }

  @Get('stats')
  @ApiOperation({
    summary: 'Totals with the change of the last 30 days over the 30 before',
  })
  stats() {
    return this.reportsService.getStats();
  }

  @Get('creators')
  @ApiOperation({ summary: 'Admins who generated reports (filter options)' })
  creators() {
    return this.reportsService.findCreators();
  }

  @Get('export')
  @ApiOperation({ summary: 'Export the filtered report list as Excel' })
  @ApiProduces(XLSX_MIME)
  async export(@Query() query: QueryReportsDto, @Res() res: Response) {
    sendXlsx(res, 'reports.xlsx', await this.reportsService.exportList(query));
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.reportsService.findOne(id);
  }

  @Get(':id/download')
  @ApiOperation({ summary: "Download a completed report's Excel file" })
  @ApiProduces(XLSX_MIME)
  async download(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    const { file, type, from, to } = await this.reportsService.download(id);
    sendXlsx(res, `report-${type}-${from}-${to}.xlsx`, file);
  }

  @Post()
  @ApiOperation({ summary: 'Generate a report from the platform data' })
  generate(@Body() dto: CreateReportDto, @Req() req: AuthenticatedRequest) {
    return this.reportsService.generate(dto, req.user.sub);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.reportsService.remove(id);
  }
}
