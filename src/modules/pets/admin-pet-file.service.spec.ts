import { vi } from 'vitest';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  PetTransferReason,
  VaccineRecordStatus,
  VaccineType,
} from '../../common/enums/pet-file.enums.js';
import { UserRole } from '../../common/enums/user-role.enum.js';
import {
  AdminPetFileService,
  mergeRecentHistory,
  type PetHistoryItem,
} from './admin-pet-file.service.js';
import { AdminUpdatePetDto } from './dto/admin-pet-file.dto.js';
import { PetTransfer } from './entities/pet-transfer.entity.js';

const pet = { id: 'pet-1', ownerId: 'owner-1', owner: { id: 'owner-1' } };

function setup({
  found = pet as object | null,
  target = { id: 'owner-2', role: UserRole.USER, isSuspended: false } as
    object | null,
  upcoming = 0,
  isVet = true,
} = {}) {
  const manager = {
    findOne: vi.fn(async (entity: { name: string }) =>
      entity.name === 'Pet' ? found : target,
    ),
    count: vi.fn().mockResolvedValue(upcoming),
    update: vi.fn(),
    insert: vi.fn(),
  };
  const pets = { findOne: vi.fn().mockResolvedValue(found) };
  const vaccines = {
    create: vi.fn((value: object) => value),
    save: vi.fn(async (value: object) => ({ id: 'v1', ...value })),
    findOne: vi.fn().mockResolvedValue({ id: 'v1' }),
  };
  const users = { exists: vi.fn().mockResolvedValue(isVet) };
  const dataSource = {
    transaction: (run: (m: typeof manager) => Promise<void>) => run(manager),
  };
  const service = new AdminPetFileService(
    pets as never,
    vaccines as never,
    {} as never,
    {} as never,
    users as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    dataSource as never,
  );
  vi.spyOn(service, 'findDetail').mockResolvedValue({} as never);
  return { service, manager, vaccines };
}

const transfer = { newOwnerId: 'owner-2', reason: PetTransferReason.SALE };

describe('AdminPetFileService.transferOwner', () => {
  it('moves the pet and logs who did it and why', async () => {
    const { service, manager } = setup();
    await service.transferOwner('pet-1', transfer, 'admin-1');
    expect(manager.update).toHaveBeenCalledWith(
      expect.anything(),
      { id: 'pet-1' },
      { ownerId: 'owner-2' },
    );
    expect(manager.insert).toHaveBeenCalledWith(PetTransfer, {
      petId: 'pet-1',
      fromOwnerId: 'owner-1',
      toOwnerId: 'owner-2',
      adminId: 'admin-1',
      reason: PetTransferReason.SALE,
      notes: null,
    });
  });

  it.each([
    ['the current owner', { newOwnerId: 'owner-1' }, {}],
    ['a missing or deleted account', {}, { target: null }],
    [
      'a suspended account',
      {},
      { target: { role: UserRole.USER, isSuspended: true } },
    ],
    [
      'a vet account',
      {},
      { target: { role: UserRole.VET, isSuspended: false } },
    ],
  ])('refuses %s', async (_name, dto, options) => {
    const { service, manager } = setup(options);
    await expect(
      service.transferOwner('pet-1', { ...transfer, ...dto }, 'admin-1'),
    ).rejects.toThrow(BadRequestException);
    expect(manager.update).not.toHaveBeenCalled();
  });

  it('waits until upcoming reservations are cancelled or finished', async () => {
    const { service, manager } = setup({ upcoming: 1 });
    await expect(
      service.transferOwner('pet-1', transfer, 'admin-1'),
    ).rejects.toThrow(ConflictException);
    expect(manager.update).not.toHaveBeenCalled();
  });

  it('reports a missing pet', async () => {
    const { service } = setup({ found: null });
    await expect(
      service.transferOwner('pet-1', transfer, 'admin-1'),
    ).rejects.toThrow(NotFoundException);
  });
});

describe('AdminPetFileService.addVaccine', () => {
  const dose = {
    vaccineName: 'هاری',
    type: VaccineType.MANDATORY,
    vaccineDate: '2999-01-01',
    vetId: 'vet-1',
  };

  it('refuses a given dose dated in the future', async () => {
    const { service } = setup();
    await expect(service.addVaccine('pet-1', dose)).rejects.toThrow(
      BadRequestException,
    );
  });

  it('accepts a planned dose dated in the future', async () => {
    const { service, vaccines } = setup();
    await service.addVaccine('pet-1', {
      ...dose,
      status: VaccineRecordStatus.PENDING,
    });
    expect(vaccines.save).toHaveBeenCalled();
  });

  it('refuses an account that is not a vet', async () => {
    const { service } = setup({ isVet: false });
    await expect(
      service.addVaccine('pet-1', { ...dose, vaccineDate: '2020-01-01' }),
    ).rejects.toThrow(BadRequestException);
  });
});

describe('mergeRecentHistory', () => {
  const item = (id: string, date: string) =>
    ({ id, date }) as unknown as PetHistoryItem;

  it('keeps the newest three across visits and vaccines', () => {
    const merged = mergeRecentHistory(
      [item('r1', '2026-03-01'), item('r2', '2026-01-01')],
      [item('v1', '2026-04-01'), item('v2', '2026-02-01')],
    );
    expect(merged.map((entry) => entry.id)).toEqual(['v1', 'r1', 'v2']);
  });
});

describe('AdminUpdatePetDto.isNeutered', () => {
  const check = (body: object) =>
    validate(
      plainToInstance(AdminUpdatePetDto, body, {
        enableImplicitConversion: true,
      }),
    );

  it('takes booleans and null only', async () => {
    expect(await check({ isNeutered: false })).toHaveLength(0);
    expect(await check({ isNeutered: null })).toHaveLength(0);
    expect(await check({ isNeutered: 'false' })).toHaveLength(1);
  });
});
