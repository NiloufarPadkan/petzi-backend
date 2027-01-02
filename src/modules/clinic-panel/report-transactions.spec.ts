import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { DataSource, SelectQueryBuilder } from 'typeorm';
import { vi } from 'vitest';
import { AppDataSource } from '../../config/data-source.js';
import { PaymentStatus } from '../../common/enums/admin-panel.enums.js';
import { VetAnalyticsService } from '../vet-panel/vet-analytics.service.js';
import type { VetContext } from '../vet-panel/vet-panel.guard.js';
import { ClinicAnalyticsService } from './clinic-analytics.service.js';
import {
  CLINIC_PANEL_PERMISSION_KEY,
  ClinicPermission,
} from './clinic-panel.constants.js';
import type { ClinicContext } from './clinic-panel.guard.js';
import { ReportTransactionsQueryDto } from './dto/reports.dto.js';
import { ClinicReportsController } from './insights.controllers.js';

let dataSource: DataSource;
let queries: { sql: string; params: unknown[] }[];
let entities: unknown[];

const ctx = { clinicId: 'clinic-1' } as ClinicContext;
const vet = { vetId: 'vet-1', userId: 'vet-1' } as VetContext;
const range = { from: '2026-11-01', to: '2026-11-30' };
const page = { page: 2, limit: 10 };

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
  vi.spyOn(SelectQueryBuilder.prototype, 'getManyAndCount').mockImplementation(
    async function (this: never) {
      const [sql, params] = (
        this as SelectQueryBuilder<object>
      ).getQueryAndParameters();
      queries.push({ sql, params });
      return [entities, entities.length] as never;
    },
  );
});

afterEach(() => vi.restoreAllMocks());

describe('ReportTransactionsQueryDto', () => {
  it('accepts the range and pagination keys together', async () => {
    const dto = plainToInstance(ReportTransactionsQueryDto, {
      ...range,
      page: '2',
      limit: '10',
    });

    expect(
      await validate(dto, {
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    ).toEqual([]);
    expect(dto).toMatchObject({ ...range, page: 2, limit: 10 });
  });
});

describe('report transactions', () => {
  const paidAt = new Date('2026-11-12T10:00:00.000Z');
  const createdAt = new Date('2026-11-12T09:00:00.000Z');
  const payment = {
    id: 't1',
    number: 3,
    status: PaymentStatus.SUCCESS,
    finalAmount: 300,
    refundedAmount: 0,
    paidAt,
    createdAt,
    user: { fullName: 'سارا' },
    reservation: {
      serviceName: 'ویزیت',
      pet: { name: 'میشو' },
    },
  };
  const item = {
    id: 't1',
    code: 'TX-3',
    status: PaymentStatus.SUCCESS,
    finalAmount: 300,
    refundedAmount: 0,
    serviceName: 'ویزیت',
    payer: 'سارا',
    petName: 'میشو',
    at: paidAt,
  };

  it('clinic: every status created in the range, newest first, paginated', async () => {
    entities = [payment];

    const result = await new ClinicAnalyticsService(
      dataSource,
    ).transactionsReport(ctx, { ...range, ...page });

    expect(result).toEqual({ items: [item], total: 1, ...page });
    const [{ sql, params }] = queries;
    expect(sql).toContain('"r"."clinicId" = ');
    expect(sql).toContain('"p"."createdAt" >= ');
    expect(sql).toContain('"p"."createdAt" < ');
    expect(sql).not.toContain('"p"."status" =');
    expect(sql).toContain('ORDER BY "p"."createdAt" DESC, "p"."id" ASC');
    expect(sql).toContain('LIMIT 10 OFFSET 10');
    expect(params).toEqual(expect.arrayContaining(['clinic-1']));
  });

  it('vet: scoped to its reservations through the clinic context', async () => {
    entities = [payment];

    const result = await new VetAnalyticsService(dataSource).transactions(vet, {
      ...range,
      ...page,
    });

    expect(result).toEqual({ items: [item], total: 1, ...page });
    const [{ sql, params }] = queries;
    expect(sql).toContain('"r"."vetId" = ');
    expect(sql).toContain('"p"."createdAt" >= ');
    expect(sql).toContain('"p"."createdAt" < ');
    expect(sql).toContain('ORDER BY "p"."createdAt" DESC, "p"."id" ASC');
    expect(params).toEqual(expect.arrayContaining(['vet-1']));
  });

  it('refuses a range longer than the report allows', async () => {
    await expect(
      new ClinicAnalyticsService(dataSource).transactionsReport(ctx, {
        from: '2024-01-01',
        to: '2026-01-01',
        ...page,
      }),
    ).rejects.toThrow('366');
  });

  it('guards the clinic route with finance view', () => {
    const handler = Object.getOwnPropertyDescriptor(
      ClinicReportsController.prototype,
      'transactions',
    )!.value as object;
    expect(Reflect.getMetadata(CLINIC_PANEL_PERMISSION_KEY, handler)).toEqual([
      ClinicPermission.FINANCE_VIEW,
    ]);
  });
});
