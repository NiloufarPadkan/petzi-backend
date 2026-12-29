/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-return, @typescript-eslint/no-unsafe-argument -- responses of a live API are untyped */
/**
 * List filters and report extras against a RUNNING API with the dev seed.
 *
 *   npx vitest run --config ./vitest.config.e2e.ts clinic-reports-extras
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

describe.each([
  ['clinic', '09120000010'],
  ['vet', '09120000020'],
])('%s lists and reports (e2e, running API)', (side, phone) => {
  let auth: [string, string];
  const get = async (path: string, query: Body = {}) =>
    (
      await api()
        .get(`/${side}/${path}`)
        .query(query)
        .set(...auth)
        .expect(200)
    ).body as Body;

  beforeAll(async () => {
    auth = await signIn(phone);
  });

  it('filters reservations by service and pet type', async () => {
    const all = (await get('reservations', { limit: 100 })).items as Body[];
    const sample = all.find((item) => item.pet)!;
    const query = {
      serviceName: sample.serviceName,
      petType: sample.pet.type,
      limit: 100,
    };
    const filtered = (await get('reservations', query)).items as Body[];
    expect(filtered.map((item) => item.id)).toContain(sample.id);
    for (const item of filtered) {
      expect(item.serviceName).toBe(sample.serviceName);
      expect(item.pet.type).toBe(sample.pet.type);
      expect(item.pet).toHaveProperty('photoUrl');
      expect(item.pet).toHaveProperty('breed');
    }
  });

  it('sorts and filters patients with matching totals', async () => {
    const all = await get('patients', { limit: 100 });
    const newest = await get('patients', { limit: 100, sort: 'newest' });
    expect(newest.total).toBe(all.total);
    const reservations = (await get('reservations', { limit: 100 }))
      .items as Body[];
    const sample = reservations.find(
      (item) => item.pet && item.status !== 'cancelled',
    )!;
    const filtered = await get('patients', {
      limit: 100,
      sort: 'newest',
      serviceName: sample.serviceName,
    });
    expect(filtered.total).toBe(filtered.items.length);
    expect(filtered.total).toBeLessThanOrEqual(all.total);
  });

  it('reports refunds and failures and exports reservations', async () => {
    const report = await get('reports/financial');
    expect(report.refundedTotal).toEqual(expect.any(Number));
    expect(report.refundCount).toEqual(expect.any(Number));
    expect(report.failedTransactions).toEqual(expect.any(Array));
    expect(report.refundedTransactions).toEqual(expect.any(Array));
    const file = await api()
      .get(`/${side}/reports/reservations/export`)
      .set(...auth)
      .expect(200);
    expect(file.headers['content-type']).toContain('spreadsheetml');
  });
});
