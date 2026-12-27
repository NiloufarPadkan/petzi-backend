import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { InviteMemberDto } from '../../modules/clinic-panel/dto/team.dto.js';
import { RegisterVetDto } from '../../modules/vet-panel/dto/vet-registration.dto.js';
import { CreateVetDto } from '../../modules/vets/dto/create-vet.dto.js';
import { UpdateVetDto } from '../../modules/vets/dto/update-vet.dto.js';

const read = (
  Dto: new () => { medicalCouncilNumber?: string },
  medicalCouncilNumber?: string,
) => {
  const dto = plainToInstance(Dto, { medicalCouncilNumber });
  const refused = validateSync(dto).some(
    (error) => error.property === 'medicalCouncilNumber',
  );
  return { value: dto.medicalCouncilNumber, refused };
};

describe.each([InviteMemberDto, RegisterVetDto, CreateVetDto, UpdateVetDto])(
  'council number of %o',
  (Dto) => {
    it.each([
      ['1234', '1234'],
      [' ۱۲۳۴۵ ', '12345'],
      ['١٢٣٤٥٦', '123456'],
      ['1234567', '1234567'],
    ])('stores %s as %s', (given, stored) => {
      expect(read(Dto, given)).toEqual({ value: stored, refused: false });
    });

    it.each(['', '12', '123', '12345678', 'abcdef', '12a45', '-1234'])(
      'refuses "%s"',
      (given) => expect(read(Dto, given).refused).toBe(true),
    );
  },
);

it('stays optional for invites and updates', () => {
  expect(read(InviteMemberDto).refused).toBe(false);
  expect(read(UpdateVetDto).refused).toBe(false);
  expect(read(CreateVetDto).refused).toBe(true);
});
