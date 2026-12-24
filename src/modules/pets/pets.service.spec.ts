import { vi } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { PetStatus } from '../../common/enums/pet-status.enum.js';
import { PetsService } from './pets.service.js';

const draft = {
  id: 'pet-1',
  ownerId: 'owner-1',
  status: PetStatus.DRAFT,
  name: 'پیشی',
  type: 'cat',
  gender: 'female',
  approximateAge: '2_to_4_years',
  weight: 4,
  height: 30,
};

function setup(pet: object) {
  const service = Object.create(PetsService.prototype) as PetsService;
  const conditions: string[] = [];
  const query = {
    update: () => query,
    set: () => query,
    where: () => query,
    andWhere: (sql: string) => {
      conditions.push(sql);
      return query;
    },
    execute: vi.fn().mockResolvedValue({ affected: 1 }),
  };
  Object.assign(service, {
    petsRepository: { createQueryBuilder: () => query },
    getOwnedPet: vi.fn().mockResolvedValue(pet),
    formatPetResponse: (value: object) => value,
  });
  return { service, conditions, query };
}

describe('PetsService.submit', () => {
  it('still asks a Pet owner for health, vaccination and food', async () => {
    const { service, query } = setup(draft);
    await expect(service.submit('owner-1', 'pet-1')).rejects.toThrow(
      /healthStatus, vaccinationStatus, foodType, mealsPerDay/,
    );
    expect(query.execute).not.toHaveBeenCalled();
  });

  it('lets an Admin leave them empty', async () => {
    const { service, conditions } = setup(draft);
    await service.submit('owner-1', 'pet-1', { allowUnknownCare: true });
    expect(conditions).toContain('"height" IS NOT NULL');
    expect(conditions).not.toContain('"vaccinationStatus" IS NOT NULL');
  });

  it('asks an Admin for the basics', async () => {
    const { service } = setup({ ...draft, weight: null });
    await expect(
      service.submit('owner-1', 'pet-1', { allowUnknownCare: true }),
    ).rejects.toThrow(BadRequestException);
  });
});
