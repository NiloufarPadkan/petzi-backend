import { vi } from 'vitest';
import { RequestMethod, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UserRole } from '../../common/enums/user-role.enum.js';
import { Reservation } from '../reservations/entities/reservation.entity.js';
import { VetReview } from '../vets/entities/vet-review.entity.js';
import {
  CLINIC_PANEL_PERMISSION_KEY,
  ClinicPermission,
  DEFAULT_ROLES,
} from './clinic-panel.constants.js';
import type { ClinicContext } from './clinic-panel.guard.js';
import { ClinicTeamService } from './clinic-team.service.js';
import {
  CreateRoleDto,
  MemberShiftDto,
  UpdateRoleDto,
} from './dto/team.dto.js';
import { ClinicTeamController } from './team.controllers.js';

const ctx = (...permissions: string[]): ClinicContext => ({
  clinicId: 'clinic-1',
  userId: 'clinic-1',
  isManager: true,
  memberId: null,
  permissions: new Set(permissions),
});

const member = {
  id: 'member-1',
  clinicId: 'clinic-1',
  userId: 'vet-1',
  user: {
    id: 'vet-1',
    fullName: 'دکتر سارا',
    phoneNumber: '09120000020',
    profilePictureUrl: null,
    email: 'sara@example.com',
    lastLoginAt: null,
  },
  role: null,
  memberType: 'vet',
  isActive: true,
  workingHours: [
    {
      dayOfWeek: 0,
      isClosed: false,
      shifts: [{ start: '09:00', end: '13:00', maxAppointments: 8 }],
    },
  ],
  serviceIds: [],
};

/** A query builder whose chain methods record their calls. */
function builder(result: { many?: object[]; one?: object; count?: number }) {
  const qb: Record<string, ReturnType<typeof vi.fn>> = {};
  for (const name of [
    'select',
    'addSelect',
    'where',
    'andWhere',
    'groupBy',
    'innerJoin',
    'setParameter',
  ]) {
    qb[name] = vi.fn(() => qb);
  }
  qb.getRawMany = vi.fn().mockResolvedValue(result.many ?? []);
  qb.getRawOne = vi.fn().mockResolvedValue(result.one);
  qb.getCount = vi.fn().mockResolvedValue(result.count ?? 0);
  return qb;
}

function setup(
  opts: {
    user?: object | null;
    alreadyMember?: boolean;
    reservations?: object[];
  } = {},
) {
  const members = {
    find: vi.fn().mockResolvedValue([member]),
    findOne: vi.fn(({ where }: { where: { clinicId: string } }) =>
      Promise.resolve(where.clinicId === member.clinicId ? member : null),
    ),
    exists: vi.fn().mockResolvedValue(opts.alreadyMember ?? false),
  };
  const clinics = {
    findOne: vi.fn().mockResolvedValue({ createdAt: new Date(0) }),
  };
  const vets = {
    find: vi
      .fn()
      .mockResolvedValue([{ userId: 'vet-1', primarySpecialty: 'جراحی' }]),
    findOne: vi.fn().mockResolvedValue({ primarySpecialty: 'جراحی' }),
  };
  const users = {
    findOne: vi.fn().mockResolvedValue(opts.user ?? null),
    findOneByOrFail: vi.fn().mockResolvedValue({ id: 'clinic-1' }),
  };
  const activity = builder({
    one: { total: '7', cancelled: '2', patients: '3' },
  });
  const completed = builder({ count: 4 });
  const reservationBuilders = [completed, activity];
  const reservations = {
    createQueryBuilder: vi.fn(() => reservationBuilders.shift()),
    find: vi.fn().mockResolvedValue(opts.reservations ?? []),
  };
  const reviews = {
    createQueryBuilder: vi.fn(() =>
      builder({
        many: [
          { rating: 5, count: '2' },
          { rating: 4, count: '1' },
        ],
      }),
    ),
    find: vi.fn().mockResolvedValue([]),
  };
  const payments = {
    createQueryBuilder: vi.fn(() => builder({ one: { sum: '1000' } })),
  };
  const dataSource = {
    getRepository: vi.fn((entity: unknown) =>
      entity === Reservation
        ? reservations
        : entity === VetReview
          ? reviews
          : payments,
    ),
  };
  const service = new ClinicTeamService(
    members as never,
    {} as never,
    clinics as never,
    {} as never,
    vets as never,
    users as never,
    dataSource as never,
  );
  return { service, members, vets, users, reservations, activity };
}

const visit = {
  scheduledAt: new Date('2026-01-01'),
  pet: {
    id: 'pet-1',
    name: 'مکس',
    type: 'dog',
    breed: 'ژرمن',
    photoUrl: null,
    owner: {
      id: 'owner-1',
      fullName: 'علی',
      phoneNumber: '09120000000',
      profilePictureUrl: null,
      email: 'private@example.com',
    },
  },
};

