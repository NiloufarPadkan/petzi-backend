import type { DataSource } from 'typeorm';
import { tehranToday } from '../../common/utils/tehran-time.js';
import { Pet } from '../pets/entities/pet.entity.js';
import { PetWeight } from './entities/pet-health.entities.js';

/** Who measured a weight entered on the Vet Side or Clinic Side, shown as its note. */
export const VET_WEIGHT_NOTE = 'ثبت توسط دامپزشک';
export const CLINIC_WEIGHT_NOTE = 'ثبت توسط کلینیک';

/**
 * Saves changes a Vet or Clinic makes to a patient. A new weight also joins the
 * pet's weight history, dated today; clearing it (null) leaves the history
 * alone. The note tells whose entry it is, so a same-day correction replaces
 * its own entry and never the Pet Owner's.
 */
export async function updatePatientPet(
  dataSource: DataSource,
  pet: Pet,
  changes: Partial<Pet>,
  note: string,
): Promise<void> {
  if (Object.keys(changes).length === 0) return;
  const { weight } = changes;
  const weighed = weight != null && weight !== pet.weight;
  await dataSource.transaction(async (manager) => {
    await manager.update(Pet, pet.id, changes);
    if (!weighed) return;
    const today = { petId: pet.id, measuredAt: tehranToday(), note };
    await manager.delete(PetWeight, today);
    await manager.insert(PetWeight, { ...today, weightKg: weight });
  });
}
