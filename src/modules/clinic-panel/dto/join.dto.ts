import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { trim } from '../../../common/utils/transform.js';
import { IsIranianPhone } from '../../../common/validators/is-iranian-phone.validator.js';
import { JoinRequestStatus } from '../entities/clinic-join-request.entity.js';

export class JoinByCodeDto {
  @ApiProperty({ example: 'PETZI-2486', description: 'Clinic invite code' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'کد دعوت کلینیک الزامی است' })
  @MaxLength(20)
  code: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  message?: string;
}

export class InviteVetByPhoneDto {
  @ApiProperty({ example: '09120000020', description: 'A registered vet' })
  @Transform(trim)
  @IsIranianPhone()
  phoneNumber: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  message?: string;
}

export class QueryJoinRequestsDto {
  @ApiPropertyOptional({ enum: JoinRequestStatus })
  @IsOptional()
  @IsEnum(JoinRequestStatus)
  status?: JoinRequestStatus;
}
