import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { Matches, MaxLength } from 'class-validator';
import { normalizeNumberText } from './number-text.js';

/** شماره پروانه of a clinic: digits only, stored as ASCII. */
export const IsLicenseNumber = () =>
  applyDecorators(
    Transform(normalizeNumberText),
    Matches(/^\d+$/, { message: 'شماره پروانه باید فقط عدد باشد' }),
    MaxLength(50),
  );
