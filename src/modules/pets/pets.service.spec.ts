import { vi } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { PetStatus } from '../../common/enums/pet-status.enum.js';
import type { UpdatePetDto } from './dto/update-pet.dto.js';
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
    petsRepository: {
      createQueryBuilder: () => query,
      update: vi.fn().mockResolvedValue({ affected: 1 }),
    },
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

describe('PetsService date checks', () => {
  // 01:00 on 2 January in Tehran, still 1 January in UTC.
  beforeEach(() => {
    vi.useFakeTimers().setSystemTime(new Date('2026-01-01T21:30:00Z'));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const save = (dto: UpdatePetDto) => {
    const { service } = setup(draft);
    return service.update('owner-1', 'pet-1', dto, { allowActive: true });
  };

  it.each(['birthDate', 'lastDewormingDate'])(
    "accepts today's Tehran date as %s just after midnight",
    async (field) => {
      await expect(save({ [field]: '2026-01-02' })).resolves.toMatchObject({
        message: 'اطلاعات ذخیره شد',
      });
    },
  );

  it.each(['birthDate', 'lastDewormingDate'])(
    "refuses tomorrow's Tehran date as %s",
    async (field) => {
      await expect(save({ [field]: '2026-01-03' })).rejects.toThrow(
        /نمی‌تواند در آینده باشد/,
      );
    },
  );
});
