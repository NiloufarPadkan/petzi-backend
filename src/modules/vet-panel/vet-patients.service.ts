import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, MoreThanOrEqual, Repository } from 'typeorm';
import {
  Paginated,
  PaginationQueryDto,
  paginated,
} from '../../common/dto/pagination-query.dto.js';
import { ReservationStatus } from '../../common/enums/admin-panel.enums.js';
import { PetStatus } from '../../common/enums/pet-status.enum.js';
import { UserRole } from '../../common/enums/user-role.enum.js';
import { isUniqueViolation } from '../../common/utils/db-errors.js';
import { addDays, tehranToday } from '../../common/utils/tehran-time.js';
import { removeUploadUrls } from '../../common/utils/upload-cleanup.js';
import { normalizePhoneNumber } from '../../common/validators/is-iranian-phone.validator.js';
import { MAX_RECORD_IMAGES } from '../clinic-panel/clinic-panel.constants.js';
import {
  PetMedication,
  PetWeight,
} from '../pet-health/entities/pet-health.entities.js';
import {
  VET_WEIGHT_NOTE,
  updatePatientPet,
} from '../pet-health/pet-weight.util.js';
import { Pet } from '../pets/entities/pet.entity.js';
import { PetsService } from '../pets/pets.service.js';
import { Reservation } from '../reservations/entities/reservation.entity.js';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  User,
} from '../users/entities/user.entity.js';
import {
  VetAddPatientDto,
  VetCreateRecordDto,
  VetQueryPatientsDto,
  VetUpdatePatientDto,
  VetUpdateRecordDto,
} from './dto/vet-patients.dto.js';
import { VetPatientRecord } from './entities/vet-patient-record.entity.js';
import { VetPatient } from './entities/vet-patient.entity.js';
import type { VetContext } from './vet-panel.guard.js';

const VISIT_STATUSES = [
  ReservationStatus.PENDING,
  ReservationStatus.CONFIRMED,
  ReservationStatus.COMPLETED,
];

const UPCOMING_STATUSES = [
  ReservationStatus.PENDING,
  ReservationStatus.CONFIRMED,
];

/** The longest period the weight chart offers. */
const WEIGHT_HISTORY_DAYS = 365;

@Injectable()
export class VetPatientsService {
  constructor(
    @InjectRepository(Pet)
    private readonly petsRepository: Repository<Pet>,
    @InjectRepository(VetPatient)
    private readonly patientsRepository: Repository<VetPatient>,
    @InjectRepository(VetPatientRecord)
    private readonly recordsRepository: Repository<VetPatientRecord>,
    private readonly dataSource: DataSource,
    private readonly petsService: PetsService,
  ) {}

  async list(ctx: VetContext, query: VetQueryPatientsDto) {
    const qb = this.patientsQuery(ctx.vetId);
    if (query.search) {
      qb.andWhere(
        '(pet.name ILIKE :s OR owner.fullName ILIKE :s OR owner.phoneNumber ILIKE :s OR pet.microchipNumber ILIKE :s)',
        { s: `%${query.search}%` },
      );
    }
    if (query.type) qb.andWhere('pet.type = :type', { type: query.type });
    if (query.serviceName) {
      qb.andWhere(
        `EXISTS (SELECT 1 FROM reservations s WHERE s."petId" = pet.id AND s."vetId" = :vetId AND s."serviceName" = :serviceName AND s.status != :cancelled)`,
        {
          serviceName: query.serviceName,
          cancelled: ReservationStatus.CANCELLED,
        },
      );
    }
    if (query.sort === 'newest') {
      // Pets that are patients only through reservations have no list row,
      // so their last visit stands in for the date they were added.
      qb.orderBy(
        `COALESCE(vp."createdAt", (SELECT MAX(v."scheduledAt") FROM reservations v WHERE v."petId" = pet.id AND v."vetId" = :vetId AND v.status IN (:...visitStatuses)))`,
        'DESC',
        'NULLS LAST',
      )
        .addOrderBy('pet.id', 'ASC')
        .setParameter('visitStatuses', VISIT_STATUSES);
    } else {
      qb.orderBy('pet.name', 'ASC').addOrderBy('pet.id', 'ASC');
    }

    // Both joins are one-to-one, so rows are pets; `take` cannot order by an
    // expression.
    const [pets, total] = await qb
      .offset((query.page - 1) * query.limit)
      .limit(query.limit)
      .getManyAndCount();
    const visits = await this.visitStats(
      ctx.vetId,
      pets.map((pet) => pet.id),
    );
    return paginated(
      pets.map((pet) => ({
        id: pet.id,
        name: pet.name,
        photoUrl: pet.photoUrl,
        type: pet.type,
        breed: pet.breed,
        gender: pet.gender,
        birthDate: pet.birthDate,
        owner: this.ownerView(pet.owner),
        vaccinationStatus: pet.vaccinationStatus,
        visitCount: visits.get(pet.id)?.count ?? 0,
        lastVisitAt: visits.get(pet.id)?.last ?? null,
      })),
      total,
      query,
    );
  }

