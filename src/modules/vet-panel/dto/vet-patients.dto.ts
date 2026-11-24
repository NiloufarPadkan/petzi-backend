import { ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { trim } from '../../../common/utils/transform.js';
import {
  AddPatientDto,
  CreateRecordDto,
  QueryPatientsDto,
  UpdatePatientDto,
} from '../../clinic-panel/dto/patients.dto.js';

/** Search by pet/owner/microchip and filter by species (`type`). */
export class VetQueryPatientsDto extends OmitType(QueryPatientsDto, [
  'vetId',
] as const) {}

export class VetAddPatientDto extends OmitType(AddPatientDto, [
  'vetId',
] as const) {}

export class VetUpdatePatientDto extends OmitType(UpdatePatientDto, [
  'vetId',
] as const) {
  @ApiPropertyOptional({ description: 'cm' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(300)
  height?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  color?: string;
}

export class VetCreateRecordDto extends OmitType(CreateRecordDto, [
  'vetId',
] as const) {}

export class VetUpdateRecordDto extends PartialType(VetCreateRecordDto) {}
