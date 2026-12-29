import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { vi } from 'vitest';
import { ClinicVerificationStatus } from '../../common/enums/clinic-enums.js';
import { UserRole } from '../../common/enums/user-role.enum.js';
import { OtpService } from '../otp/otp.service.js';
import { VetProfile } from '../vets/entities/vet-profile.entity.js';
import { ClinicMemberConsentService } from './clinic-member-consent.service.js';
import {
  ClinicMemberType,
  ClinicPermission,
} from './clinic-panel.constants.js';
import { ClinicPanelGuard, type ClinicContext } from './clinic-panel.guard.js';
import { ClinicTeamService } from './clinic-team.service.js';
import { ClinicJoinRequest } from './entities/clinic-join-request.entity.js';
import { ClinicMember } from './entities/clinic-member.entity.js';

const ctx: ClinicContext = {
  clinicId: 'clinic-1',
  userId: 'clinic-1',
  isManager: true,
  memberId: null,
  permissions: new Set(),
};
const PHONE = '09120000000';

const account = (role: UserRole, over: object = {}) => ({
  id: 'user-1',
  role,
  fullName: 'نگار',
  email: null,
  profilePictureUrl: null,
  isSuspended: false,
  ...over,
});

interface Options {
  user?: ReturnType<typeof account> | null;
  member?: { clinicId: string } | null;
  status?: ClinicVerificationStatus;
  token?: object | null;
  nodeEnv?: string;
}

/** The real OTP service over an in-memory table, so codes really verify. */
function otpService(nodeEnv: string) {
  type Row = Record<string, unknown> & { id: number; createdAt: Date };
  const rows: Row[] = [];
  const matches = (row: Row, where: Record<string, unknown>) =>
    Object.entries(where).every(
      ([key, value]) => key === 'createdAt' || row[key] === value,
    );
  const repository = {
    create: (data: object) => data,
    save: (data: object) => {
      rows.push({
        id: rows.length + 1,
        createdAt: new Date(),
        isUsed: false,
        failedAttempts: 0,
        ...data,
      });
      return Promise.resolve();
    },
    findOne: ({ where }: { where: Record<string, unknown> }) =>
      Promise.resolve(rows.findLast((row) => matches(row, where)) ?? null),
    update: (where: Record<string, unknown>, change: object) => {
      const found = rows.filter((row) => matches(row, where));
      for (const row of found) Object.assign(row, change);
      return Promise.resolve({ affected: found.length });
    },
  };
  const values: Record<string, unknown> = {
    nodeEnv,
    'jwt.secret': 'secret',
    'otp.expiresInSeconds': 120,
    'otp.resendCooldownSeconds': 60,
  };
  const config = { get: (key: string) => values[key] };
  return {
    service: new OtpService(repository as never, config as never),
    config,
    rows,
  };
}

function setup(opts: Options = {}) {
  const user = opts.user === undefined ? account(UserRole.USER) : opts.user;
  const otp = otpService(opts.nodeEnv ?? 'development');
  const clinics = {
    findOne: vi.fn().mockResolvedValue({
      userId: 'clinic-1',
      name: 'مهر',
      verificationStatus: opts.status ?? ClinicVerificationStatus.APPROVED,
    }),
  };
  const users = { findOne: vi.fn().mockResolvedValue(user) };
  const members = { findOne: vi.fn().mockResolvedValue(opts.member ?? null) };
  const vets = { findOne: vi.fn().mockResolvedValue(null) };
  const sms = { sendText: vi.fn().mockResolvedValue(undefined) };
  let spent = false;
  const token =
    opts.token === undefined
      ? { userId: 'user-1', clinicId: 'clinic-1' }
      : opts.token;
  const tokens = {
    issue: vi.fn().mockResolvedValue({ jti: 'token-1' }),
    peek: vi.fn(() => Promise.resolve(spent ? null : token)),
    consume: vi.fn(() => {
      const first = !spent;
      spent = true;
      return Promise.resolve(first ? token : null);
    }),
  };
  const manager = {
    create: vi.fn((_entity: unknown, data: object) => data),
    save: vi.fn().mockResolvedValue({ id: 'member-1' }),
    update: vi.fn(),
  };
  const dataSource = {
    transaction: vi.fn((work: (m: typeof manager) => unknown) => work(manager)),
  };
  const team = {
    roleToGrant: vi.fn().mockResolvedValue({ id: 'role-1' }),
    getMember: vi.fn().mockResolvedValue({ id: 'member-1' }),
  };
  const service = new ClinicMemberConsentService(
    clinics as never,
    users as never,
    members as never,
    vets as never,
    otp.service,
    sms as never,
    tokens as never,
    team as never,
    otp.config as never,
    dataSource as never,
  );
  return { service, sms, tokens, manager, team, rows: otp.rows };
}