  async findOne(ctx: VetContext, petId: string) {
    const { pet, record } = await this.getPatientOrThrow(ctx.vetId, petId);
    const [reservations, recordCount, weights, medications, visits] =
      await Promise.all([
        this.dataSource.getRepository(Reservation).find({
          where: { vetId: ctx.vetId, petId },
          order: { scheduledAt: 'DESC' },
          take: 20,
        }),
        this.recordsRepository.count({ where: { vetId: ctx.vetId, petId } }),
        this.dataSource.getRepository(PetWeight).find({
          where: {
            petId,
            measuredAt: MoreThanOrEqual(
              addDays(tehranToday(), -WEIGHT_HISTORY_DAYS),
            ),
          },
          order: { measuredAt: 'ASC', createdAt: 'ASC' },
        }),
        this.dataSource.getRepository(PetMedication).find({
          where: { petId, isActive: true },
          order: { startDate: 'DESC' },
        }),
        this.visitStats(ctx.vetId, [petId]),
      ]);
    const stats = visits.get(petId);

    return {
      id: pet.id,
      name: pet.name,
      photoUrl: pet.photoUrl,
      type: pet.type,
      breed: pet.breed,
      gender: pet.gender,
      color: pet.color,
      birthDate: pet.birthDate,
      approximateAge: pet.approximateAge,
      weight: pet.weight,
      height: pet.height,
      healthStatus: pet.healthStatus,
      microchipNumber: pet.microchipNumber,
      underlyingDiseases: pet.underlyingDiseases,
      allergies: pet.allergies,
      medications: pet.medications,
      healthNotes: pet.healthNotes,
      vaccinationStatus: pet.vaccinationStatus,
      owner: this.ownerView(pet.owner),
      medicalNotes: record?.medicalNotes ?? null,
      firstVisitAt: stats?.first ?? record?.firstVisitAt ?? null,
      lastVisitAt: stats?.last ?? null,
      visitCount: stats?.count ?? 0,
      recordCount,
      weightHistory: weights.map((w) => ({
        weightKg: w.weightKg,
        measuredAt: w.measuredAt,
      })),
      activeMedications: medications.map((m) => ({
        id: m.id,
        name: m.name,
        dosage: m.dosage,
        frequency: m.frequency,
        startDate: m.startDate,
        endDate: m.endDate,
      })),
      reservations: reservations.map((r) => this.reservationView(r)),
    };
  }

  async listReservations(
    ctx: VetContext,
    petId: string,
    query: PaginationQueryDto,
  ) {
    await this.getPatientOrThrow(ctx.vetId, petId);
    const [reservations, total] = await this.dataSource
      .getRepository(Reservation)
      .createQueryBuilder('r')
      .where('r.vetId = :vetId AND r.petId = :petId', {
        vetId: ctx.vetId,
        petId,
      })
      .andWhere('(r.status NOT IN (:...upcoming) OR r.scheduledAt < :now)', {
        upcoming: UPCOMING_STATUSES,
        now: new Date(),
      })
      .orderBy('r.scheduledAt', 'DESC')
      .addOrderBy('r.id', 'ASC')
      .offset((query.page - 1) * query.limit)
      .limit(query.limit)
      .getManyAndCount();
    return paginated(
      reservations.map((r) => this.reservationView(r)),
      total,
      query,
    );
  }

