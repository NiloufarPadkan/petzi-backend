import { ApiPropertyOptional, PartialType, PickType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, Max, Min } from 'class-validator';
import { CreateVetDto } from '../../vets/dto/create-vet.dto.js';
import { VetPracticeMode } from '../vet-panel.constants.js';

/**
 * What a vet may change about themselves. The login phone number, medical
 * council number, verification/collaboration status and admin notes stay with
 * the admin panel; the clinic link is managed through `/vet/teams`.
 */
export class VetUpdateProfileDto extends PartialType(
  PickType(CreateVetDto, [
    'fullName',
    'email',
    'gender',
    'dateOfBirth',
    'bio',
    'city',
    'primarySpecialty',
    'subSpecialties',
    'highestDegree',
    'university',
    'graduationYear',
    'languages',
    'clinicName',
    'clinicPhone',
    'clinicAddress',
    'instagram',
    'telegram',
    'linkedin',
    'notificationPreferences',
  ] as const),
) {
  @ApiPropertyOptional({ example: 5 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(60)
  yearsOfExperience?: number;

  @ApiPropertyOptional({ enum: VetPracticeMode })
  @IsOptional()
  @IsEnum(VetPracticeMode, { message: 'نحوه فعالیت معتبر نیست' })
  practiceMode?: VetPracticeMode;
}
