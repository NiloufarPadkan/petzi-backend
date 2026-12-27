import { OmitType, PartialType } from '@nestjs/swagger';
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
] as const) {}

export class VetCreateRecordDto extends OmitType(CreateRecordDto, [
  'vetId',
] as const) {}

export class VetUpdateRecordDto extends PartialType(VetCreateRecordDto) {}
