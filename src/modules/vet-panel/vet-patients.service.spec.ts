import { vi } from 'vitest';
import { addDays, tehranToday } from '../../common/utils/tehran-time.js';
import { PetWeight } from '../pet-health/entities/pet-health.entities.js';
import type { VetContext } from './vet-panel.guard.js';
import { VetPatientsService } from './vet-patients.service.js';

describe('VetPatientsService weight history', () => {
  it('asks for every weight of the last year, not a fixed number', async () => {
    const weights = { find: vi.fn().mockResolvedValue([]) };
    const other = {
      find: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
    };
    const service = new VetPatientsService(
      other as never,
      other as never,
      other as never,
      {
        getRepository: (entity: unknown) =>
          entity === PetWeight ? weights : other,
      } as never,
      other as never,
    );
    Object.assign(service, {
      getPatientOrThrow: () => Promise.resolve({ pet: { id: 'p' } }),
      visitStats: () => Promise.resolve(new Map()),
      ownerView: () => null,
    });

    await service.findOne({ vetId: 'v' } as VetContext, 'p');

    const [options] = weights.find.mock.calls[0] as [
      {
        where: { measuredAt: { type: string; value: string } };
        order: object;
        take?: number;
      },
    ];
    expect(options.take).toBeUndefined();
    expect(options.where.measuredAt.type).toBe('moreThanOrEqual');
    expect(options.where.measuredAt.value).toBe(addDays(tehranToday(), -365));
    expect(options.order).toMatchObject({ measuredAt: 'ASC' });
  });
});

describe('VetPatientsService photo', () => {
  const url = '/uploads/pet-photos/new.png';
  const ctx = { vetId: 'v' } as VetContext;

  function setup(pet: object | null) {
    const query = {
      innerJoinAndSelect: () => query,
      leftJoin: () => query,
      where: () => query,
      andWhere: vi.fn(() => query),
      getOne: () => Promise.resolve(pet),
    };
    const petsService = { setPhoto: vi.fn().mockResolvedValue(undefined) };
    const service = new VetPatientsService(
      { createQueryBuilder: () => query } as never,
      { findOne: () => Promise.resolve(null) } as never,
      {} as never,
      {} as never,
      petsService as never,
    );
    Object.assign(service, {
      findOne: () => Promise.resolve({ id: 'p', photoUrl: url }),
    });
    return { service, petsService };
  }

  it("replaces the photo of the vet's own patient", async () => {
    const { service, petsService } = setup({ id: 'p', ownerId: 'o' });

    await expect(service.setPhoto(ctx, 'p', url)).resolves.toMatchObject({
      photoUrl: url,
    });
    expect(petsService.setPhoto).toHaveBeenCalledWith('o', 'p', url);
  });

  it("leaves a pet that is not the vet's patient alone", async () => {
    const { service, petsService } = setup(null);

    await expect(service.setPhoto(ctx, 'p', url)).rejects.toThrow(
      'بیمار یافت نشد',
    );
    expect(petsService.setPhoto).not.toHaveBeenCalled();
  });
});
