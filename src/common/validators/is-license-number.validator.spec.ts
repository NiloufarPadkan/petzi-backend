import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { RegisterClinicDto } from '../../modules/clinic-panel/dto/registration.dto.js';
import { CreateClinicDto } from '../../modules/clinics/dto/create-clinic.dto.js';

const read = (
  Dto: new () => { licenseNumber?: string },
  licenseNumber?: string,
) => {
  const dto = plainToInstance(Dto, { licenseNumber });
  const refused = validateSync(dto).some(
    (error) => error.property === 'licenseNumber',
  );
  return { value: dto.licenseNumber, refused };
};

describe.each([RegisterClinicDto, CreateClinicDto])(
  'license number of %o',
  (Dto) => {
    it.each([
      ['7', '7'],
      [' ۹۸۴۵۶۲ ', '984562'],
      ['٤٥٦', '456'],
    ])('stores %s as %s', (given, stored) => {
      expect(read(Dto, given)).toEqual({ value: stored, refused: false });
    });

    it.each(['', 'PV-1', 'ج-۹۸/۴۵۶۲', '-12', '1'.repeat(51)])(
      'refuses "%s"',
      (given) => expect(read(Dto, given).refused).toBe(true),
    );
  },
);

it('is required only at registration', () => {
  expect(read(RegisterClinicDto).refused).toBe(true);
  expect(read(CreateClinicDto).refused).toBe(false);
});
