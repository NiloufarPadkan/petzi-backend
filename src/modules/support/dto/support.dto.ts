import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import {
  FaqCategory,
  TicketPriority,
  TicketStatus,
} from '../../../common/enums/admin-panel.enums.js';
import { toBoolean, trim } from '../../../common/utils/transform.js';

export class CreateTicketDto {
  @ApiProperty()
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'موضوع الزامی است' })
  @MaxLength(200)
  subject: string;

  @ApiPropertyOptional({ example: 'payment' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  category?: string;

  @ApiProperty()
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'شرح مشکل الزامی است' })
  @MaxLength(5000)
  description: string;

  @ApiPropertyOptional({ enum: TicketPriority })
  @IsOptional()
  @IsEnum(TicketPriority)
  priority?: TicketPriority;

  @ApiPropertyOptional({
    example: 'reservations',
    description: 'The part of the app the problem is about',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  relatedSection?: string;

  @ApiPropertyOptional({
    example: '2026-11-20T09:30:00.000Z',
    description: 'When the problem happened (not in the future)',
  })
  @IsOptional()
  @IsDateString()
  occurredAt?: string;
}

/** A ticket the Admin opens on behalf of a user. */
export class AdminCreateTicketDto extends CreateTicketDto {
  @ApiProperty({ description: 'The user the ticket belongs to' })
  @IsUUID(undefined, { message: 'کاربر معتبر نیست' })
  userId: string;
}

export class UpdateTicketDto {
  @ApiPropertyOptional()
  // Omit to leave it alone; null or blank is refused.
  @ValidateIf((_, value) => value !== undefined)
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'موضوع الزامی است' })
  @MaxLength(200)
  subject?: string;

  @ApiPropertyOptional()
  @ValidateIf((_, value) => value !== undefined)
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'شرح مشکل الزامی است' })
  @MaxLength(5000)
  description?: string;

  @ApiPropertyOptional({ enum: TicketStatus })
  @IsOptional()
  @IsEnum(TicketStatus)
  status?: TicketStatus;

  @ApiPropertyOptional({ enum: TicketPriority })
  @IsOptional()
  @IsEnum(TicketPriority)
  priority?: TicketPriority;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  category?: string;

  @ApiPropertyOptional({ description: 'Reply shown to the ticket creator' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(5000)
  adminResponse?: string;
}

export class QueryTicketsDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Only tickets opened by this user' })
  @IsOptional()
  @IsString()
  creatorId?: string;

  @ApiPropertyOptional({ description: 'Only tickets about this app section' })
  @IsOptional()
  @IsString()
  relatedSection?: string;

  @ApiPropertyOptional({ description: 'Subject, number or creator name/phone' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: TicketStatus })
  @IsOptional()
  @IsEnum(TicketStatus)
  status?: TicketStatus;

  @ApiPropertyOptional({ enum: TicketPriority })
  @IsOptional()
  @IsEnum(TicketPriority)
  priority?: TicketPriority;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional({ example: '2026-01-01' })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({ example: '2026-01-31' })
  @IsOptional()
  @IsDateString()
  to?: string;
}

export class CreateFaqDto {
  @ApiProperty()
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'متن سوال الزامی است' })
  @MaxLength(300)
  question: string;

  @ApiProperty()
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'پاسخ الزامی است' })
  @MaxLength(5000)
  answer: string;

  @ApiPropertyOptional({ enum: FaqCategory, nullable: true })
  @IsOptional()
  @IsEnum(FaqCategory, { message: 'دسته‌بندی معتبر نیست' })
  category?: FaqCategory | null;

  @ApiPropertyOptional({ example: 'رزرو، نوبت', nullable: true })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(300)
  keywords?: string | null;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isPublished?: boolean;
}

export class UpdateFaqDto extends PartialType(CreateFaqDto) {}

export class QueryFaqDto {
  @ApiPropertyOptional({ enum: FaqCategory })
  @IsOptional()
  @IsEnum(FaqCategory)
  category?: FaqCategory;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  search?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  isPublished?: boolean;
}
