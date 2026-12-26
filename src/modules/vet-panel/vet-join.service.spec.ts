import { vi } from 'vitest';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { ClinicJoinService } from '../clinic-panel/clinic-join.service.js';
import {
  JoinRequestOrigin,
  JoinRequestStatus,
} from '../clinic-panel/entities/clinic-join-request.entity.js';

function setup(opts: {
  clinicByCode?: object | null;
  member?: object | null;
  request?: object | null;
  pendingExists?: boolean;
}) {
  const requests = {
    findOne: vi.fn().mockResolvedValue(opts.request ?? null),
    exists: vi.fn().mockResolvedValue(opts.pendingExists ?? false),
    create: vi.fn((value: object) => value),
    save: vi.fn((value: object) =>
      Promise.resolve({ id: 'req-1', ...value }),
    ),
    update: vi.fn().mockResolvedValue(undefined),
  };
  const members = { findOne: vi.fn().mockResolvedValue(opts.member ?? null) };
  const clinics = {
    findOne: vi.fn().mockResolvedValue(opts.clinicByCode ?? null),
  };
  const service = new ClinicJoinService(
    requests as never,
    members as never,
    clinics as never,
    {} as never,
    {} as never,
    {} as never,
  );
  return { service, requests, members, clinics };
}

describe('ClinicJoinService (vet side)', () => {
  const clinic = { userId: 'clinic-1', name: 'آوا', inviteCode: 'PETZI-2486' };

  it('rejects an unknown invite code', async () => {
    const { service } = setup({ clinicByCode: null });
    await expect(
      service.requestByCode('vet-1', 'PETZI-0000'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('normalises the code and creates a pending vet request', async () => {
    const { service, clinics, requests } = setup({ clinicByCode: clinic });
    const result = await service.requestByCode('vet-1', ' petzi 2486 ', 'سلام');
    expect(clinics.findOne).toHaveBeenCalledWith({
      where: { inviteCode: 'PETZI-2486' },
    });
    expect(requests.save).toHaveBeenCalledWith(
      expect.objectContaining({
        clinicId: 'clinic-1',
        vetId: 'vet-1',
        origin: JoinRequestOrigin.VET,
      }),
    );
    expect(result.status).toBeUndefined(); // default applied by the database
    expect(result.clinic.name).toBe('آوا');
  });

  it('refuses a vet who already belongs to a clinic', async () => {
    const { service } = setup({
      clinicByCode: clinic,
      member: { clinicId: 'other' },
    });
    await expect(
      service.requestByCode('vet-1', 'PETZI-2486'),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('refuses a second pending request for the same clinic', async () => {
    const { service } = setup({ clinicByCode: clinic, pendingExists: true });
    await expect(
      service.requestByCode('vet-1', 'PETZI-2486'),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('declines an invitation only while it is pending', async () => {
    const pending = {
      id: 'req-1',
      status: JoinRequestStatus.PENDING,
      origin: JoinRequestOrigin.CLINIC,
    };
    const first = setup({ request: pending });
    await expect(
      first.service.declineInvitation('vet-1', 'req-1'),
    ).resolves.toEqual({ id: 'req-1', status: JoinRequestStatus.DECLINED });
    expect(first.requests.update).toHaveBeenCalled();

    const done = setup({
      request: { ...pending, status: JoinRequestStatus.APPROVED },
    });
    await expect(
      done.service.declineInvitation('vet-1', 'req-1'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('only finds invitations addressed to the vet', async () => {
    const { service, requests } = setup({ request: null });
    await expect(
      service.acceptInvitation('vet-1', 'req-1'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(requests.findOne).toHaveBeenCalledWith({
      where: { id: 'req-1', vetId: 'vet-1', origin: JoinRequestOrigin.CLINIC },
    });
  });
});