const send = { phoneNumber: PHONE };
const add = { token: 'token-1', memberType: ClinicMemberType.SECRETARY };

describe('consent code', () => {
  const cases: [string, ReturnType<typeof account> | null, boolean][] = [
    ['an unknown number', null, false],
    ['a Pet owner', account(UserRole.USER), true],
    ['a Vet', account(UserRole.VET), true],
    ['clinic staff', account(UserRole.CLINIC_STAFF), true],
    ['an admin', account(UserRole.ADMIN), false],
    ['a clinic', account(UserRole.CLINIC), false],
    ['a pet shop', account(UserRole.PETSHOP), false],
    ['a shelter', account(UserRole.SHELTER), false],
    [
      'a suspended account',
      account(UserRole.USER, { isSuspended: true }),
      false,
    ],
  ];

  it.each(cases)(
    'answers %s like any other and texts only who can join',
    async (_name, user, texted) => {
      const { service, sms, rows } = setup({ user });
      const answer = await service.sendCode(ctx, send);

      expect(Object.keys(answer)).toEqual(['message', 'expiresIn', 'code']);
      expect(rows).toHaveLength(1);
      expect(sms.sendText).toHaveBeenCalledTimes(texted ? 1 : 0);
      if (texted)
        expect(sms.sendText.mock.calls[0]).toEqual([
          PHONE,
          expect.stringContaining(answer.code!),
        ]);
    },
  );

  it('does not echo the code in production, and waits the same for every number', async () => {
    for (const user of [null, account(UserRole.USER)]) {
      const { service } = setup({ user, nodeEnv: 'production' });
      expect(await service.sendCode(ctx, send)).not.toHaveProperty('code');
      await expect(service.sendCode(ctx, send)).rejects.toThrow(/ثانیه دیگر/);
    }
  });

  it('does not wait for the SMS, and voids the code when it fails', async () => {
    const { service, sms, rows } = setup();
    let fail!: (reason: Error) => void;
    sms.sendText.mockReturnValue(
      new Promise((_resolve, reject) => (fail = reject)),
    );
    await service.sendCode(ctx, send);
    expect(rows[0].isUsed).toBe(false);
    fail(new Error('down'));
    await vi.waitFor(() => expect(rows[0].isUsed).toBe(true));
  });

  it('needs an approved clinic for every step', async () => {
    const { service } = setup({ status: ClinicVerificationStatus.PENDING });
    for (const step of [
      service.sendCode(ctx, send),
      service.lookup(ctx, { ...send, code: '123456' }),
      service.addExisting(ctx, add),
    ])
      await expect(step).rejects.toBeInstanceOf(ForbiddenException);
  });
});

