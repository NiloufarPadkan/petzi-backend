import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  Equals,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { trim } from '../../../common/utils/transform.js';
import { IsCouncilNumber } from '../../../common/validators/is-council-number.validator.js';
import { IsIranianPhone } from '../../../common/validators/is-iranian-phone.validator.js';
import { IsStrongPassword } from '../../../common/validators/is-strong-password.validator.js';
import { VetPracticeMode } from '../vet-panel.constants.js';

/** Body of `POST /vet/register`, one field per sign-up step of the Figma flow. */
export class RegisterVetDto {
  // 1. personal info
  @ApiProperty({ example: 'سارا' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'نام الزامی است' })
  @MaxLength(50)
  firstName: string;

  @ApiProperty({ example: 'رجبی مقدم' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'نام خانوادگی الزامی است' })
  @MaxLength(50)
  lastName: string;

  @ApiProperty({ example: '09123456789' })
  @IsIranianPhone()
  @IsNotEmpty({ message: 'شماره موبایل الزامی است' })
  phoneNumber: string;

  @ApiPropertyOptional({ example: 'sara@example.com' })
  @IsOptional()
  @Transform(trim)
  @IsEmail({}, { message: 'ایمیل معتبر نیست' })
  email?: string;

  // 2. phone verification
  @ApiProperty({ description: 'Token from auth/register/verify-otp' })
  @IsString()
  @IsNotEmpty({ message: 'توکن ثبت‌نام الزامی است' })
  registrationToken: string;

  // 3. professional info
  @ApiProperty({
    example: '12345',
    description: 'Veterinary medical council no.',
  })
  @IsCouncilNumber()
  medicalCouncilNumber: string;

  @ApiProperty({ example: 'جراحی' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'تخصص اصلی الزامی است' })
  @MaxLength(100)
  primarySpecialty: string;

  @ApiProperty({ example: 5, description: 'Years of experience' })
  @Type(() => Number)
  @IsInt({ message: 'سال‌های تجربه باید عدد صحیح باشد' })
  @Min(0)
  @Max(60)
  yearsOfExperience: number;

  @ApiProperty({ example: 'دانشگاه تهران' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'دانشگاه محل تحصیل الزامی است' })
  @MaxLength(150)
  university: string;

  @ApiProperty({ enum: VetPracticeMode })
  @IsEnum(VetPracticeMode, { message: 'نحوه فعالیت معتبر نیست' })
  practiceMode: VetPracticeMode;

  @ApiPropertyOptional({ example: 'تهران', description: 'Defaults to تهران' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  city?: string;

  // 4. password
  @ApiProperty({ example: 'SecurePass1!' })
  @IsStrongPassword()
  @IsString()
  @MaxLength(72, { message: 'رمز عبور حداکثر باید ۷۲ کاراکتر باشد' })
  password: string;

  // 5. terms
  @ApiProperty({ description: 'Must be true: the terms were accepted' })
  @Equals(true, { message: 'پذیرش قوانین و شرایط الزامی است' })
  acceptTerms: boolean;

  @ApiPropertyOptional({ description: 'Subscribe to news and updates' })
  @IsOptional()
  @IsBoolean()
  newsletter?: boolean;
}
