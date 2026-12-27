import 'reflect-metadata';
import ExcelJS from 'exceljs';
import { DataSource, SelectQueryBuilder } from 'typeorm';
import { vi } from 'vitest';
import { AppDataSource } from '../../config/data-source.js';
import { PetType } from '../../common/enums/pet-type.enum.js';
import { Pet } from '../pets/entities/pet.entity.js';
import { Reservation } from '../reservations/entities/reservation.entity.js';
import { ReservationsService } from '../reservations/reservations.service.js';
import { VetAnalyticsService } from '../vet-panel/vet-analytics.service.js';
import { VetPatientsService } from '../vet-panel/vet-patients.service.js';
import { VetReservationsService } from '../vet-panel/vet-reservations.service.js';
import { ClinicAnalyticsService } from './clinic-analytics.service.js';
import type { ClinicContext } from './clinic-panel.guard.js';
import { ClinicPatientsService } from './clinic-patients.service.js';
import { ClinicReservationsService } from './clinic-reservations.service.js';
import { sendReservationsXlsx } from './reservations-export.js';

/** Real query builders over the real entities; nothing reaches a database. */
let dataSource: DataSource;
let queries: { sql: string; params: unknown[] }[];
let entities: unknown[];
let rawOne: (sql: string) => object;

const ctx = { clinicId: 'clinic-1' } as ClinicContext;
const vet = { vetId: 'vet-1', userId: 'vet-1' };
const page = { page: 2, limit: 10 };
const none = undefined as never;

beforeAll(async () => {
  dataSource = new DataSource({
    type: 'postgres',
    entities: AppDataSource.options.entities,
  });
  await (
    dataSource as unknown as { buildMetadatas(): Promise<void> }
  ).buildMetadatas();
});

beforeEach(() => {
  queries = [];
  entities = [];
  rawOne = () => ({});
  const record = (qb: SelectQueryBuilder<object>) => {
    const [sql, params] = qb.getQueryAndParameters();
    queries.push({ sql, params });
    return sql;
  };
  const proto = SelectQueryBuilder.prototype;
  vi.spyOn(proto, 'getMany').mockImplementation(async function (this: never) {
    record(this);
    return entities as never;
  });
  vi.spyOn(proto, 'getManyAndCount').mockImplementation(async function (
    this: never,
  ) {
    record(this);
    return [entities, entities.length] as never;
  });
  vi.spyOn(proto, 'getRawMany').mockImplementation(async function (
    this: never,
  ) {
    record(this);
    return [] as never;
  });
  vi.spyOn(proto, 'getRawOne').mockImplementation(async function (this: never) {
    return rawOne(record(this)) as never;
  });
  vi.spyOn(proto, 'getCount').mockImplementation(async function (this: never) {
    record(this);
    return 0;
  });
});

afterEach(() => vi.restoreAllMocks());

const reservationsService = () =>
  new ReservationsService(
    dataSource.getRepository(Reservation),
    none,
    none,
    none,
    none,
    none,
    { getRepository: () => ({ find: async () => [] }) } as never,
    none,
  );

const patientServices = () => ({
  clinic: {
    list: (query: object) =>
      new ClinicPatientsService(
        dataSource.getRepository(Pet),
        none,
        none,
        none,
        none,
        dataSource,
        none,
      ).list(ctx, { ...page, sort: 'name', ...query }),
    column: 'clinicId',
    owner: 'clinic-1',
    link: 'cp',
  },
  vet: {
    list: (query: object) =>
      new VetPatientsService(
        dataSource.getRepository(Pet),
        none,
        none,
        dataSource,
        none,
      ).list(vet, { ...page, sort: 'name', ...query }),
    column: 'vetId',
    owner: 'vet-1',
    link: 'vp',
  },
});

