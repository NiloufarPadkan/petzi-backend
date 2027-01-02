import { vi } from 'vitest';
import { tehranToday } from '../../common/utils/tehran-time.js';
import { Pet } from '../pets/entities/pet.entity.js';
import { PetWeight } from './entities/pet-health.entities.js';
import { CLINIC_WEIGHT_NOTE, updatePatientPet } from './pet-weight.util.js';

describe('updatePatientPet', () => {
  const pet = { id: 'p', weight: 5 } as Pet;
  const save = async (changes: Partial<Pet>) => {
    const manager = { update: vi.fn(), delete: vi.fn(), insert: vi.fn() };
    const transaction = vi.fn((run: (m: typeof manager) => Promise<void>) =>
      run(manager),
    );
    await updatePatientPet(
      { transaction } as never,
      pet,
      changes,
      CLINIC_WEIGHT_NOTE,
    );
    return { ...manager, transaction };
  };

  it('records a new weight, replacing only its own entry of today', async () => {
    const { delete: remove, insert } = await save({ weight: 6 });
    const own = {
      petId: 'p',
      measuredAt: tehranToday(),
      note: CLINIC_WEIGHT_NOTE,
    };
    expect(remove).toHaveBeenCalledWith(PetWeight, own);
    expect(insert).toHaveBeenCalledWith(PetWeight, { ...own, weightKg: 6 });
  });

  it('adds nothing when the weight is unchanged or not part of the edit', async () => {
    for (const changes of [{ weight: 5 }, { allergies: 'x' }]) {
      const { update, insert } = await save(changes);
      expect(update).toHaveBeenCalled();
      expect(insert).not.toHaveBeenCalled();
    }
  });

  it('saves a cleared weight without touching its history', async () => {
    const { update, delete: remove, insert } = await save({ weight: null });
    expect(update).toHaveBeenCalledWith(Pet, 'p', { weight: null });
    expect(remove).not.toHaveBeenCalled();
    expect(insert).not.toHaveBeenCalled();
  });

  it('does nothing without changes', async () => {
    expect((await save({})).transaction).not.toHaveBeenCalled();
  });
});
