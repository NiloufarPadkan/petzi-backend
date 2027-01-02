/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-return, @typescript-eslint/no-unsafe-argument -- responses of a live API are untyped */
/**
 * Vet panel API end to end, against a RUNNING API with the dev seed applied
 * (docker compose dev stack; `API_URL` defaults to http://localhost:3000).
 *
 *   npx vitest run --config ./vitest.config.e2e.ts vet-panel
 *
 * Signs in by phone OTP (the dev API returns the code), then exercises every
 * `/vet/*` endpoint including create/update/delete, the clinic-side join
 * endpoints, and the vet self-registration flow.
 */
import { vi } from 'vitest';
import request from 'supertest';

const BASE = process.env.API_URL ?? 'http://localhost:3000';
const api = () => request(`${BASE}/api/v1`);

const PHONES = {
  owner: '09120000000',
  vet: '09120000020',
  vetIndependent: '09120000023',
  clinic: '09120000010',
};

type Body = Record<string, any>;

async function tokenFor(phoneNumber: string): Promise<string> {
  const sent = await api()
    .post('/auth/login/send-otp')
    .send({ phoneNumber })
    .expect(201);
  const verified = await api()
    .post('/auth/login/verify-otp')
    .send({ phoneNumber, code: (sent.body as Body).code })
    .expect(201);
  return (verified.body as Body).accessToken as string;
}

// 1x1 PNG
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAHnOcQAAAAABJRU5ErkJggg==',
  'base64',
);
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');

const uniqueDigits = () => String(Date.now()).slice(-8);
const futureSlot = (extraDays = 0, hour = 10, minute = 0) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + 30 + (Date.now() % 40) + extraDays);
  d.setUTCHours(hour, minute, 0, 0);
  return d.toISOString();
};
const ymd = (offsetDays: number) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d.toISOString().slice(0, 10);
};

