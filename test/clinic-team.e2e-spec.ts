/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-return, @typescript-eslint/no-unsafe-argument -- responses of a live API are untyped */
/**
 * Clinic team extras against a RUNNING API with the dev seed applied.
 *
 *   npx vitest run --config ./vitest.config.e2e.ts clinic-team
 */
import request from 'supertest';

const BASE = process.env.API_URL ?? 'http://localhost:3000';
const api = () => request(`${BASE}/api/v1`);
type Body = Record<string, any>;

async function signIn(phoneNumber: string): Promise<[string, string]> {
  const sent = await api().post('/auth/login/send-otp').send({ phoneNumber });
  const verified = await api()
    .post('/auth/login/verify-otp')
    .send({ phoneNumber, code: (sent.body as Body).code })
    .expect(201);
  return ['authorization', `Bearer ${(verified.body as Body).accessToken}`];
}

describe('Clinic team (e2e, running API)', () => {
  it('serves the list, lookup, profile and role description', async () => {
    const clinic = await signIn('09120000010');
    const get = async (path: string) =>
      (
        await api()
          .get(path)
          .set(...clinic)
          .expect(200)
      ).body as Body;

    const items = (await get('/clinic/team')).items as Body[];
    for (const item of items) {
      expect(item).toHaveProperty('workingHours');
      expect(item).toHaveProperty('primarySpecialty');
      expect(item).toHaveProperty('email');
    }
    const vet = items.find((item) => item.memberType === 'vet')!;

    const found = await get(
      `/clinic/team/lookup?phoneNumber=${vet.user.phoneNumber}`,
    );
    expect(found).toMatchObject({ id: vet.user.id, alreadyMember: true });
    await api()
      .get('/clinic/team/lookup?phoneNumber=09999999999')
      .set(...clinic)
      .expect(404);

    const detail = await get(`/clinic/team/${vet.id}`);
    expect(Object.keys(detail.rating.distribution)).toHaveLength(5);
    expect(detail.performanceLast30Days).toHaveProperty('activePatients');

    const role = (
      await api()
        .post('/clinic/roles')
        .set(...clinic)
        .send({
          name: `آزمایشی ${Date.now()}`,
          description: 'توضیح',
          permissions: [],
        })
        .expect(201)
    ).body as Body;
    expect(role.description).toBe('توضیح');
    await api()
      .delete(`/clinic/roles/${role.id}`)
      .set(...clinic)
      .expect(204);
  });
});