  async add(ctx: VetContext, dto: VetAddPatientDto) {
    let petId: string;
    if (dto.petId) {
      const pet = await this.petsRepository.findOne({
        where: { id: dto.petId, status: PetStatus.ACTIVE },
      });
      if (!pet) throw new NotFoundException('پت یافت نشد');
      petId = pet.id;
    } else {
      if (!dto.pet || !dto.owner) {
        throw new BadRequestException('اطلاعات پت و صاحب پت الزامی است');
      }
      petId = await this.createPetWithOwner(dto);
    }

    const existing = await this.patientsRepository.findOne({
      where: { vetId: ctx.vetId, petId },
    });
    if (existing) {
      await this.patientsRepository.update(existing.id, {
        archivedAt: null,
        ...(dto.medicalNotes !== undefined
          ? { medicalNotes: dto.medicalNotes }
          : {}),
      });
    } else {
      await this.patientsRepository.save(
        this.patientsRepository.create({
          vetId: ctx.vetId,
          petId,
          medicalNotes: dto.medicalNotes ?? null,
        }),
      );
    }
    return this.findOne(ctx, petId);
  }

  async update(ctx: VetContext, petId: string, dto: VetUpdatePatientDto) {
    const { pet, record } = await this.getPatientOrThrow(ctx.vetId, petId);

    const petChanges: Partial<Pet> = {};
    for (const key of [
      'microchipNumber',
      'allergies',
      'underlyingDiseases',
      'medications',
      'weight',
      'height',
      'color',
    ] as const) {
      if (dto[key] !== undefined)
        Object.assign(petChanges, { [key]: dto[key] });
    }
    await updatePatientPet(this.dataSource, pet, petChanges, VET_WEIGHT_NOTE);

    if (dto.medicalNotes !== undefined) {
      if (record) {
        await this.patientsRepository.update(record.id, {
          medicalNotes: dto.medicalNotes,
        });
      } else {
        // The pet is a patient through its reservations; give it a row.
        await this.patientsRepository.save(
          this.patientsRepository.create({
            vetId: ctx.vetId,
            petId,
            medicalNotes: dto.medicalNotes,
          }),
        );
      }
    }
    return this.findOne(ctx, petId);
  }

  /** Replaces the pet's photo (and removes the old file), like the Admin upload. */
  async setPhoto(ctx: VetContext, petId: string, photoUrl: string) {
    try {
      const { pet } = await this.getPatientOrThrow(ctx.vetId, petId);
      await this.petsService.setPhoto(pet.ownerId, petId, photoUrl);
    } catch (error) {
      await removeUploadUrls([photoUrl]);
      throw error;
    }
    return this.findOne(ctx, petId);
  }

  /** Hides the patient from the list; reservations and records are kept. */
  async archive(ctx: VetContext, petId: string): Promise<void> {
    const { record } = await this.getPatientOrThrow(ctx.vetId, petId);
    if (record) {
      await this.patientsRepository.update(record.id, {
        archivedAt: new Date(),
      });
    } else {
      await this.patientsRepository.save(
        this.patientsRepository.create({
          vetId: ctx.vetId,
          petId,
          archivedAt: new Date(),
        }),
      );
    }
  }

  // ---- medical records ----

  async listRecords(
    ctx: VetContext,
    petId: string,
    query: PaginationQueryDto,
  ): Promise<Paginated<ReturnType<VetPatientsService['toRecordView']>>> {
    await this.getPatientOrThrow(ctx.vetId, petId);
    const [records, total] = await this.recordsRepository.findAndCount({
      where: { vetId: ctx.vetId, petId },
      order: { recordedAt: 'DESC' },
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    });
    return paginated(
      records.map((record) => this.toRecordView(record)),
      total,
      query,
    );
  }