describe('Vet panel (e2e, running API)', () => {
  vi.setConfig({ testTimeout: 60_000 });

  let vet: string;
  let owner: string;
  let clinic: string;
  let independent: string;
  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
  const V = (path: string) => `/vet${path}`;

  beforeAll(async () => {
    vet = await tokenFor(PHONES.vet);
    owner = await tokenFor(PHONES.owner);
    clinic = await tokenFor(PHONES.clinic);
    independent = await tokenFor(PHONES.vetIndependent);
  });

  describe('access control', () => {
    it('rejects missing tokens and non-vet roles', async () => {
      await api().get(V('/dashboard')).expect(401);
      await api().get(V('/dashboard')).set(auth(owner)).expect(403);
      await api().get(V('/dashboard')).set(auth(clinic)).expect(403);
    });
  });

  describe('dashboard', () => {
    it('returns the vet overview', async () => {
      const { body } = await api()
        .get(V('/dashboard?range=30d'))
        .set(auth(vet))
        .expect(200);
      const b = body as Body;
      expect(b.vet.fullName).toBeTruthy();
      expect(b.overview.total).toBeGreaterThan(0);
      expect(b.overview.revenueToday).toEqual(expect.any(Number));
      expect(b.needsAction.pendingReservations).toBeGreaterThan(0);
      expect(b.schedule.length).toBeGreaterThan(0);
      expect(b.financial.length).toBe(30);
      expect(b.reservations.statusDistribution).toHaveProperty('confirmed');
      await api().get(V('/dashboard?range=365d')).set(auth(vet)).expect(200);
      await api().get(V('/dashboard?range=1d')).set(auth(vet)).expect(400);
    });
  });

  describe('patients', () => {
    let petId: string;
    let newPetId: string;
    let recordId: string;

    it('lists, searches and filters', async () => {
      const all = (await api().get(V('/patients')).set(auth(vet)).expect(200))
        .body as Body;
      expect(all.total).toBeGreaterThanOrEqual(5);
      petId = all.items.find((p: Body) => p.name === 'میشو').id;

      const search = (
        await api()
          .get(V('/patients'))
          .query({ search: 'تدی' })
          .set(auth(vet))
          .expect(200)
      ).body as Body;
      expect(search.items.map((p: Body) => p.name)).toContain('تدی');
      const dogs = (
        await api()
          .get(V('/patients'))
          .query({ type: 'cat' })
          .set(auth(vet))
          .expect(200)
      ).body as Body;
      expect(dogs.items.every((p: Body) => p.type === 'cat')).toBe(true);
    });

    it('shows the patient detail', async () => {
      const { body } = await api()
        .get(V(`/patients/${petId}`))
        .set(auth(vet))
        .expect(200);
      const b = body as Body;
      expect(b.owner.phoneNumber).toBeTruthy();
      expect(b.weightHistory.length).toBeGreaterThan(0);
      expect(b.activeMedications.length).toBeGreaterThan(0);
      expect(b.reservations.length).toBeGreaterThan(0);
      expect(b.recordCount).toBeGreaterThan(0);
    });

    it('creates a patient with a new owner, updates and archives it', async () => {
      const phone = `0912${uniqueDigits().slice(-7)}`;
      const created = (
        await api()
          .post(V('/patients'))
          .set(auth(vet))
          .send({
            pet: {
              name: 'بیسکویت',
              type: 'dog',
              gender: 'male',
              breed: 'هاسکی',
            },
            owner: { fullName: 'صاحب تست', phoneNumber: phone },
            medicalNotes: 'یادداشت اولیه',
          })
          .expect(201)
      ).body as Body;
      newPetId = created.id;
      expect(created.name).toBe('بیسکویت');
      expect(created.medicalNotes).toBe('یادداشت اولیه');

      await api().post(V('/patients')).set(auth(vet)).send({}).expect(400);

      const updated = (
        await api()
          .patch(V(`/patients/${newPetId}`))
          .set(auth(vet))
          .send({ weight: 12.5, height: 40, medicalNotes: 'ویرایش شد' })
          .expect(200)
      ).body as Body;
      expect(updated.weight).toBe(12.5);
      expect(updated.height).toBe(40);
      expect(updated.medicalNotes).toBe('ویرایش شد');
    });

    it('adds an edited weight to the history, once per day', async () => {
      const edit = async (change: object) =>
        (
          (
            await api()
              .patch(V(`/patients/${newPetId}`))
              .set(auth(vet))
              .send(change)
              .expect(200)
          ).body as Body
        ).weightHistory.map((w: Body) => w.weightKg) as number[];
      expect(await edit({ height: 41 })).toEqual([12.5]);
      expect(await edit({ weight: 13 })).toEqual([13]);
      expect(await edit({ weight: 13 })).toEqual([13]);
    });

    it('manages medical records and their images', async () => {
      const created = (
        await api()
          .post(V(`/patients/${newPetId}/records`))
          .set(auth(vet))
          .send({
            title: 'سی‌تی اسکن',
            type: 'ct_scan',
            recordedAt: new Date().toISOString(),
            result: 'نرمال',
            prescriptions: [{ name: 'آموکسی‌سیلین', dosage: '۲ بار' }],
          })
          .expect(201)
      ).body as Body;
      recordId = created.id;
      expect(created.prescriptions).toHaveLength(1);

      const list = (
        await api()
          .get(V(`/patients/${newPetId}/records`))
          .set(auth(vet))
          .expect(200)
      ).body as Body;
      expect(list.total).toBe(1);

      await api()
        .patch(V(`/patients/${newPetId}/records/${recordId}`))
        .set(auth(vet))
        .send({ title: 'سی‌تی اسکن شکم' })
        .expect(200)
        .expect(({ body }) =>
          expect((body as Body).title).toBe('سی‌تی اسکن شکم'),
        );

      const withImage = (
        await api()
          .post(V(`/patients/${newPetId}/records/${recordId}/images`))
          .set(auth(vet))
          .attach('file', PNG, {
            filename: 'scan.png',
            contentType: 'image/png',
          })
          .expect(201)
      ).body as Body;
      expect(withImage.images).toHaveLength(1);
      await request(BASE).get(withImage.images[0]).expect(200);

      const upload = (filename: string, contentType: string, file: Buffer) =>
        api()
          .post(V(`/patients/${newPetId}/records/${recordId}/images`))
          .set(auth(vet))
          .attach('file', file, { filename, contentType });
      const withPdf = (
        await upload('report.pdf', 'application/pdf', PDF).expect(201)
      ).body as Body;
      expect(withPdf.images.at(-1)).toMatch(/\.pdf$/);
      await upload('note.txt', 'text/plain', Buffer.from('hi')).expect(400);
      // A file whose content does not match its type is refused too.
      await upload('fake.pdf', 'application/pdf', PNG).expect(400);
      await api()
        .delete(V(`/patients/${newPetId}/records/${recordId}/images/1`))
        .set(auth(vet))
        .expect(200);

      const afterDelete = (
        await api()
          .delete(V(`/patients/${newPetId}/records/${recordId}/images/0`))
          .set(auth(vet))
          .expect(200)
      ).body as Body;
      expect(afterDelete.images).toHaveLength(0);

      await api()
        .delete(V(`/patients/${newPetId}/records/${recordId}`))
        .set(auth(vet))
        .expect(204);
      await api()
        .get(V(`/patients/${newPetId}/records/${recordId}`))
        .set(auth(vet))
        .expect(404);
    });

    it("replaces the photo of the vet's own patient only", async () => {
      const upload = (
        token: string,
        filename = 'pet.png',
        contentType = 'image/png',
        file = PNG,
      ) =>
        api()
          .post(V(`/patients/${newPetId}/photo`))
          .set(auth(token))
          .attach('file', file, { filename, contentType });

      const first = (await upload(vet).expect(201)).body as Body;
      expect(first.photoUrl).toMatch(/^\/uploads\/pet-photos\//);
      await request(BASE).get(first.photoUrl).expect(200);

      const second = (await upload(vet).expect(201)).body as Body;
      expect(second.photoUrl).not.toBe(first.photoUrl);
      await request(BASE).get(first.photoUrl).expect(404);

      await upload(vet, 'report.pdf', 'application/pdf', PDF).expect(400);
      await upload(independent).expect(404);
      await upload(owner).expect(403);
    });

    it('archives the patient (kept out of the list) and hides foreign pets', async () => {
      await api()
        .delete(V(`/patients/${newPetId}`))
        .set(auth(vet))
        .expect(204);
      await api()
        .get(V(`/patients/${newPetId}`))
        .set(auth(vet))
        .expect(404);
      // a pet of the clinic that the vet never treated
      await api()
        .get(V('/patients/5eed0000-0000-4000-8009-000000000007'))
        .set(auth(vet))
        .expect(404);
    });
  });

  describe('reservations', () => {
    let petId: string;
    let createdId: string;
    let pendingId: string;

    it('lists with filters, today and calendar', async () => {
      const all = (
        await api().get(V('/reservations')).set(auth(vet)).expect(200)
      ).body as Body;
      expect(all.total).toBeGreaterThan(10);
      expect(
        all.items.every((r: Body) => r.vet?.fullName === 'دکتر سارا احمدی'),
      ).toBe(true);
      pendingId = all.items.find((r: Body) => r.status === 'pending')?.id;

      const pending = (
        await api()
          .get(V('/reservations'))
          .query({ status: 'pending' })
          .set(auth(vet))
          .expect(200)
      ).body as Body;
      expect(pending.items.length).toBeGreaterThanOrEqual(3);
      expect(pending.items.every((r: Body) => r.status === 'pending')).toBe(
        true,
      );

      const today = (
        await api()
          .get(V('/reservations'))
          .query({ scope: 'today' })
          .set(auth(vet))
          .expect(200)
      ).body as Body;
      expect(today.items.length).toBeGreaterThan(0);

      const range = (
        await api()
          .get(V('/reservations'))
          .query({ from: ymd(-3), to: ymd(0) })
          .set(auth(vet))
          .expect(200)
      ).body as Body;
      expect(range.items.length).toBeGreaterThan(0);

      const searched = (
        await api()
          .get(V('/reservations'))
          .query({ search: 'واکسین' })
          .set(auth(vet))
          .expect(200)
      ).body as Body;
      expect(searched.items.length).toBeGreaterThan(0);

      const calendar = (
        await api()
          .get(V('/reservations/calendar'))
          .query({ from: ymd(-7), to: ymd(14) })
          .set(auth(vet))
          .expect(200)
      ).body as Body;
      expect(calendar.days.length).toBeGreaterThan(0);
      expect(calendar.days[0]).toHaveProperty('byStatus');
      await api()
        .get(V('/reservations/calendar'))
        .query({ from: ymd(-7), to: ymd(300) })
        .set(auth(vet))
        .expect(400);

      const patients = (
        await api().get(V('/patients')).set(auth(vet)).expect(200)
      ).body as Body;
      petId = patients.items[0].id;
      expect(pendingId).toBeDefined();
    });

    it('creates, shows, edits, reschedules and changes the status', async () => {
      const created = (
        await api()
          .post(V('/reservations'))
          .set(auth(vet))
          .send({
            petId,
            serviceName: 'واکسیناسیون و چکاپ کلی',
            scheduledAt: futureSlot(),
            price: 250000,
            serviceDescription: 'بررسی وضعیت گوش',
          })
          .expect(201)
      ).body as Body;
      createdId = created.id;
      expect(created.status).toBe('confirmed');
      expect(created.vet.id).toBeTruthy();
      expect(created.pet.id).toBe(petId);

      await api()
        .post(V('/reservations'))
        .set(auth(vet))
        .send({
          petId,
          serviceName: 'تداخل',
          scheduledAt: created.scheduledAt,
        })
        .expect(409);
      await api()
        .post(V('/reservations'))
        .set(auth(vet))
        .send({ serviceName: 'بدون پت', scheduledAt: futureSlot(1) })
        .expect(400);
      await api()
        .post(V('/reservations'))
        .set(auth(vet))
        .send({
          petId: '5eed0000-0000-4000-8009-000000000007',
          serviceName: 'پت غریبه',
          scheduledAt: futureSlot(2),
        })
        .expect(404);

      await api()
        .get(V(`/reservations/${createdId}`))
        .set(auth(vet))
        .expect(200)
        .expect(({ body }) => {
          expect((body as Body).timeline.length).toBeGreaterThan(0);
        });

      const edited = (
        await api()
          .patch(V(`/reservations/${createdId}`))
          .set(auth(vet))
          .send({ price: 300000, serviceDescription: 'ویرایش شد' })
          .expect(200)
      ).body as Body;
      expect(edited.price).toBe(300000);
      expect(edited.serviceDescription).toBe('ویرایش شد');

      await api()
        .patch(V(`/reservations/${createdId}/time`))
        .set(auth(vet))
        .send({ scheduledAt: futureSlot(3, 12) })
        .expect(200);
      const done = (
        await api()
          .patch(V(`/reservations/${createdId}/status`))
          .set(auth(vet))
          .send({ status: 'completed' })
          .expect(200)
      ).body as Body;
      expect(done.status).toBe('completed');
      await api()
        .patch(V(`/reservations/${createdId}/status`))
        .set(auth(vet))
        .send({ status: 'cancelled' })
        .expect(400);

      const notes = (
        await api()
          .post(V(`/reservations/${createdId}/notes`))
          .set(auth(vet))
          .send({ text: 'یادداشت تست' })
          .expect(201)
      ).body as Body[];
      expect(notes).toHaveLength(1);
      await api()
        .delete(V(`/reservations/${createdId}/notes/${notes[0].id}`))
        .set(auth(vet))
        .expect(204);
    });

    it('accepts, declines and cancels requests', async () => {
      // two throwaway pending reservations
      const mk = async (extra: number) =>
        (
          (
            await api()
              .post(V('/reservations'))
              .set(auth(vet))
              .send({
                petId,
                serviceName: 'درخواست',
                scheduledAt: futureSlot(10 + extra, 9 + extra),
                status: 'pending',
              })
              .expect(201)
          ).body as Body
        ).id as string;
      const [a, d] = [await mk(0), await mk(1)];

      const accepted = (
        await api()
          .post(V(`/reservations/${a}/accept`))
          .set(auth(vet))
          .expect(200)
      ).body as Body;
      expect(accepted.status).toBe('confirmed');
      await api()
        .post(V(`/reservations/${a}/accept`))
        .set(auth(vet))
        .expect(400);

      await api()
        .post(V(`/reservations/${d}/decline`))
        .set(auth(vet))
        .send({})
        .expect(400);
      const declined = (
        await api()
          .post(V(`/reservations/${d}/decline`))
          .set(auth(vet))
          .send({ reason: 'زمان مناسب نیست' })
          .expect(200)
      ).body as Body;
      expect(declined.status).toBe('cancelled');
      expect(declined.cancelReason).toBe('زمان مناسب نیست');

      const cancelled = (
        await api()
          .post(V(`/reservations/${a}/cancel`))
          .set(auth(vet))
          .send({ reason: 'لغو توسط دامپزشک' })
          .expect(200)
      ).body as Body;
      expect(cancelled.status).toBe('cancelled');

      for (const id of [a, d, createdId]) {
        await api()
          .delete(V(`/reservations/${id}`))
          .set(auth(vet))
          .expect(204);
        await api()
          .get(V(`/reservations/${id}`))
          .set(auth(vet))
          .expect(404);
      }
    });

    it("cannot touch another vet's reservations", async () => {
      // a clinic-only reservation of vet 2 (seed): 404 for this vet
      const clinicList = (
        await api().get('/clinic/reservations').set(auth(clinic)).expect(200)
      ).body as Body;
      const foreign = clinicList.items.find(
        (r: Body) =>
          r.vet?.id !== undefined && r.vet.fullName !== 'دکتر سارا احمدی',
      );
      expect(foreign).toBeDefined();
      await api()
        .get(V(`/reservations/${foreign.id}`))
        .set(auth(vet))
        .expect(404);
      await api()
        .post(V(`/reservations/${foreign.id}/cancel`))
        .set(auth(vet))
        .send({ reason: 'x' })
        .expect(404);
      expect(pendingId).toBeDefined();
    });
  });

  describe('services', () => {
    it('creates, reads, updates and deletes a service', async () => {
      const list = (await api().get(V('/services')).set(auth(vet)).expect(200))
        .body as Body[];
      expect(list.length).toBeGreaterThanOrEqual(5);
      expect(list[0]).toHaveProperty('icon');

      const created = (
        await api()
          .post(V('/services'))
          .set(auth(vet))
          .send({
            name: 'اکوکاردیوگرافی',
            category: 'imaging',
            basePrice: 900000,
            durationMinutes: 45,
            icon: 'heart',
            description: 'تست',
          })
          .expect(201)
      ).body as Body;
      expect(created.icon).toBe('heart');
      await api()
        .post(V('/services'))
        .set(auth(vet))
        .send({ name: '' })
        .expect(400);

      await api()
        .get(V(`/services/${created.id}`))
        .set(auth(vet))
        .expect(200)
        .expect(({ body }) =>
          expect((body as Body).name).toBe('اکوکاردیوگرافی'),
        );

      const updated = (
        await api()
          .patch(V(`/services/${created.id}`))
          .set(auth(vet))
          .send({ basePrice: 950000, isActive: false })
          .expect(200)
      ).body as Body;
      expect(updated.basePrice).toBe(950000);
      expect(updated.isActive).toBe(false);

      await api()
        .delete(V(`/services/${created.id}`))
        .set(auth(vet))
        .expect(204);
      await api()
        .get(V(`/services/${created.id}`))
        .set(auth(vet))
        .expect(404);
    });
  });

  describe('reviews', () => {
    it('lists, summarises and replies', async () => {
      const list = (await api().get(V('/reviews')).set(auth(vet)).expect(200))
        .body as Body;
      expect(list.total).toBeGreaterThan(0);
      const summary = (
        await api().get(V('/reviews/summary')).set(auth(vet)).expect(200)
      ).body as Body;
      expect(summary.averageRating).toBeGreaterThan(0);
      const counts = Object.values(summary.ratingCounts as Body) as number[];
      expect(counts).toHaveLength(5);
      expect(counts.reduce((a, b) => a + b, 0)).toBe(summary.totalReviews);

      const target = list.items[0] as Body;
      const replied = (
        await api()
          .post(V(`/reviews/${target.id}/reply`))
          .set(auth(vet))
          .send({ reply: 'سپاس از لطف شما' })
          .expect(200)
      ).body as Body;
      expect(replied.reply).toBe('سپاس از لطف شما');
      await api()
        .post(V(`/reviews/${target.id}/reply`))
        .set(auth(vet))
        .send({ reply: '' })
        .expect(400);
    });
  });

  describe('working hours', () => {
    it('reads all days and sets one', async () => {
      const days = (
        await api().get(V('/working-hours')).set(auth(vet)).expect(200)
      ).body as Body[];
      expect(days).toHaveLength(7);
      const before = days[5];
      const set = (
        await api()
          .put(V('/working-hours/5'))
          .set(auth(vet))
          .send({
            isActive: true,
            morning: {
              enabled: true,
              startTime: '08:30',
              endTime: '12:30',
              maxAppointments: 8,
            },
            evening: { enabled: false },
          })
          .expect(200)
      ).body as Body;
      expect(set.morning.startTime).toBe('08:30');
      expect(set.state).toBe('half_day');
      await api()
        .put(V('/working-hours/5'))
        .set(auth(vet))
        .send({
          isActive: before.isActive,
          morning: { enabled: false },
          evening: { enabled: false },
        })
        .expect(200);
      await api()
        .put(V('/working-hours/9'))
        .set(auth(vet))
        .send({
          isActive: false,
          morning: { enabled: false },
          evening: { enabled: false },
        })
        .expect(400);
    });
  });

  describe('reports', () => {
    it('returns the financial and reservation reports', async () => {
      const fin = (
        await api()
          .get(V('/reports/financial'))
          .query({ from: ymd(-30), to: ymd(0) })
          .set(auth(vet))
          .expect(200)
      ).body as Body;
      expect(fin.totalRevenue).toBeGreaterThan(0);
      expect(fin.byService.length).toBeGreaterThan(0);
      expect(fin.recentTransactions.length).toBeGreaterThan(0);
      // The same figures a Clinic gets, for this Vet's Reservations only.
      expect(fin).toMatchObject({
        refundedTotal: expect.any(Number),
        refundCount: expect.any(Number),
        failedTransactions: expect.any(Array),
        refundedTransactions: expect.any(Array),
      });
      expect(fin).toHaveProperty('transactionsChangePercent');
      expect(fin).toHaveProperty('refundsChangePercent');
      expect(fin.recentTransactions[0]).toHaveProperty('petName');
      const others = (
        await api()
          .get(V('/reports/financial'))
          .query({ from: ymd(-30), to: ymd(0) })
          .set(auth(independent))
          .expect(200)
      ).body as Body;
      const ids = (report: Body) =>
        [
          ...report.recentTransactions,
          ...report.failedTransactions,
          ...report.refundedTransactions,
        ].map((row: Body) => row.id);
      expect(ids(others).filter((id) => ids(fin).includes(id))).toEqual([]);
      await api()
        .get(V('/reports/reservations/export'))
        .query({ from: ymd(-30), to: ymd(0) })
        .set(auth(vet))
        .expect(200)
        .expect('Content-Type', /spreadsheetml/);

      await api()
        .get(V('/reports/financial/export'))
        .query({ from: ymd(-30), to: ymd(0) })
        .set(auth(vet))
        .expect(200)
        .expect('Content-Type', /spreadsheetml/);

      const res = (
        await api()
          .get(V('/reports/reservations'))
          .query({ from: ymd(-30), to: ymd(0) })
          .set(auth(vet))
          .expect(200)
      ).body as Body;
      expect(res.total).toBeGreaterThan(0);
      expect(res.topServices.length).toBeGreaterThan(0);
      await api()
        .get(V('/reports/financial'))
        .query({ from: ymd(-1000), to: ymd(0) })
        .set(auth(vet))
        .expect(400);
    });
  });

  describe('profile and documents', () => {
    it('reads and updates the professional profile', async () => {
      const profile = (
        await api().get(V('/profile')).set(auth(vet)).expect(200)
      ).body as Body;
      expect(profile.medicalCouncilNumber).toBeTruthy();
      expect(profile).not.toHaveProperty('adminNotes');
      expect(profile.yearsOfExperience).toBe(13);

      const updated = (
        await api()
          .patch(V('/profile'))
          .set(auth(vet))
          .send({
            bio: 'بیوگرافی تست',
            yearsOfExperience: 14,
            instagram: 'dr.sara',
          })
          .expect(200)
      ).body as Body;
      expect(updated.bio).toBe('بیوگرافی تست');
      expect(updated.yearsOfExperience).toBe(14);
      await api()
        .patch(V('/profile'))
        .set(auth(vet))
        .send({
          bio: profile.bio,
          yearsOfExperience: 13,
          instagram: profile.instagram ?? undefined,
        })
        .expect(200);
      await api()
        .patch(V('/profile'))
        .set(auth(vet))
        .send({ verificationStatus: 'approved' })
        .expect(400);

      const withPhoto = (
        await api()
          .post(V('/profile/photo'))
          .set(auth(independent))
          .attach('file', PNG, { filename: 'me.png', contentType: 'image/png' })
          .expect(201)
      ).body as Body;
      expect(withPhoto.profilePictureUrl).toMatch(
        /^\/uploads\/profile-pictures\//,
      );
      const without = (
        await api()
          .delete(V('/profile/photo'))
          .set(auth(independent))
          .expect(200)
      ).body as Body;
      expect(without.profilePictureUrl).toBeNull();
    });

    it('uploads and deletes a document', async () => {
      const doc = (
        await api()
          .post(V('/documents'))
          .set(auth(independent))
          .field('title', 'کارت نظام')
          .attach('file', PDF, {
            filename: 'card.pdf',
            contentType: 'application/pdf',
          })
          .expect(201)
      ).body as Body;
      expect(doc.status).toBe('pending');
      const list = (
        await api().get(V('/documents')).set(auth(independent)).expect(200)
      ).body as Body[];
      expect(list.map((d) => d.id)).toContain(doc.id);
      await api()
        .delete(V(`/documents/${doc.id}`))
        .set(auth(independent))
        .expect(204);
    });
  });

  describe('teams (join a team)', () => {
    let clinicId: string;
    const clinicNameOf = async (token: string) =>
      (
        (await api().get(V('/profile')).set(auth(token)).expect(200))
          .body as Body
      ).clinicName as string | null;

    it('shows the pending clinic invitation and own requests', async () => {
      const teams = (await api().get(V('/teams')).set(auth(vet)).expect(200))
        .body as Body;
      expect(teams.invitations.length).toBeGreaterThan(0);
      expect(teams.invitations[0].clinic.name).toBeTruthy();
      // The seeded vet is a member of the clinic their profile names.
      expect(teams.clinics).toHaveLength(1);
      expect(await clinicNameOf(vet)).toBe(teams.clinics[0].clinic.name);
    });

    it('joins by code: request, clinic approves, leave', async () => {
      await api()
        .post(V('/teams/join'))
        .set(auth(independent))
        .send({ code: 'PETZI-0000' })
        .expect(404);
      await api()
        .post(V('/teams/join'))
        .set(auth(independent))
        .send({})
        .expect(400);

      const code = (
        await api().get('/clinic/invite-code').set(auth(clinic)).expect(200)
      ).body as Body;
      expect(code.code).toMatch(/^PETZI-\d{4}$/);

      // a pending request from the seed may already exist: approve that one, else create it
      let pending = (
        await api()
          .get('/clinic/join-requests')
          .query({ status: 'pending' })
          .set(auth(clinic))
          .expect(200)
      ).body as Body[];
      let request = pending.find(
        (r) => r.vet.phoneNumber === PHONES.vetIndependent,
      );
      if (!request) {
        const created = (
          await api()
            .post(V('/teams/join'))
            .set(auth(independent))
            .send({ code: code.code.toLowerCase(), message: 'سلام' })
            .expect(201)
        ).body as Body;
        expect(created.status).toBe('pending');
        pending = (
          await api()
            .get('/clinic/join-requests')
            .query({ status: 'pending' })
            .set(auth(clinic))
            .expect(200)
        ).body as Body[];
        request = pending.find(
          (r) => r.vet.phoneNumber === PHONES.vetIndependent,
        );
      } else {
        await api()
          .post(V('/teams/join'))
          .set(auth(independent))
          .send({ code: code.code })
          .expect(409);
      }
      expect(request).toBeDefined();

      await api()
        .post(`/clinic/join-requests/${request!.id}/approve`)
        .set(auth(clinic))
        .expect(200);
      await api()
        .post(`/clinic/join-requests/${request!.id}/approve`)
        .set(auth(clinic))
        .expect(400);

      const teams = (
        await api().get(V('/teams')).set(auth(independent)).expect(200)
      ).body as Body;
      expect(teams.clinics).toHaveLength(1);
      clinicId = teams.clinics[0].clinic.id;
      expect(await clinicNameOf(independent)).toBe(
        teams.clinics[0].clinic.name,
      );

      await api()
        .delete(V(`/teams/${clinicId}`))
        .set(auth(independent))
        .expect(204);
      expect(await clinicNameOf(independent)).toBeNull();
      await api()
        .delete(V(`/teams/${clinicId}`))
        .set(auth(independent))
        .expect(404);
    });

    it('accepts and declines clinic invitations, cancels own request', async () => {
      const invite = async () => {
        await api()
          .post('/clinic/join-requests/invite')
          .set(auth(clinic))
          .send({ phoneNumber: PHONES.vetIndependent, message: 'دعوت' })
          .expect(201);
        const teams = (
          await api().get(V('/teams')).set(auth(independent)).expect(200)
        ).body as Body;
        return teams.invitations[0].id as string;
      };

      const first = await invite();
      await api()
        .post('/clinic/join-requests/invite')
        .set(auth(clinic))
        .send({ phoneNumber: PHONES.vetIndependent })
        .expect(409);
      await api()
        .post(V(`/teams/invitations/${first}/decline`))
        .set(auth(independent))
        .expect(200);

      const second = await invite();
      await api()
        .post(V(`/teams/invitations/${second}/accept`))
        .set(auth(independent))
        .expect(200);
      // this time the clinic removes the vet
      const team = (
        await api()
          .get('/clinic/team')
          .query({ limit: 100 })
          .set(auth(clinic))
          .expect(200)
      ).body as Body;
      const members = (team.items ?? team.members ?? team) as Body[];
      const member = members.find((m) =>
        JSON.stringify(m).includes(PHONES.vetIndependent),
      );
      await api()
        .delete(`/clinic/team/${member!.id}`)
        .set(auth(clinic))
        .expect(204);
      expect(await clinicNameOf(independent)).toBeNull();

      // leave a pending request behind (same state as the seed)
      const code = (
        await api().get('/clinic/invite-code').set(auth(clinic)).expect(200)
      ).body as Body;
      const req = (
        await api()
          .post(V('/teams/join'))
          .set(auth(independent))
          .send({ code: code.code })
          .expect(201)
      ).body as Body;
      await api()
        .post(V(`/teams/requests/${req.id}/cancel`))
        .set(auth(independent))
        .expect(200);
      const again = (
        await api()
          .post(V('/teams/join'))
          .set(auth(independent))
          .send({ code: code.code })
          .expect(201)
      ).body as Body;
      expect(again.status).toBe('pending');
    });
  });

  describe('registration', () => {
    it('registers a new vet through the professional sign-up flow', async () => {
      const phone = `0912${uniqueDigits().slice(-7)}`;
      const sent = await api()
        .post('/auth/register/send-otp')
        .send({ phoneNumber: phone })
        .expect(201);
      const verified = await api()
        .post('/auth/register/verify-otp')
        .send({ phoneNumber: phone, code: (sent.body as Body).code })
        .expect(201);
      const registrationToken = (verified.body as Body).registrationToken;
      const council = uniqueDigits().slice(-7);

      const dto = {
        firstName: 'سارا',
        lastName: 'تست‌زاده',
        phoneNumber: phone,
        registrationToken,
        medicalCouncilNumber: council,
        primarySpecialty: 'جراحی',
        yearsOfExperience: 5,
        university: 'دانشگاه تهران',
        practiceMode: 'independent',
        password: 'SecurePass1!',
        acceptTerms: true,
      };
      await api()
        .post(V('/register'))
        .send({ ...dto, acceptTerms: false })
        .expect(400);
      await api()
        .post(V('/register'))
        .send({ ...dto, password: 'weak' })
        .expect(400);
      const res = (await api().post(V('/register')).send(dto).expect(201))
        .body as Body;
      expect(res.accessToken).toBeTruthy();
      expect(res.user.role).toBe('vet');

      const profile = (
        await api().get(V('/profile')).set(auth(res.accessToken)).expect(200)
      ).body as Body;
      expect(profile.verificationStatus).toBe('pending');
      expect(profile.primarySpecialty).toBe('جراحی');
      expect(profile.yearsOfExperience).toBe(5);
      expect(profile.practiceMode).toBe('independent');
      expect(profile.fullName).toBe('سارا تست‌زاده');

      // new vet has an empty panel
      const dash = (
        await api().get(V('/dashboard')).set(auth(res.accessToken)).expect(200)
      ).body as Body;
      expect(dash.overview.total).toBe(0);
      expect(dash.next).toBeNull();

      // the registration token is single use
      await api().post(V('/register')).send(dto).expect(409);
    });
  });
});
