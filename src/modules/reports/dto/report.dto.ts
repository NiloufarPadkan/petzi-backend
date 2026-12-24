import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import { trim } from '../../../common/utils/transform.js';
import {
  ReportCategory,
  ReportStatus,
  ReportType,
} from '../report.constants.js';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export class CreateReportDto {
  @ApiProperty({ enum: ReportType })
  @IsEnum(ReportType, { message: 'نوع گزارش معتبر نیست' })
  type: ReportType;

  @ApiProperty({ example: '2026-12-01', description: 'First Tehran day' })
  @Matches(DATE_ONLY, { message: 'تاریخ شروع معتبر نیست' })
  @IsDateString({ strict: true }, { message: 'تاریخ شروع معتبر نیست' })
  from: string;

  @ApiProperty({ example: '2026-12-31', description: 'Last day, included' })
  @Matches(DATE_ONLY, { message: 'تاریخ پایان معتبر نیست' })
  @IsDateString({ strict: true }, { message: 'تاریخ پایان معتبر نیست' })
  to: string;

  @ApiPropertyOptional({ description: 'Defaults to a title for the type' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  title?: string;
}

export class QueryReportsDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Title or creator name' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: ReportType })
  @IsOptional()
  @IsEnum(ReportType)
  type?: ReportType;

  @ApiPropertyOptional({ enum: ReportCategory })
  @IsOptional()
  @IsEnum(ReportCategory)
  category?: ReportCategory;

  @ApiPropertyOptional({ enum: ReportStatus })
  @IsOptional()
  @IsEnum(ReportStatus)
  status?: ReportStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  createdById?: string;

  @ApiPropertyOptional({
    example: '2026-12-01',
    description: 'Created on or after this Tehran day',
  })
  @IsOptional()
  @Matches(DATE_ONLY)
  @IsDateString({ strict: true })
  from?: string;

  @ApiPropertyOptional({
    example: '2026-12-31',
    description: 'Created on or before this Tehran day',
  })
  @IsOptional()
  @Matches(DATE_ONLY)
  @IsDateString({ strict: true })
  to?: string;

  @ApiPropertyOptional({
    enum: ['createdAt', 'title', 'status'],
    default: 'createdAt',
  })
  @IsOptional()
  @IsIn(['createdAt', 'title', 'status'])
  sortBy: 'createdAt' | 'title' | 'status' = 'createdAt';

  @ApiPropertyOptional({ enum: ['asc', 'desc'], default: 'desc' })
  @IsOptional()
  @IsIn(['asc', 'desc'])
  order: 'asc' | 'desc' = 'desc';
}
