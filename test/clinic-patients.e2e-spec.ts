/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-return, @typescript-eslint/no-unsafe-argument -- responses of a live API are untyped */
/**
 * Clinic patients against a RUNNING API with the dev seed applied.
 *
 *   npx vitest run --config ./vitest.config.e2e.ts clinic-patients
 */
import { randomUUID } from 'node:crypto';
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

describe.each([
  ['clinic', '09120000010'],
  ['vet', '09120000020'],
])('%s patient (e2e, running API)', (side, phone) => {
  let auth: [string, string];
  const get = async (path: string, query: Body = {}) =>
    (
      await api()
        .get(`/${side}/patients${path}`)
        .query(query)
        .set(...auth)
        .expect(200)
    ).body as Body;
  const patients = async () => (await get('', { limit: 100 })).items as Body[];

  beforeAll(async () => {
    auth = await signIn(phone);
  });

  it('clears weight and height and keeps the weight history', async () => {
    let before: Body | undefined;
    for (const pet of await patients()) {
      const detail = await get(`/${pet.id}`);
      if (detail.weight !== null && detail.weightHistory.length) {
        before = detail;
        break;
      }
    }
    expect(before).toBeDefined();
    const patch = async (change: object) =>
      (
        await api()
          .patch(`/${side}/patients/${before!.id}`)
          .set(...auth)
          .send(change)
          .expect(200)
      ).body as Body;

    const cleared = await patch({ weight: null, height: null });
    expect(cleared.weight).toBeNull();
    expect(cleared.height).toBeNull();
    expect(cleared.weightHistory).toEqual(before!.weightHistory);

    const restored = await patch({
      weight: before!.weight,
      height: before!.height,
    });
    expect(restored).toMatchObject({
      weight: before!.weight,
      height: before!.height,
    });
  });

  it('pages past visits, newest first', async () => {
    let petId: string | undefined;
    for (const pet of await patients()) {
      const visits = await get(`/${pet.id}/reservations`, { limit: 100 });
      for (const item of visits.items as Body[]) {
        const upcoming =
          ['pending', 'confirmed'].includes(item.status) &&
          Date.parse(item.scheduledAt) > Date.now();
        expect(upcoming).toBe(false);
      }
      if (visits.total >= 2) petId ??= pet.id;
    }
    expect(petId).toBeDefined();

    const page = (number: number) =>
      get(`/${petId}/reservations`, { limit: 1, page: number });
    const [first, second] = [await page(1), await page(2)];
    expect(first.items).toHaveLength(1);
    expect(second.items).toHaveLength(1);
    expect(second.total).toBe(first.total);
    expect(second.items[0].id).not.toBe(first.items[0].id);
    expect(Date.parse(first.items[0].scheduledAt)).toBeGreaterThanOrEqual(
      Date.parse(second.items[0].scheduledAt),
    );

    const detail = await get(`/${petId}`);
    const keys = (item: Body) => Object.keys(item).sort();
    expect(keys(first.items[0])).toEqual(keys(detail.reservations[0]));
  });

  it('answers 404 for the visits of an unknown pet', async () => {
    await api()
      .get(`/${side}/patients/${randomUUID()}/reservations`)
      .set(...auth)
      .expect(404);
  });
});