describe('reservation list filters', () => {
  const query = {
    ...page,
    scope: 'all' as const,
    sort: 'newest' as const,
    serviceName: 'واکسیناسیون',
    petType: PetType.CAT,
  };

  it.each([
    [
      'clinic',
      () =>
        new ClinicReservationsService(reservationsService(), none, none).list(
          ctx,
          query,
        ),
      '"r"."clinicId" = ',
      'clinic-1',
    ],
    [
      'vet',
      () =>
        new VetReservationsService(
          reservationsService(),
          none,
          none,
          none,
        ).list(vet, query),
      '"r"."vetId" = ',
      'vet-1',
    ],
  ])('%s: service and pet type inside its own scope', async (...args) => {
    const [, list, scope, id] = args;
    await list();
    const [{ sql, params }] = queries;
    expect(sql).toContain(scope);
    expect(sql).toContain('"r"."serviceName" = ');
    expect(sql).toContain('"pet"."type" = ');
    expect(params).toEqual(
      expect.arrayContaining([id, 'واکسیناسیون', PetType.CAT]),
    );
  });

  it("gives items the pet's photo, type and breed", async () => {
    entities = [
      {
        id: 'r1',
        number: 7,
        status: 'confirmed',
        priority: 'normal',
        owner: { id: 'o', fullName: 'سارا', phoneNumber: '0912' },
        pet: {
          id: 'p',
          name: 'میشو',
          photoUrl: '/uploads/p.jpg',
          type: PetType.CAT,
          breed: 'پرشین',
        },
        vet: {
          id: 'v',
          fullName: 'دکتر',
          profilePictureUrl: '/uploads/v.jpg',
        },
        clinicId: null,
      },
    ];
    const { items } = await reservationsService().findAll(page);
    expect(items[0].pet).toEqual({
      id: 'p',
      name: 'میشو',
      photoUrl: '/uploads/p.jpg',
      type: PetType.CAT,
      breed: 'پرشین',
    });
    expect(items[0].vet?.profilePictureUrl).toBe('/uploads/v.jpg');
  });
});

describe.each(['clinic', 'vet'] as const)('%s patient list', (side) => {
  it('sorts by name by default, within its own patients', async () => {
    const { list, column, owner, link } = patientServices()[side];
    await list({});
    const [{ sql, params }] = queries;
    expect(sql).toContain(`${link}."${column}" = `);
    expect(sql).toContain(`r."${column}" = `);
    expect(sql).toContain('ORDER BY "pet"."name" ASC');
    expect(sql).toContain('LIMIT 10 OFFSET 10');
    expect(params).toContain(owner);
  });

  it('sorts newest by the date added, else by the last visit', async () => {
    const { list, column, link } = patientServices()[side];
    await list({ sort: 'newest' });
    expect(queries[0].sql).toMatch(
      new RegExp(
        `ORDER BY COALESCE\\(${link}\\."createdAt", \\(SELECT MAX\\(v\\."scheduledAt"\\) FROM reservations v WHERE v\\."petId" = "pet"\\."id" AND v\\."${column}" = \\$\\d+.*DESC NULLS LAST`,
      ),
    );
  });

  it('filters by a non-cancelled service booked here only', async () => {
    const { list, column, owner } = patientServices()[side];
    await list({ serviceName: 'جراحی' });
    const [{ sql, params }] = queries;
    expect(sql).toMatch(
      new RegExp(
        `s\\."${column}" = \\$\\d+ AND s\\."serviceName" = \\$\\d+ AND s\\.status != \\$\\d+`,
      ),
    );
    expect(params).toEqual(
      expect.arrayContaining([owner, 'جراحی', 'cancelled']),
    );
  });
});

