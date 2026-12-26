/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-return, @typescript-eslint/no-unsafe-argument -- responses of a live API are untyped */
/**
 * Clinic patients against a RUNNING API with the dev seed applied.
 *
 *   npx vitest run --config ./vitest.config.e2e.ts clinic-patients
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

describe('Clinic patients (e2e, running API)', () => {
  it("adds an edited weight to the pet's history, once per day", async () => {
    const clinic = await signIn('09120000010');
    const vet = await signIn('09120000020');
    const list = async (side: string, auth: [string, string]) =>
      (
        (
          await api()
            .get(`/${side}/patients`)
            .query({ limit: 50 })
            .set(...auth)
            .expect(200)
        ).body as Body
      ).items as Body[];
    // The clinic's response has no history, so read it as the pet's Vet.
    const shared = new Set((await list('vet', vet)).map((pet) => pet.id));
    const pet = (await list('clinic', clinic)).find((p) => shared.has(p.id))!;
    const history = async () =>
      (
        (
          await api()
            .get(`/vet/patients/${pet.id}`)
            .set(...vet)
            .expect(200)
        ).body as Body
      ).weightHistory.map((w: Body) => w.weightKg) as number[];

    const weight = 5 + (Date.now() % 1000) / 1000;
    const edit = (value: number) =>
      api()
        .patch(`/clinic/patients/${pet.id}`)
        .set(...clinic)
        .send({ weight: value })
        .expect(200);
    await edit(weight);
    const once = await history();
    expect(once.at(-1)).toBe(weight);
    await edit(weight + 1);
    const twice = await history();
    expect(twice).toHaveLength(once.length);
    expect(twice.at(-1)).toBe(weight + 1);
  });

  it('returns and updates the health details the Vet Side has', async () => {
    const clinic = await signIn('09120000010');
    const get = async (path: string) =>
      (
        await api()
          .get(path)
          .set(...clinic)
          .expect(200)
      ).body as Body;
    const pet = (await get('/clinic/patients')).items[0] as Body;
    const before = await get(`/clinic/patients/${pet.id}`);
    expect(Array.isArray(before.weightHistory)).toBe(true);
    expect(Array.isArray(before.activeMedications)).toBe(true);
    expect(before).toHaveProperty('healthStatus');

    const after = (
      await api()
        .patch(`/clinic/patients/${pet.id}`)
        .set(...clinic)
        .send({ height: 31, color: 'نارنجی' })
        .expect(200)
    ).body as Body;
    expect(after).toMatchObject({ height: 31, color: 'نارنجی' });
  });
});
