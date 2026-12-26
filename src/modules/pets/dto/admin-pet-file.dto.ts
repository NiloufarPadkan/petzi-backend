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
  Matches,
  MaxLength,
} from 'class-validator';
import {
  PetDocumentType,
  PetTransferReason,
  VaccineRecordStatus,
  VaccineType,
} from '../../../common/enums/pet-file.enums.js';
import { trim } from '../../../common/utils/transform.js';
import { UpdatePetDto } from './update-pet.dto.js';

/** Forms send an empty string for a field the admin left blank. */
const blankToUndefined = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  return value.trim() === '' ? undefined : value.trim();
};

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export class AdminUpdatePetDto extends UpdatePetDto {
  @ApiPropertyOptional({
    nullable: true,
    description: '`null` sets it back to unknown',
  })
  @IsOptional()
  // Keep the raw value: implicit conversion would turn "false" into true.
  @Transform(({ obj }: { obj: Record<string, unknown> }) => obj.isNeutered)
  @IsBoolean({ message: 'وضعیت عقیم‌سازی معتبر نیست' })
  isNeutered?: boolean | null;
}

export class AdminAddVaccineDto {
  @ApiProperty({ example: 'واکسن سه‌گانه' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'نام واکسن الزامی است' })
  @MaxLength(100)
  vaccineName: string;

  @ApiProperty({ enum: VaccineType })
  @IsEnum(VaccineType, { message: 'نوع واکسن معتبر نیست' })
  type: VaccineType;

  @ApiProperty({ example: '2026-06-05' })
  @Matches(DATE_ONLY, { message: 'تاریخ تزریق معتبر نیست' })
  @IsDateString({ strict: true }, { message: 'تاریخ تزریق معتبر نیست' })
  vaccineDate: string;

  @ApiPropertyOptional({ example: '2026-12-06' })
  @Transform(blankToUndefined)
  @IsOptional()
  @Matches(DATE_ONLY, { message: 'تاریخ نوبت بعدی معتبر نیست' })
  @IsDateString({ strict: true }, { message: 'تاریخ نوبت بعدی معتبر نیست' })
  nextDueDate?: string;

  @ApiProperty({ description: 'Vet account UUID' })
  @IsUUID('all', { message: 'دامپزشک را انتخاب کنید' })
  vetId: string;

  @ApiPropertyOptional({ example: 'BN-2024-4567' })
  @Transform(blankToUndefined)
  @IsOptional()
  @IsString()
  @MaxLength(60)
  batchNumber?: string;

  @ApiPropertyOptional({ example: 'کلینیک دامپزشکی مهر' })
  @Transform(blankToUndefined)
  @IsOptional()
  @IsString()
  @MaxLength(150)
  place?: string;

  @ApiPropertyOptional({
    enum: VaccineRecordStatus,
    default: VaccineRecordStatus.DONE,
  })
  @IsOptional()
  @IsEnum(VaccineRecordStatus, { message: 'وضعیت واکسن معتبر نیست' })
  status?: VaccineRecordStatus;

  @ApiPropertyOptional()
  @Transform(blankToUndefined)
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class AdminAddDocumentDto {
  @ApiProperty({ enum: PetDocumentType })
  @IsEnum(PetDocumentType, { message: 'نوع مدرک معتبر نیست' })
  type: PetDocumentType;

  @ApiProperty({ example: 'واکسیناسیون سه‌گانه' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'عنوان مدرک الزامی است' })
  @MaxLength(200)
  title: string;

  @ApiPropertyOptional({ example: '2026-06-05' })
  @Transform(blankToUndefined)
  @IsOptional()
  @Matches(DATE_ONLY, { message: 'تاریخ مدرک معتبر نیست' })
  @IsDateString({ strict: true }, { message: 'تاریخ مدرک معتبر نیست' })
  documentDate?: string;

  @ApiPropertyOptional({ description: 'Vet account UUID' })
  @Transform(blankToUndefined)
  @IsOptional()
  @IsUUID('all', { message: 'دامپزشک انتخاب‌شده معتبر نیست' })
  vetId?: string;

  @ApiPropertyOptional()
  @Transform(blankToUndefined)
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class TransferPetOwnerDto {
  @ApiProperty({ description: 'New pet owner UUID' })
  @IsUUID('all', { message: 'صاحب جدید را انتخاب کنید' })
  newOwnerId: string;

  @ApiProperty({ enum: PetTransferReason })
  @IsEnum(PetTransferReason, { message: 'دلیل انتقال معتبر نیست' })
  reason: PetTransferReason;

  @ApiPropertyOptional()
  @Transform(blankToUndefined)
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}
