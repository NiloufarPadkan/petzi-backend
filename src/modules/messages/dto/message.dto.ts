import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import { UserRole } from '../../../common/enums/user-role.enum.js';
import { toBoolean, trim } from '../../../common/utils/transform.js';

export class SendMessageDto {
  @ApiProperty({ example: 'سلام، چطور می‌توانم کمک کنم؟' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'متن پیام نمی‌تواند خالی باشد' })
  @MaxLength(4000)
  body: string;
}

export class StartConversationDto extends SendMessageDto {
  @ApiProperty({ description: 'The user to message' })
  @IsUUID()
  userId: string;
}

export class QueryConversationsDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'User name, phone, or last-message preview' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: UserRole, description: 'Filter by user type' })
  @IsOptional()
  @IsEnum(UserRole)
  role?: UserRole;

  @ApiPropertyOptional({
    description: 'Only the conversation for this user (Pet owner / Vet / Provider detail tabs)',
  })
  @IsOptional()
  @IsUUID()
  userId?: string;

  @ApiPropertyOptional({
    description: 'Only conversations with unread messages',
  })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  unreadOnly?: boolean;
}

export class QueryMyMessagesDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    example: '2026-11-20T09:30:00.000Z',
    description:
      'Only messages newer than this instant, oldest first (polling fallback for the live stream)',
  })
  @IsOptional()
  @IsDateString()
  after?: string;
}
