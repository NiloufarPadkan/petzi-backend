import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { Matches } from 'class-validator';
import { normalizeNumberText } from './number-text.js';

/**
 * شماره نظام دامپزشکی: 4 to 7 digits, stored as ASCII. There is no public API to
 * look one up, so the format is all that can be checked.
 */
export const IsCouncilNumber = () =>
  applyDecorators(
    Transform(normalizeNumberText),
    Matches(/^\d{4,7}$/, {
      message: 'شماره نظام دامپزشکی باید ۴ تا ۷ رقم باشد',
    }),
  );
