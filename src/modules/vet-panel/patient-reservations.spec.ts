import 'reflect-metadata';
import { NotFoundException } from '@nestjs/common';
import { DataSource, SelectQueryBuilder } from 'typeorm';
import { vi } from 'vitest';
import { AppDataSource } from '../../config/data-source.js';
import { ReservationStatus } from '../../common/enums/admin-panel.enums.js';
import { Pet } from '../pets/entities/pet.entity.js';
import { ClinicPatientsService } from '../clinic-panel/clinic-patients.service.js';
import type { ClinicContext } from '../clinic-panel/clinic-panel.guard.js';
import { VetPatientsService } from './vet-patients.service.js';
import type { VetContext } from './vet-panel.guard.js';

let dataSource: DataSource;
let queries: { sql: string; params: unknown[] }[];
let entities: unknown[];

const vetCtx = { vetId: 'vet-1', userId: 'vet-1' } as VetContext;
const clinicCtx = { clinicId: 'clinic-1' } as ClinicContext;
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

function vetService() {
  return new VetPatientsService(
    dataSource.getRepository(Pet),
    none,
    none,
    dataSource,
    none,
  );
}

function clinicService() {
  return new ClinicPatientsService(
    dataSource.getRepository(Pet),
    none,
    none,
    none,
    none,
    dataSource,
    none,
  );
}

const scheduledAt = new Date('2025-03-01T08:00:00.000Z');
const visit = {
  id: 'r1',
  number: 4,
  serviceName: 'ویزیت',
  status: ReservationStatus.COMPLETED,
  scheduledAt,
  price: 450_000,
};

describe('patient past visits', () => {
  it('vet: only past visits of its patient, newest first, paginated', async () => {
    entities = [visit];
    const service = vetService();
    const patient = vi
      .fn()
      .mockResolvedValue({ pet: { id: 'p' }, record: null });
    Object.assign(service, { getPatientOrThrow: patient });

    const result = await service.listReservations(vetCtx, 'p', page);

    expect(patient).toHaveBeenCalledWith('vet-1', 'p');
    const [{ sql, params }] = queries;
    expect(sql).toContain('"r"."vetId" = ');
    expect(sql).toContain('"r"."petId" = ');
    expect(sql).toContain('NOT IN');
    expect(sql).toContain('"r"."scheduledAt" < ');
    expect(sql).toContain('ORDER BY "r"."scheduledAt" DESC, "r"."id" ASC');
    expect(sql).toContain('LIMIT 10 OFFSET 10');
    expect(params).toEqual(
      expect.arrayContaining([
        'vet-1',
        'p',
        ReservationStatus.PENDING,
        ReservationStatus.CONFIRMED,
      ]),
    );
    expect(result).toEqual({
      items: [
        {
          id: 'r1',
          code: 'BK-4',
          serviceName: 'ویزیت',
          status: ReservationStatus.COMPLETED,
          scheduledAt,
          price: 450_000,
        },
      ],
      total: 1,
      page: 2,
      limit: 10,
    });
  });

  it('clinic: scoped to clinic and includes the vet like the detail', async () => {
    const vet = { id: 'vet-1', fullName: 'دکتر سارا' };
    entities = [{ ...visit, vet }];
    const service = clinicService();
    const patient = vi
      .fn()
      .mockResolvedValue({ pet: { id: 'p' }, record: null });
    Object.assign(service, { getPatientOrThrow: patient });

    const result = await service.listReservations(clinicCtx, 'p', page);

    expect(patient).toHaveBeenCalledWith('clinic-1', 'p');
    const [{ sql, params }] = queries;
    expect(sql).toContain('"r"."clinicId" = ');
    expect(sql).toContain('"r"."petId" = ');
    expect(sql).toContain('LEFT JOIN "users" "vet"');
    expect(sql).toContain('ORDER BY "r"."scheduledAt" DESC, "r"."id" ASC');
    expect(sql).toContain('LIMIT 10 OFFSET 10');
    expect(params).toEqual(expect.arrayContaining(['clinic-1', 'p']));
    expect(result).toEqual({
      items: [
        {
          id: 'r1',
          code: 'BK-4',
          serviceName: 'ویزیت',
          status: ReservationStatus.COMPLETED,
          scheduledAt,
          price: 450_000,
          vet: { id: 'vet-1', fullName: 'دکتر سارا' },
        },
      ],
      total: 1,
      page: 2,
      limit: 10,
    });
  });

  it.each([
    ['vet', vetCtx, vetService],
    ['clinic', clinicCtx, clinicService],
  ])('%s: 404 for a pet that is not its patient', async (_side, ctx, make) => {
    const service = make();
    Object.assign(service, {
      getPatientOrThrow: vi
        .fn()
        .mockRejectedValue(new NotFoundException('بیمار یافت نشد')),
    });

    await expect(service.listReservations(ctx, 'p', page)).rejects.toThrow(
      'بیمار یافت نشد',
    );
    expect(queries).toEqual([]);
  });
});
