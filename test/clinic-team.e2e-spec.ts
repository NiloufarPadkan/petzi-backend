/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-return, @typescript-eslint/no-unsafe-argument -- responses of a live API are untyped */
/**
 * Clinic team against a RUNNING API in development with the dev seed applied.
 * It adds and removes members, so use a throwaway database.
 *
 *   npx vitest run --config ./vitest.config.e2e.ts clinic-team
 */
import request from 'supertest';

const BASE = process.env.API_URL ?? 'http://localhost:3000';
const api = () => request(`${BASE}/api/v1`);
type Body = Record<string, any>;
type Auth = [string, string];

async function signIn(phoneNumber: string): Promise<[Auth, Body]> {
  const sent = await api().post('/auth/login/send-otp').send({ phoneNumber });
  const verified = await api()
    .post('/auth/login/verify-otp')
    .send({ phoneNumber, code: (sent.body as Body).code })
    .expect(201);
  const body = verified.body as Body;
  return [['authorization', `Bearer ${body.accessToken}`], body.user as Body];
}

/** A number nobody has: the run's time plus a counter. */
let counter = 0;
const freshPhone = () =>
  `0935${String(Date.now()).slice(-6)}${(counter++ % 10).toString()}`;

describe('Clinic team (e2e, running API)', () => {
  let clinic: Auth;
  const get = async (path: string, as = clinic, status = 200) =>
    (
      await api()
        .get(path)
        .set(...as)
        .expect(status)
    ).body as Body;
  const post = async (path: string, body: object, status: number) =>
    (
      await api()
        .post(path)
        .set(...clinic)
        .send(body)
        .expect(status)
    ).body as Body;
  const remove = (id: string) =>
    api()
      .delete(`/clinic/team/${id}`)
      .set(...clinic)
      .expect(204);
  /** The person reads the code to the manager. */
  const agree = async (phoneNumber: string) => {
    const sent = await post('/clinic/team/consent-code', { phoneNumber }, 200);
    return post('/clinic/team/lookup', { phoneNumber, code: sent.code }, 200);
  };

  beforeAll(async () => {
    [clinic] = await signIn('09120000010');
  });

  it('answers every number alike at the code step', async () => {
    const answers: Body[] = [];
    // A Pet owner, a clinic, a member and nobody.
    for (const phoneNumber of [
      '09120000002',
      '09120000011',
      '09120000030',
      freshPhone(),
    ]) {
      answers.push(
        await post('/clinic/team/consent-code', { phoneNumber }, 200),
      );
    }
    for (const answer of answers) {
      expect(Object.keys(answer).sort()).toEqual([
        'code',
        'expiresIn',
        'message',
      ]);
      expect(answer.message).toBe(answers[0].message);
      expect(answer.expiresIn).toBe(answers[0].expiresIn);
    }
    await post(
      '/clinic/team/lookup',
      { phoneNumber: '09120000002', code: '000000' },
      400,
    );
  });

  it('invites, removes and adds the same person again', async () => {
    const phoneNumber = freshPhone();
    const invite = {
      fullName: 'منشی آزمایشی',
      phoneNumber,
      memberType: 'secretary',
    };
    const invited = await post('/clinic/team/invite', invite, 201);
    expect(invited.smsSent).toBe(true);
    await remove(invited.id);

    const again = await post('/clinic/team/invite', invite, 409);
    expect(again.code).toBe('PHONE_REGISTERED');

    const found = await agree(phoneNumber);
    expect(found).toMatchObject({
      fullName: invite.fullName,
      accountType: 'member',
      membership: null,
    });
    const added = await post(
      '/clinic/team/add-existing',
      { token: found.token, memberType: 'secretary' },
      201,
    );
    expect(added.memberType).toBe('secretary');
    await post(
      '/clinic/team/add-existing',
      { token: found.token, memberType: 'secretary' },
      400,
    );
    expect(await agree(phoneNumber)).toMatchObject({
      membership: 'this_clinic',
      token: null,
    });
    await remove(added.id);
  });

  it('adds a Pet owner who keeps their role and can open the clinic', async () => {
    const phoneNumber = '09120000002';
    const [owner, before] = await signIn(phoneNumber);
    expect(before.role).toBe('user');
    await get('/clinic/profile', owner, 403);

    const found = await agree(phoneNumber);
    await post(
      '/clinic/team/add-existing',
      { token: found.token, memberType: 'vet' },
      400,
    );
    const added = await post(
      '/clinic/team/add-existing',
      { token: found.token, memberType: 'assistant' },
      201,
    );

    expect((await get('/auth/me', owner)).role).toBe('user');
    expect((await get('/clinic/profile', owner)).me.isManager).toBe(false);
    await get('/pets', owner);

    await remove(added.id);
    await get('/clinic/profile', owner, 403);
  });

  it('ends a Vet’s pending join request when adding them', async () => {
    const [vet, account] = await signIn('09120000023');
    const code = (await get('/clinic/invite-code')).code;
    const pending = (await get('/clinic/join-requests?status=pending')) as any;
    if (!pending.some((r: Body) => r.vet.phoneNumber === account.phoneNumber)) {
      await api()
        .post('/vet/teams/join')
        .set(...vet)
        .send({ code })
        .expect(201);
    }
    const found = await agree(account.phoneNumber);
    expect(found.accountType).toBe('vet');
    const added = await post(
      '/clinic/team/add-existing',
      { token: found.token, memberType: 'vet' },
      201,
    );
    const left = (await get('/clinic/join-requests?status=pending')) as any;
    expect(
      left.filter((r: Body) => r.vet.phoneNumber === account.phoneNumber),
    ).toEqual([]);
    await remove(added.id);
  });

  it('serves the list, profile and role description', async () => {
    const items = (await get('/clinic/team')).items as Body[];
    for (const item of items) {
      expect(item).toHaveProperty('workingHours');
      expect(item).toHaveProperty('primarySpecialty');
      expect(item).toHaveProperty('email');
    }
    const vet = items.find((item) => item.memberType === 'vet')!;
    const detail = await get(`/clinic/team/${vet.id}`);
    expect(Object.keys(detail.rating.distribution)).toHaveLength(5);
    expect(detail.performanceLast30Days).toHaveProperty('activePatients');

    const role = await post(
      '/clinic/roles',
      {
        name: `آزمایشی ${Date.now()}`,
        description: 'توضیح',
        permissions: [],
      },
      201,
    );
    expect(role.description).toBe('توضیح');
    await api()
      .delete(`/clinic/roles/${role.id}`)
      .set(...clinic)
      .expect(204);
  });
});
