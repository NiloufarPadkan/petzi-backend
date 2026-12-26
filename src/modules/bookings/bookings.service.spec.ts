import { vi } from 'vitest';
import { BookingsService } from './bookings.service.js';

function setup(stillOwned: boolean) {
  const reservations = {
    findOne: vi.fn().mockResolvedValue({
      id: 'r-1',
      ownerId: 'owner-1',
      petId: 'pet-1',
      vetId: 'vet-1',
      serviceName: 'ویزیت',
    }),
  };
  const pets = { exists: vi.fn().mockResolvedValue(stillOwned) };
  const providers = {
    findBookableVet: vi.fn().mockResolvedValue({ userId: 'vet-1' }),
    getVetServices: vi.fn().mockResolvedValue([]),
  };
  const availability = { nextAvailable: vi.fn().mockResolvedValue(null) };
  const service = new BookingsService(
    reservations as never,
    {} as never,
    pets as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    providers as never,
    availability as never,
    {} as never,
    {} as never,
  );
  return { service, pets };
}

describe('BookingsService.rebook', () => {
  it('keeps the pet the owner still has', async () => {
    const { service, pets } = setup(true);
    expect((await service.rebook('owner-1', 'r-1')).petId).toBe('pet-1');
    expect(pets.exists).toHaveBeenCalledWith({
      where: { id: 'pet-1', ownerId: 'owner-1' },
    });
  });

  it('leaves out a pet that was transferred away', async () => {
    const { service } = setup(false);
    expect((await service.rebook('owner-1', 'r-1')).petId).toBeNull();
  });
});