describe('ClinicTeamService', () => {
  it('lists working hours, specialty and email with one profile query', async () => {
    const { service, members, vets } = setup();
    const { items } = await service.listMembers(ctx());

    expect(items[0]).toMatchObject({
      isManager: true,
      workingHours: [],
      primarySpecialty: null,
      email: null,
    });
    expect(items[1]).toMatchObject({
      workingHours: member.workingHours,
      primarySpecialty: 'جراحی',
      email: 'sara@example.com',
    });
    expect(vets.find).toHaveBeenCalledTimes(1);
    expect(members.find).toHaveBeenCalledWith(
      expect.objectContaining({ where: { clinicId: 'clinic-1' } }),
    );
  });

  it('finds a vet by phone number and says whether they are taken', async () => {
    const { service, users } = setup({
      user: {
        id: 'vet-1',
        role: UserRole.VET,
        fullName: 'دکتر سارا',
        profilePictureUrl: null,
        phoneNumber: '09120000020',
      },
      alreadyMember: true,
    });

    await expect(service.lookupVet('+989120000020')).resolves.toEqual({
      id: 'vet-1',
      fullName: 'دکتر سارا',
      profilePictureUrl: null,
      primarySpecialty: 'جراحی',
      alreadyMember: true,
    });
    expect(users.findOne).toHaveBeenCalledWith({
      where: { phoneNumber: '09120000020' },
    });
  });

  it.each([null, { id: 'u', role: UserRole.USER }])(
    'answers 404 when there is no such vet (%o)',
    async (user) => {
      const { service } = setup({ user });
      await expect(service.lookupVet('09120000000')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    },
  );

  it('counts stars, last 30 days activity and describes recent patients', async () => {
    const { service, activity } = setup({ reservations: [visit, visit] });
    const detail = await service.getMember(
      ctx(ClinicPermission.PATIENTS_VIEW),
      'member-1',
    );

    expect(detail.rating).toEqual({
      average: 4.7,
      count: 3,
      distribution: { '1': 0, '2': 0, '3': 0, '4': 1, '5': 2 },
    });
    expect(detail.performanceLast30Days).toEqual({
      completedReservations: 4,
      revenue: 1000,
      totalReservations: 7,
      cancelledReservations: 2,
      activePatients: 3,
    });
    expect(activity.where).toHaveBeenCalledWith(
      'r.clinicId = :clinicId AND r.vetId = :vetId',
      { clinicId: 'clinic-1', vetId: 'vet-1' },
    );
    expect(detail.recentPatients).toEqual([
      {
        id: 'pet-1',
        name: 'مکس',
        type: 'dog',
        breed: 'ژرمن',
        photoUrl: null,
        owner: {
          fullName: 'علی',
          phoneNumber: '09120000000',
          profilePictureUrl: null,
        },
        lastVisitAt: visit.scheduledAt,
      },
    ]);
  });

  it('hides patient owners without patients.view', async () => {
    const { service, reservations } = setup({ reservations: [visit] });
    const detail = await service.getMember(ctx(), 'member-1');

    expect(detail.recentPatients[0].owner).toBeNull();
    expect(reservations.find).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { clinicId: 'clinic-1', vetId: 'vet-1' },
        relations: { pet: true },
      }),
    );
  });

  it("does not show another clinic's member", async () => {
    const { service } = setup();
    await expect(
      service.getMember({ ...ctx(), clinicId: 'clinic-2' }, 'member-1'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('Clinic team request rules', () => {
  const errorsOf = async (type: new () => object, plain: object) =>
    (await validate(plainToInstance(type, plain))).map((e) => e.property);

  it('accepts a shift capacity of 1 to 500, or none', async () => {
    const shift = { start: '09:00', end: '13:00' };
    for (const maxAppointments of [undefined, 1, 500]) {
      expect(
        await errorsOf(MemberShiftDto, { ...shift, maxAppointments }),
      ).toEqual([]);
    }
    for (const maxAppointments of [0, 501, 1.5, null]) {
      expect(
        await errorsOf(MemberShiftDto, { ...shift, maxAppointments }),
      ).toEqual(['maxAppointments']);
    }
  });

  it('limits a role description to 300 characters', async () => {
    const role = { name: 'نقش', permissions: [] };
    for (const type of [CreateRoleDto, UpdateRoleDto]) {
      expect(
        await errorsOf(type, { ...role, description: 'ا'.repeat(300) }),
      ).toEqual([]);
      expect(
        await errorsOf(type, { ...role, description: 'ا'.repeat(301) }),
      ).toEqual(['description']);
    }
  });

  it('describes every starter role', () => {
    for (const role of DEFAULT_ROLES) {
      expect(role.description.length).toBeGreaterThan(0);
      expect(role.description.length).toBeLessThanOrEqual(300);
    }
  });

  it('guards lookup with the members permission, ahead of :memberId', () => {
    const proto = ClinicTeamController.prototype;
    const lookup = Object.getOwnPropertyDescriptor(proto, 'lookup')!
      .value as object;
    expect(Reflect.getMetadata(CLINIC_PANEL_PERMISSION_KEY, lookup)).toEqual([
      ClinicPermission.MEMBERS_MANAGE,
    ]);
    expect(Reflect.getMetadata('method', lookup)).toBe(RequestMethod.GET);
    const routes = Object.getOwnPropertyNames(proto);
    expect(routes.indexOf('lookup')).toBeLessThan(routes.indexOf('get'));
  });
});