describe('financial report', () => {
  const range = { from: '2026-11-11', to: '2026-11-20' };

  it('adds refunds, failures and change percentages, all scoped', async () => {
    let paid = 0;
    let refunds = 0;
    // Current period first, then the previous one.
    rawOne = (sql) => {
      if (sql.includes('gatewayFee'))
        return { revenue: '100', fees: '0', count: paid++ ? '4' : '6' };
      return refunds++
        ? { total: '200', count: '1' }
        : { total: '300', count: '2' };
    };
    entities = [
      {
        id: 't1',
        number: 3,
        status: 'refunded',
        finalAmount: 300,
        refundedAmount: 300,
        createdAt: new Date('2026-11-01T00:00:00Z'),
        paidAt: null,
        refundedAt: new Date('2026-11-12T00:00:00Z'),
        user: null,
        reservation: { serviceName: 'ویزیت', pet: { name: 'میشو' } },
      },
    ];

    const report = await new ClinicAnalyticsService(dataSource).financialReport(
      ctx,
      range,
    );

    expect(report).toMatchObject({
      refundedTotal: 300,
      refundCount: 2,
      transactionsChangePercent: 50,
      refundsChangePercent: 50,
    });
    expect(report.recentTransactions[0].petName).toBe('میشو');
    expect(report.failedTransactions[0].at).toEqual(entities[0]!['createdAt']);
    expect(report.refundedTransactions[0].at).toEqual(
      entities[0]!['refundedAt'],
    );
    for (const { sql, params } of queries) {
      expect(sql).toContain('"r"."clinicId" = ');
      expect(params).toContain('clinic-1');
    }
    expect(queries.some((q) => q.sql.includes('"primarySpecialty"'))).toBe(
      true,
    );
  });

  it('has null change percentages when the period before is empty', async () => {
    const report = await new ClinicAnalyticsService(dataSource).financialReport(
      ctx,
      range,
    );
    expect(report.transactionsChangePercent).toBeNull();
    expect(report.refundsChangePercent).toBeNull();
  });
});

describe('reservations export', () => {
  const range = { from: '2026-11-01', to: '2026-11-30' };

  it.each([
    [
      'clinic',
      () =>
        new ClinicAnalyticsService(dataSource).reservationsExport(ctx, range),
      '"r"."clinicId" = ',
      'clinic-1',
    ],
    [
      'vet',
      () => new VetAnalyticsService(dataSource).reservationRows(vet, range),
      '"r"."vetId" = ',
      'vet-1',
    ],
  ])('%s: only its own rows of the range', async (...args) => {
    const [, load, scope, id] = args;
    await load();
    const [{ sql, params }] = queries;
    expect(sql).toContain(scope);
    expect(sql).toContain('"r"."scheduledAt" >= ');
    expect(params).toContain(id);
  });

  it('refuses a range longer than the report allows', async () => {
    await expect(
      new ClinicAnalyticsService(dataSource).reservationsExport(ctx, {
        from: '2024-01-01',
        to: '2026-01-01',
      }),
    ).rejects.toThrow('366');
  });

  it('writes Persian headers and Tehran times', async () => {
    const res = { setHeader: vi.fn(), end: vi.fn() };
    await sendReservationsXlsx(res as never, {
      range: range as never,
      rows: [
        {
          number: 12,
          scheduledAt: new Date('2026-11-01T21:00:00Z'),
          serviceName: 'ویزیت',
          price: 500000,
          status: 'completed',
          pet: { name: 'میشو' },
          owner: { fullName: 'سارا' },
          vet: null,
        } as never,
      ],
    });

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(res.end.mock.calls[0][0]);
    const sheet = workbook.worksheets[0];
    const cells = (row: number) =>
      (sheet.getRow(row).values as unknown[]).slice(1);
    expect(cells(1)).toEqual([
      'کد رزرو',
      'تاریخ و ساعت',
      'پت',
      'صاحب پت',
      'خدمت',
      'دامپزشک',
      'مبلغ (تومان)',
      'وضعیت',
    ]);
    expect(cells(2)).toEqual([
      'BK-12',
      '2026-11-02 00:30',
      'میشو',
      'سارا',
      'ویزیت',
      '',
      500000,
      'انجام شده',
    ]);
    expect(res.setHeader).toHaveBeenCalledWith(
      'Content-Disposition',
      'attachment; filename="reservations-2026-11-01_2026-11-30.xlsx"',
    );
  });
});
