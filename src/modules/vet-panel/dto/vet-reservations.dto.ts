import { ApiProperty, OmitType, PartialType } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';
import { PanelQueryReservationsDto } from '../../clinic-panel/dto/panel-reservations.dto.js';
import { CreateReservationDto } from '../../reservations/dto/reservation.dto.js';

/** Same filters as the clinic panel; a vet only ever sees their own. */
export class VetQueryReservationsDto extends OmitType(
  PanelQueryReservationsDto,
  ['vetId'] as const,
) {}

/**
 * The vet adds a reservation for one of their patients. The owner is taken
 * from the pet; the vet is the signed-in vet.
 */
export class VetCreateReservationDto extends OmitType(CreateReservationDto, [
  'clinicId',
  'vetId',
  'ownerId',
  'petId',
] as const) {
  @ApiProperty({ description: "A pet on the vet's patient list" })
  @IsUUID(undefined, { message: 'پت انتخاب‌شده معتبر نیست' })
  petId: string;
}

export class VetUpdateReservationDto extends PartialType(
  VetCreateReservationDto,
) {}
