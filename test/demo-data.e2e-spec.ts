/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-return, @typescript-eslint/no-unsafe-argument -- responses of a live API are untyped */
/**
 * Backup and restore, owner activity and petshop reviews against a RUNNING API
 * after `npm run demo:reset`. The restore puts back a backup taken seconds
 * before, so other data stays as it was.
 *
 *   npx vitest run --config ./vitest.config.e2e.ts demo-data
 */
import { gunzipSync } from 'node:zlib';
import { vi } from 'vitest';
import request from 'supertest';

const BASE = process.env.API_URL ?? 'http://localhost:3000';
const api = () => request(`${BASE}/api/v1`);
const OWNER = '5eed0000-0000-4000-8001-000000000001';
const PETSHOP = '5eed0000-0000-4000-8030-000000000001';

type Body = Record<string, any>;

describe('Demo data (e2e, running API)', () => {
  vi.setConfig({ testTimeout: 60_000 });
  let auth: [string, string];
  const made: string[] = [];

  const get = async (path: string): Promise<any> =>
    (
      await api()
        .get(path)
        .set(...auth)
        .expect(200)
    ).body;

  beforeAll(async () => {
    const { body } = await api()
      .post('/auth/admin/login')
      .send({ username: 'e2eadmin', password: 'E2eAdmin!2026' })
      .expect(201);
    auth = ['authorization', `Bearer ${(body as Body).accessToken}`];
  });

  afterAll(async () => {
    for (const id of made) {
      await api()
        .delete(`/admin/settings/backup/${id}`)
        .set(...auth);
    }
  });

  it('brings changed, added and deleted records back', async () => {
    const before = await get(`/admin/petshops/${PETSHOP}`);
    const reviews = await get(`/admin/petshops/${PETSHOP}/reviews`);
    const { body: backup } = await api()
      .post('/admin/settings/backup/manual')
      .set(...auth)
      .send({ name: 'e2e' })
      .expect(201);
    made.push(backup.id);
    expect(backup.sizeBytes).toBeGreaterThan(1000);
    expect(backup.includes).toEqual(['database', 'uploads', 'settings']);

    await api()
      .patch(`/admin/petshops/${PETSHOP}`)
      .set(...auth)
      .send({ name: 'تغییر آزمایشی' })
      .expect(200);
    await api()
      .delete(`/admin/petshops/${PETSHOP}/reviews/${reviews.items[0].id}`)
      .set(...auth)
      .expect(204);
    expect((await get(`/admin/petshops/${PETSHOP}`)).name).not.toBe(
      before.name,
    );

    await api()
      .post('/admin/settings/backup/restore')
      .set(...auth)
      .send({ backupId: backup.id })
      .expect(204);

    expect(await get(`/admin/petshops/${PETSHOP}`)).toEqual(before);
    expect(await get(`/admin/petshops/${PETSHOP}/reviews`)).toEqual(reviews);
    // The state just before the restore is kept, once.
    const history = (await get('/admin/settings/backup/history')) as Body[];
    expect(history.filter((item) => item.tag === 'safety')).toHaveLength(1);
  });

  it('downloads a readable archive', async () => {
    const { body } = await api()
      .get(`/admin/settings/backup/${made[0]}/download`)
      .set(...auth)
      .buffer(true)
      .parse((res, done) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => done(null, Buffer.concat(chunks)));
      })
      .expect(200)
      .expect('content-type', /gzip/);
    const lines = gunzipSync(body as Buffer)
      .toString('utf8')
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line) as Body);
    const users = lines.find((line) => line.table === 'users');
    expect(JSON.parse(users?.rows as string).length).toBeGreaterThan(5);
  });

  it('rejects unknown parts, ids and signed-out callers', async () => {
    const post = (path: string, body: object) =>
      api()
        .post(`/admin/settings/backup/${path}`)
        .set(...auth)
        .send(body);
    await post('manual', { includes: ['logs'] }).expect(400);
    await post('manual', { includes: [] }).expect(400);
    await post('restore', { backupId: OWNER }).expect(404);
    await api().get('/admin/settings/backup/history').expect(401);
  });

  it("lists a pet owner's own records as activity, newest first", async () => {
    const { items } = await get(`/admin/users/${OWNER}/activities`);
    expect(items.length).toBeGreaterThan(0);
    const times = items.map((item: Body) => Date.parse(item.occurredAt));
    expect(times).toEqual([...times].sort((a, b) => b - a));

    const { body: user } = await api()
      .post('/admin/users')
      .set(...auth)
      .send({
        fullName: 'بدون فعالیت',
        phoneNumber: `0919${String(Date.now()).slice(-7)}`,
      })
      .expect(201);
    expect((await get(`/admin/users/${user.id}/activities`)).items).toEqual([]);
    await api()
      .delete(`/admin/users/${user.id}`)
      .set(...auth);
  });

  it('rates a petshop from its approved reviews only', async () => {
    const summary = await get(`/admin/petshops/${PETSHOP}/reviews/summary`);
    expect(summary).toMatchObject({
      averageRating: 4.5,
      totalReviews: 2,
      satisfactionPercent: 100,
      pendingReviews: 1,
    });
    const detail = await get(`/admin/petshops/${PETSHOP}`);
    expect(detail.rating).toEqual({ average: 4.5, count: 2 });
    expect(detail.stats).toEqual({ serviceCount: 2 });
  });
});