  async getRecord(ctx: VetContext, petId: string, recordId: string) {
    return this.toRecordView(
      await this.getRecordOrThrow(ctx.vetId, petId, recordId),
    );
  }

  async createRecord(ctx: VetContext, petId: string, dto: VetCreateRecordDto) {
    await this.getPatientOrThrow(ctx.vetId, petId);
    const record = await this.recordsRepository.save(
      this.recordsRepository.create({
        vetId: ctx.vetId,
        petId,
        type: dto.type ?? 'visit',
        title: dto.title,
        recordedAt: new Date(dto.recordedAt),
        result: dto.result ?? null,
        aiSummary: dto.aiSummary ?? null,
        prescriptions: (dto.prescriptions ?? []).map((p) => ({
          name: p.name,
          dosage: p.dosage ?? null,
          instructions: p.instructions ?? null,
        })),
      }),
    );
    return this.getRecord(ctx, petId, record.id);
  }

  async updateRecord(
    ctx: VetContext,
    petId: string,
    recordId: string,
    dto: VetUpdateRecordDto,
  ) {
    const record = await this.getRecordOrThrow(ctx.vetId, petId, recordId);
    const changes: Partial<VetPatientRecord> = {};
    if (dto.type !== undefined) changes.type = dto.type;
    if (dto.title !== undefined) changes.title = dto.title;
    if (dto.recordedAt !== undefined)
      changes.recordedAt = new Date(dto.recordedAt);
    if (dto.result !== undefined) changes.result = dto.result;
    if (dto.aiSummary !== undefined) changes.aiSummary = dto.aiSummary;
    if (dto.prescriptions !== undefined) {
      changes.prescriptions = dto.prescriptions.map((p) => ({
        name: p.name,
        dosage: p.dosage ?? null,
        instructions: p.instructions ?? null,
      }));
    }
    if (Object.keys(changes).length > 0) {
      await this.recordsRepository.update(record.id, changes);
    }
    return this.getRecord(ctx, petId, recordId);
  }

  async deleteRecord(ctx: VetContext, petId: string, recordId: string) {
    const record = await this.getRecordOrThrow(ctx.vetId, petId, recordId);
    await this.recordsRepository.remove(record);
    if (record.images.length) await removeUploadUrls(record.images);
  }

  async addRecordImage(
    ctx: VetContext,
    petId: string,
    recordId: string,
    url: string,
  ) {
    const record = await this.getRecordOrThrow(ctx.vetId, petId, recordId);
    if (record.images.length >= MAX_RECORD_IMAGES) {
      await removeUploadUrls([url]);
      throw new BadRequestException(
        `حداکثر ${MAX_RECORD_IMAGES} تصویر مجاز است`,
      );
    }
    await this.recordsRepository.update(record.id, {
      images: [...record.images, url],
    });
    return this.getRecord(ctx, petId, recordId);
  }

  async removeRecordImage(
    ctx: VetContext,
    petId: string,
    recordId: string,
    index: number,
  ) {
    const record = await this.getRecordOrThrow(ctx.vetId, petId, recordId);
    const url = record.images[index];
    if (!url) throw new NotFoundException('تصویر یافت نشد');
    await this.recordsRepository.update(record.id, {
      images: record.images.filter((_, i) => i !== index),
    });
    await removeUploadUrls([url]);
    return this.getRecord(ctx, petId, recordId);
  }

  /** Ensures the pet is on the vet's patient list. */
  async assertPatient(ctx: VetContext, petId: string): Promise<void> {
    await this.getPatientOrThrow(ctx.vetId, petId);
  }

  // ---- helpers ----

