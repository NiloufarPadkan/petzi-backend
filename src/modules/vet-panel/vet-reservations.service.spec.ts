import { vi } from 'vitest';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ReservationStatus } from '../../common/enums/admin-panel.enums.js';
import type { Reservation } from '../reservations/entities/reservation.entity.js';
import { VetReservationsService } from './vet-reservations.service.js';
import type { VetContext } from './vet-panel.guard.js';

const ctx: VetContext = { vetId: 'vet-1', userId: 'vet-1' };

function setup(found: Partial<Reservation> | null) {
  const shared = {
    changeStatus: vi.fn().mockResolvedValue({ id: 'r1' }),
    cancel: vi.fn().mockResolvedValue({ id: 'r1' }),
    create: vi.fn().mockResolvedValue({ id: 'new' }),
    findAll: vi.fn().mockResolvedValue({ items: [] }),
    remove: vi.fn().mockResolvedValue(undefined),
    update: vi.fn().mockResolvedValue({ id: 'r1' }),
  };
  const patients = { assertPatient: vi.fn().mockResolvedValue(undefined) };
  const reservations = { findOne: vi.fn().mockResolvedValue(found) };
  const pets = {
    findOneByOrFail: vi.fn().mockResolvedValue({ ownerId: 'owner-1' }),
  };
  const service = new VetReservationsService(
    shared as never,
    patients as never,
    reservations as never,
    pets as never,
  );
  return { service, shared, patients, reservations };
}

describe('VetReservationsService', () => {
  it('only reads reservations of the signed-in vet', async () => {
    const { service, reservations } = setup(null);
    await expect(service.findOne(ctx, 'r1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(reservations.findOne).toHaveBeenCalledWith({
      where: { id: 'r1', vetId: 'vet-1' },
    });
  });

  it('lists with the vet id forced into the search', async () => {
    const { service, shared } = setup(null);
    await service.list(ctx, {
      page: 1,
      limit: 10,
      scope: 'all',
      sort: 'newest',
      status: ReservationStatus.PENDING,
    });
    expect(shared.findAll).toHaveBeenCalledWith(
      expect.objectContaining({ vetId: 'vet-1', status: 'pending' }),
    );
  });

  it('accepts a pending request by confirming it', async () => {
    const { service, shared } = setup({ status: ReservationStatus.PENDING });
    await service.accept(ctx, 'r1');
    expect(shared.changeStatus).toHaveBeenCalledWith(
      'r1',
      ReservationStatus.CONFIRMED,
      'vet-1',
    );
  });

  it('refuses to accept or decline a request that is not pending', async () => {
    const { service, shared } = setup({ status: ReservationStatus.CONFIRMED });
    await expect(service.accept(ctx, 'r1')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(service.decline(ctx, 'r1', 'x')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(shared.changeStatus).not.toHaveBeenCalled();
    expect(shared.cancel).not.toHaveBeenCalled();
  });

  it('declines a pending request with the reason', async () => {
    const { service, shared } = setup({ status: ReservationStatus.PENDING });
    await service.decline(ctx, 'r1', 'زمان مناسب نیست');
    expect(shared.cancel).toHaveBeenCalledWith(
      'r1',
      'زمان مناسب نیست',
      'vet-1',
    );
  });

  it('creates a confirmed reservation for a patient, owned by the vet', async () => {
    const { service, shared, patients } = setup(null);
    await service.create(ctx, {
      petId: 'pet-1',
      serviceName: 'واکسیناسیون',
      scheduledAt: '2027-01-01T10:00:00.000Z',
    });
    expect(patients.assertPatient).toHaveBeenCalledWith(ctx, 'pet-1');
    expect(shared.create).toHaveBeenCalledWith(
      expect.objectContaining({
        ownerId: 'owner-1',
        vetId: 'vet-1',
        status: ReservationStatus.CONFIRMED,
      }),
      'vet-1',
    );
  });

  it('does not delete reservations that belong to another vet', async () => {
    const { service, shared } = setup(null);
    await expect(service.remove(ctx, 'r1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(shared.remove).not.toHaveBeenCalled();
  });
});