describe('lookup with the code', () => {
  const sent = async (opts: Options = {}) => {
    const world = setup(opts);
    const { code } = await world.service.sendCode(ctx, send);
    return { ...world, code: code! };
  };

  it('shows the person and issues a token bound to this clinic, once', async () => {
    const { service, tokens, code } = await sent();
    await expect(service.lookup(ctx, { ...send, code })).resolves.toEqual({
      fullName: 'نگار',
      email: null,
      profilePictureUrl: null,
      accountType: 'member',
      primarySpecialty: null,
      membership: null,
      token: 'token-1',
    });
    expect(tokens.issue).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'user-1', clinicId: 'clinic-1' }),
    );
    await expect(service.lookup(ctx, { ...send, code })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it("refuses a wrong code and another clinic's code", async () => {
    const { service, tokens, code } = await sent();
    const wrong = code === '111111' ? '222222' : '111111';
    await expect(
      service.lookup(ctx, { ...send, code: wrong }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.lookup({ ...ctx, clinicId: 'clinic-2' }, { ...send, code }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(tokens.issue).not.toHaveBeenCalled();
  });

  it('refuses an expired code and a sixth try', async () => {
    const expired = await sent();
    expired.rows[0].expiresAt = new Date(0);
    await expect(
      expired.service.lookup(ctx, { ...send, code: expired.code }),
    ).rejects.toBeInstanceOf(BadRequestException);

    const guessed = await sent();
    const wrong = guessed.code === '111111' ? '222222' : '111111';
    for (let attempt = 0; attempt < 5; attempt++)
      await guessed.service
        .lookup(ctx, { ...send, code: wrong })
        .catch(() => undefined);
    await expect(
      guessed.service.lookup(ctx, { ...send, code: guessed.code }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it.each([
    ['clinic-1', 'this_clinic'],
    ['clinic-9', 'other_clinic'],
  ])(
    'says where a member of %s already is, without a token',
    async (id, at) => {
      const { service, code } = await sent({ member: { clinicId: id } });
      await expect(
        service.lookup(ctx, { ...send, code }),
      ).resolves.toMatchObject({ membership: at, token: null });
    },
  );

  it('tells nothing about a number that cannot join', async () => {
    const { service, code } = await sent({ user: account(UserRole.ADMIN) });
    await expect(service.lookup(ctx, { ...send, code })).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});

describe('adding with the token', () => {
  it.each([UserRole.USER, UserRole.CLINIC_STAFF])(
    'adds a %s, keeps the role and ends pending requests',
    async (role) => {
      const { service, manager } = setup({ user: account(role) });
      await service.addExisting(ctx, add);

      expect(manager.save).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'user-1',
          memberType: 'secretary',
          roleId: 'role-1',
        }),
      );
      // Only the request is updated: the account is not touched.
      expect(manager.update.mock.calls.map((call) => call[0])).toEqual([
        ClinicJoinRequest,
      ]);
      expect(manager.update.mock.calls[0][1]).toEqual({
        vetId: 'user-1',
        status: 'pending',
      });
      expect(manager.create).toHaveBeenCalledWith(
        ClinicMember,
        expect.anything(),
      );
    },
  );

  it('adds a Vet as a Vet only, and lists the clinic on their profile', async () => {
    const user = account(UserRole.VET);
    await expect(
      setup({ user }).service.addExisting(ctx, add),
    ).rejects.toBeInstanceOf(BadRequestException);

    const { service, manager } = setup({ user });
    await service.addExisting(ctx, {
      ...add,
      memberType: ClinicMemberType.VET,
    });
    expect(manager.update).toHaveBeenCalledWith(
      VetProfile,
      { userId: 'user-1' },
      { clinicId: 'clinic-1', clinicName: 'مهر' },
    );
  });

  it('does not add anyone else as a Vet', async () => {
    const { service, tokens } = setup();
    await expect(
      service.addExisting(ctx, { ...add, memberType: ClinicMemberType.VET }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(tokens.consume).not.toHaveBeenCalled();
  });

  it.each([
    ['unknown, used or expired', null],
    ["another clinic's", { userId: 'user-1', clinicId: 'clinic-2' }],
  ])('refuses an %s token', async (_name, token) => {
    const { service, manager } = setup({ token });
    await expect(service.addExisting(ctx, add)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('spends the token once', async () => {
    const { service, manager } = setup();
    await service.addExisting(ctx, add);
    await expect(service.addExisting(ctx, add)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(manager.save).toHaveBeenCalledTimes(1);
  });

  it.each(['clinic-1', 'clinic-9'])(
    'refuses a member of %s',
    async (clinicId) => {
      const { service } = setup({ member: { clinicId } });
      await expect(service.addExisting(ctx, add)).rejects.toBeInstanceOf(
        ConflictException,
      );
    },
  );

  it('answers 409 when two adds race', async () => {
    const { service, manager } = setup();
    manager.save.mockRejectedValue(
      new QueryFailedError(
        'insert',
        [],
        Object.assign(new Error(), { code: '23505' }),
      ),
    );
    await expect(service.addExisting(ctx, add)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });
});

describe('Clinic panel guard', () => {
  const guard = (member: object | null) =>
    new ClinicPanelGuard(
      { getAllAndOverride: () => [] } as never,
      {
        findOne: vi.fn().mockResolvedValue({ activityStatus: 'active' }),
      } as never,
      { findOne: vi.fn().mockResolvedValue(member) } as never,
    );
  const request = { user: { sub: 'user-1', role: UserRole.USER } };
  const context = {
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => null,
    getClass: () => null,
  } as never;

  it('lets a Pet owner with an active membership in', async () => {
    await expect(
      guard({
        id: 'member-1',
        clinicId: 'clinic-1',
        role: null,
      }).canActivate(context),
    ).resolves.toBe(true);
  });

  // The query asks for an active one, so an inactive membership reads as none.
  it('turns away a Pet owner without one', async () => {
    await expect(guard(null).canActivate(context)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });
});

describe('removing and inviting', () => {
  const member = {
    id: 'member-2',
    userId: 'user-2',
    role: { permissions: [ClinicPermission.FINANCE_VIEW] },
  };
  function team(sms: object = {}) {
    const manager = { delete: vi.fn(), update: vi.fn() };
    const service = new ClinicTeamService(
      { findOne: vi.fn().mockResolvedValue(member) } as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {
        transaction: (work: (m: typeof manager) => unknown) => work(manager),
      } as never,
      sms as never,
    );
    return { service, manager };
  }
  const staff = (...permissions: string[]): ClinicContext => ({
    ...ctx,
    isManager: false,
    permissions: new Set(permissions),
  });

  it('needs the permissions of a member to remove them', async () => {
    const { service, manager } = team();
    await expect(
      service.removeMember(staff(ClinicPermission.MEMBERS_MANAGE), 'member-2'),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(manager.delete).not.toHaveBeenCalled();
    await service.removeMember(
      staff(ClinicPermission.FINANCE_VIEW),
      'member-2',
    );
    expect(manager.delete).toHaveBeenCalled();
  });
});
