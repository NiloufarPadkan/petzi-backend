import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { Matches } from 'class-validator';

/** Persian and Arabic digits to ASCII, without spaces or invisible direction marks. */
const normalizeCouncilNumber = ({ value }: { value: unknown }) =>
  typeof value === 'string'
    ? value
        .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
        .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
        .replace(/[\s\u200e\u200f\u061c]/g, '')
    : value;

/**
 * شماره نظام دامپزشکی: 4 to 7 digits, stored as ASCII. There is no public API to
 * look one up, so the format is all that can be checked.
 */
export const IsCouncilNumber = () =>
  applyDecorators(
    Transform(normalizeCouncilNumber),
    Matches(/^\d{4,7}$/, {
      message: 'شماره نظام دامپزشکی باید ۴ تا ۷ رقم باشد',
    }),
  );