  private patientsQuery(vetId: string) {
    return this.petsRepository
      .createQueryBuilder('pet')
      .innerJoinAndSelect('pet.owner', 'owner')
      .leftJoin(
        VetPatient,
        'vp',
        'vp."petId" = pet.id AND vp."vetId" = :vetId',
        { vetId },
      )
      .where('pet.status = :active', { active: PetStatus.ACTIVE })
      .andWhere('owner.deletedAt IS NULL')
      .andWhere('vp."archivedAt" IS NULL')
      .andWhere(
        `(vp.id IS NOT NULL OR EXISTS (SELECT 1 FROM reservations r WHERE r."petId" = pet.id AND r."vetId" = :vetId))`,
      );
  }

  private async getPatientOrThrow(vetId: string, petId: string) {
    const pet = await this.patientsQuery(vetId)
      .andWhere('pet.id = :petId', { petId })
      .getOne();
    if (!pet) throw new NotFoundException('بیمار یافت نشد');
    const record = await this.patientsRepository.findOne({
      where: { vetId, petId },
    });
    return { pet, record };
  }

  private async getRecordOrThrow(
    vetId: string,
    petId: string,
    recordId: string,
  ) {
    await this.getPatientOrThrow(vetId, petId);
    const record = await this.recordsRepository.findOne({
      where: { id: recordId, vetId, petId },
    });
    if (!record) throw new NotFoundException('سابقه پزشکی یافت نشد');
    return record;
  }

  private async visitStats(vetId: string, petIds: string[]) {
    const stats = new Map<string, { count: number; first: Date; last: Date }>();
    if (petIds.length === 0) return stats;
    const rows = await this.dataSource
      .getRepository(Reservation)
      .createQueryBuilder('r')
      .select('r.petId', 'petId')
      .addSelect('COUNT(*)', 'count')
      .addSelect('MIN(r.scheduledAt)', 'first')
      .addSelect('MAX(r.scheduledAt)', 'last')
      .where('r.vetId = :vetId AND r.petId IN (:...petIds)', { vetId, petIds })
      .andWhere('r.status IN (:...statuses)', { statuses: VISIT_STATUSES })
      .groupBy('r.petId')
      .getRawMany<{ petId: string; count: string; first: Date; last: Date }>();
    for (const row of rows) {
      stats.set(row.petId, {
        count: Number(row.count),
        first: row.first,
        last: row.last,
      });
    }
    return stats;
  }

  private async createPetWithOwner(dto: VetAddPatientDto): Promise<string> {
    const { pet, owner } = dto;
    const phoneNumber = normalizePhoneNumber(owner!.phoneNumber);
    try {
      return await this.dataSource.transaction(async (manager) => {
        let ownerUser = await manager.findOne(User, { where: { phoneNumber } });
        if (!ownerUser) {
          ownerUser = await manager.save(
            manager.create(User, {
              role: UserRole.USER,
              phoneNumber,
              fullName: owner!.fullName,
              email: owner!.email?.toLowerCase(),
              notificationPreferences: DEFAULT_NOTIFICATION_PREFERENCES,
            }),
          );
        } else if (ownerUser.role !== UserRole.USER) {
          throw new BadRequestException(
            'این شماره متعلق به حساب غیر از صاحب پت است',
          );
        }
        const created = await manager.save(
          manager.create(Pet, {
            ownerId: ownerUser.id,
            status: PetStatus.ACTIVE,
            ...pet,
          }),
        );
        return created.id;
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('شماره موبایل یا ایمیل قبلاً ثبت شده است');
      }
      throw error;
    }
  }

  private reservationView(r: Reservation) {
    return {
      id: r.id,
      code: `BK-${r.number}`,
      serviceName: r.serviceName,
      status: r.status,
      scheduledAt: r.scheduledAt,
      price: r.price,
    };
  }

  private ownerView(owner: User) {
    return {
      id: owner.id,
      fullName: owner.fullName,
      phoneNumber: owner.phoneNumber,
    };
  }

  private toRecordView(record: VetPatientRecord) {
    return {
      id: record.id,
      type: record.type,
      title: record.title,
      recordedAt: record.recordedAt,
      result: record.result,
      aiSummary: record.aiSummary,
      images: record.images,
      prescriptions: record.prescriptions,
      createdAt: record.createdAt,
    };
  }
}
