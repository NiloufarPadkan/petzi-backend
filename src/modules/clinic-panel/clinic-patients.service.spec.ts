import { vi } from 'vitest';
import { Pet } from '../pets/entities/pet.entity.js';
import type { ClinicContext } from './clinic-panel.guard.js';
import { ClinicPatientsService } from './clinic-patients.service.js';

describe('ClinicPatientsService clearing patient fields', () => {
  const ctx = { clinicId: 'clinic-1' } as ClinicContext;

  function setup() {
    const manager = { update: vi.fn(), delete: vi.fn(), insert: vi.fn() };
    const dataSource = {
      transaction: vi.fn((run: (m: typeof manager) => Promise<void>) =>
        run(manager),
      ),
    };
    const service = new ClinicPatientsService(
      {} as never,
      { update: vi.fn(), save: vi.fn() } as never,
      {} as never,
      {} as never,
      {} as never,
      dataSource as never,
      {} as never,
    );
    Object.assign(service, {
      getPatientOrThrow: () =>
        Promise.resolve({
          pet: { id: 'p', weight: 5, height: 40 },
          record: null,
        }),
      findOne: () => Promise.resolve({ id: 'p', weight: null, height: null }),
    });
    return { service, manager };
  }

  it.each([
    [{ weight: null }, { weight: null }],
    [{ height: null }, { height: null }],
    [
      { weight: null, height: null },
      { weight: null, height: null },
    ],
  ])(
    'stores %o as null without touching weight history',
    async (dto, expected) => {
      const { service, manager } = setup();

      await service.update(ctx, 'p', dto);

      expect(manager.update).toHaveBeenCalledWith(Pet, 'p', expected);
      expect(manager.delete).not.toHaveBeenCalled();
      expect(manager.insert).not.toHaveBeenCalled();
    },
  );
});
