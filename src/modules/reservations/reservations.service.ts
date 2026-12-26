import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { Paginated, paginated } from '../../common/dto/pagination-query.dto.js';
import {
  PaymentStatus,
  ReservationPriority,
  ReservationStatus,
} from '../../common/enums/admin-panel.enums.js';
import { UserRole } from '../../common/enums/user-role.enum.js';
import { Clinic } from '../clinics/entities/clinic.entity.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { NotificationType } from '../../common/enums/owner-app.enums.js';
import { PetType } from '../../common/enums/pet-type.enum.js';
import { Payment } from '../payments/entities/payment.entity.js';
import { Pet } from '../pets/entities/pet.entity.js';
import { User } from '../users/entities/user.entity.js';
import {
  CreateReservationDto,
  QueryReservationsDto,
  ReservationPaymentStatus,
  RescheduleReservationDto,
  UpdateReservationDto,
} from './dto/reservation.dto.js';
import { ReservationEvent } from './entities/reservation-event.entity.js';
import { ReservationNote } from './entities/reservation-note.entity.js';
import { Reservation } from './entities/reservation.entity.js';

const ACTIVE_STATUSES = [
  ReservationStatus.PENDING,
  ReservationStatus.CONFIRMED,
];

export const RESERVATION_STATUS_LABELS: Record<ReservationStatus, string> = {
  [ReservationStatus.PENDING]: 'در انتظار تایید',
  [ReservationStatus.CONFIRMED]: 'تایید شده',
  [ReservationStatus.COMPLETED]: 'انجام شده',
  [ReservationStatus.CANCELLED]: 'لغو شده',
  [ReservationStatus.NO_SHOW]: 'عدم مراجعه',
};

export const PAYMENT_STATUS_LABELS: Record<ReservationPaymentStatus, string> = {
  [ReservationPaymentStatus.UNPAID]: 'پرداخت نشده',
  [ReservationPaymentStatus.PENDING]: 'در انتظار پرداخت',
  [ReservationPaymentStatus.PAID]: 'پرداخت شده',
  [ReservationPaymentStatus.REFUNDED]: 'مسترد شده',
};

export const PRIORITY_LABELS: Record<ReservationPriority, string> = {
  [ReservationPriority.NORMAL]: 'عادی',
  [ReservationPriority.URGENT]: 'فوری',
  [ReservationPriority.EMERGENCY]: 'اورژانسی',
};

/** The one payment state shown for a reservation, from all its payments. */
export function summarizePayments(payments: Payment[]): {
  status: ReservationPaymentStatus;
  paidAmount: number;
} {
  const paid = payments.filter(
    (p) =>
      p.status === PaymentStatus.SUCCESS ||
      p.status === PaymentStatus.REFUNDED,
  );
  const paidAmount = paid.reduce(
    (sum, p) => sum + p.finalAmount - p.refundedAmount,
    0,
  );
  let status = ReservationPaymentStatus.UNPAID;
  if (paid.some((p) => p.status === PaymentStatus.SUCCESS)) {
    status = ReservationPaymentStatus.PAID;
  } else if (paid.length > 0) {
    status = ReservationPaymentStatus.REFUNDED;
  } else if (payments.some((p) => p.status === PaymentStatus.PENDING)) {
    status = ReservationPaymentStatus.PENDING;
  }
  return { status, paidAmount };
}

const PET_TYPE_LABELS: Record<PetType, string> = {
  [PetType.CAT]: 'گربه',
  [PetType.DOG]: 'سگ',
  [PetType.RABBIT]: 'خرگوش',
  [PetType.BIRD]: 'پرنده',
  [PetType.HAMSTER]: 'همستر',
  [PetType.SNAKE]: 'مار',
  [PetType.OTHER]: 'سایر',
};

/** Admin filters plus options used by the clinic panel. */
export interface ReservationSearch extends QueryReservationsDto {
  fromAt?: Date;
  toAt?: Date;
  sort?: 'asc' | 'desc';
  serviceName?: string;
  petType?: PetType;
}

export const reservationCode = (number: number) => `BK-${number}`;

interface PersonView {
  id: string;
  fullName: string | null;
  phoneNumber: string;
  email?: string | null;
}

export interface ReservationListItem {
  id: string;
  code: string;
  status: ReservationStatus;
  statusLabel: string;
  serviceName: string;
  scheduledAt: Date;
  durationMinutes: number;
  price: number;
  priority: ReservationPriority;
  priorityLabel: string;
  paymentStatus: ReservationPaymentStatus;
  paymentStatusLabel: string;
  owner: PersonView & { profilePictureUrl?: string | null };
  pet: {
    id: string;
    name: string | null;
    photoUrl: string | null;
    type: PetType | null;
    breed: string | null;
  } | null;
  vet: {
    id: string;
    fullName: string | null;
    profilePictureUrl?: string | null;
  } | null;
  clinic: { id: string; name: string | null } | null;
  createdAt: Date;
}

@Injectable()
export class ReservationsService {
  constructor(
    @InjectRepository(Reservation)
    private readonly reservationsRepository: Repository<Reservation>,
    @InjectRepository(ReservationNote)
    private readonly notesRepository: Repository<ReservationNote>,
    @InjectRepository(ReservationEvent)
    private readonly eventsRepository: Repository<ReservationEvent>,
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    @InjectRepository(Pet)
    private readonly petsRepository: Repository<Pet>,
    @InjectRepository(Clinic)
    private readonly clinicsRepository: Repository<Clinic>,
    private readonly dataSource: DataSource,
    private readonly notificationsService: NotificationsService,
  ) {}

  async findAll(
    query: ReservationSearch,
  ): Promise<Paginated<ReservationListItem>> {
    const qb = this.applyListFilters(this.baseQuery(), query);

    const [reservations, total] = await qb
      .orderBy('r.scheduledAt', query.sort === 'asc' ? 'ASC' : 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit)
      .getManyAndCount();
    const clinics = await this.loadClinics(reservations);
    const payments = await this.loadPaymentSummaries(reservations.map((r) => r.id));
    return paginated(
      reservations.map((r) => this.toListItem(r, clinics, payments.get(r.id))),
      total,
      query,
    );
  }

  async findAllForExport(
    query: ReservationSearch,
  ): Promise<ReservationListItem[]> {
    const qb = this.applyListFilters(this.baseQuery(), query);
    const reservations = await qb
      .orderBy('r.scheduledAt', query.sort === 'asc' ? 'ASC' : 'DESC')
      .take(10_000)
      .getMany();
    const clinics = await this.loadClinics(reservations);
    const payments = await this.loadPaymentSummaries(reservations.map((r) => r.id));
    return reservations.map((r) =>
      this.toListItem(r, clinics, payments.get(r.id)),
    );
  }

  async getStats() {
    const rows = await this.reservationsRepository
      .createQueryBuilder('r')
      .select('r.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .groupBy('r.status')
      .getRawMany<{ status: ReservationStatus; count: string }>();
    const byStatus = Object.fromEntries(
      Object.values(ReservationStatus).map((status) => [status, 0]),
    ) as Record<ReservationStatus, number>;
    let total = 0;
    for (const row of rows) {
      byStatus[row.status] = Number(row.count);
      total += Number(row.count);
    }
    const today = await this.reservationsRepository
      .createQueryBuilder('r')
      .where(
        'r.scheduledAt >= CURRENT_DATE AND r.scheduledAt < CURRENT_DATE + 1',
      )
      .andWhere('r.status IN (:...active)', { active: ACTIVE_STATUSES })
      .getCount();
    return {
      total,
      today,
      byStatus,
      /** Pending reservations needing admin/clinic action (Figma «نیازمند اقدام»). */
      needsAction: byStatus[ReservationStatus.PENDING],
      completed: byStatus[ReservationStatus.COMPLETED],
      cancelled: byStatus[ReservationStatus.CANCELLED],
    };
  }

  async findOne(id: string) {
    const reservation = await this.baseQuery()
      .andWhere('r.id = :id', { id })
      .getOne();
    if (!reservation) throw new NotFoundException('رزرو یافت نشد');

    const clinics = await this.loadClinics([reservation]);
    const [payments, notes, timeline] = await Promise.all([
      this.dataSource.getRepository(Payment).find({
        where: { reservationId: id },
        order: { createdAt: 'DESC' },
      }),
      this.notesRepository.find({
        where: { reservationId: id },
        relations: { author: true },
        order: { createdAt: 'DESC' },
      }),
      this.eventsRepository.find({
        where: { reservationId: id },
        order: { createdAt: 'ASC' },
      }),
    ]);

    const clinicProfile = reservation.clinicId
      ? clinics.get(reservation.clinicId)
      : undefined;
    const paymentSummary = summarizePayments(payments);
    const listItem = this.toListItem(reservation, clinics, paymentSummary);
    return {
      ...listItem,
      serviceDescription: reservation.serviceDescription,
      clinicNote: reservation.clinicNote,
      cancelReason: reservation.cancelReason,
      cancelledAt: reservation.cancelledAt,
      /** Admin may cancel any active reservation (ADR-0004 owner lead time does not apply). */
      canCancel: this.adminCanCancel(reservation),
      owner: {
        ...listItem.owner,
        email: reservation.owner.email,
        profilePictureUrl: reservation.owner.profilePictureUrl ?? null,
      },
      pet: reservation.pet
        ? {
            id: reservation.pet.id,
            name: reservation.pet.name,
            type: reservation.pet.type,
            typeLabel: reservation.pet.type
              ? PET_TYPE_LABELS[reservation.pet.type] ?? reservation.pet.type
              : null,
            breed: reservation.pet.breed,
            gender: reservation.pet.gender,
            birthDate: reservation.pet.birthDate,
            approximateAge: reservation.pet.approximateAge ?? null,
            weight: reservation.pet.weight,
            photoUrl: reservation.pet.photoUrl ?? null,
          }
        : null,
      vet: reservation.vet
        ? {
            id: reservation.vet.id,
            fullName: reservation.vet.fullName,
            profilePictureUrl: reservation.vet.profilePictureUrl ?? null,
          }
        : null,
      clinicDetails: clinicProfile
        ? {
            id: reservation.clinicId,
            name: clinicProfile.name,
            phone: clinicProfile.phone,
            address: clinicProfile.address,
          }
        : null,
      payment: {
        ...paymentSummary,
        statusLabel: PAYMENT_STATUS_LABELS[paymentSummary.status],
      },
      payments: payments.map((p) => ({
        id: p.id,
        code: `TX-${p.number}`,
        status: p.status,
        method: p.method,
        gateway: p.gateway,
        gatewayReference: p.gatewayReference,
        finalAmount: p.finalAmount,
        refundedAmount: p.refundedAmount,
        paidAt: p.paidAt,
      })),
      notes: notes.map((n) => ({
        id: n.id,
        title: n.title,
        category: n.category,
        text: n.text,
        author: n.author
          ? { id: n.author.id, fullName: n.author.fullName }
          : null,
        createdAt: n.createdAt,
      })),
      timeline: timeline.map((e) => ({
        id: e.id,
        type: e.type,
        message: e.message,
        reason: e.reason,
        notes: e.notes,
        createdAt: e.createdAt,
      })),
      updatedAt: reservation.updatedAt,
    };
  }

  async create(dto: CreateReservationDto, actorId: string) {
    await this.assertParties(dto);
    const scheduledAt = new Date(dto.scheduledAt);
    const durationMinutes = dto.durationMinutes ?? 30;
    const status = dto.status ?? ReservationStatus.PENDING;
    if (ACTIVE_STATUSES.includes(status)) {
      await this.assertNoConflict(dto.vetId, scheduledAt, durationMinutes);
    }

    const reservation = await this.reservationsRepository.save(
      this.reservationsRepository.create({
        ...dto,
        scheduledAt,
        durationMinutes,
        status,
      }),
    );
    await this.addEvent(
      reservation.id,
      'created',
      'رزرو توسط ادمین ثبت شد',
      actorId,
    );
    return this.findOne(reservation.id);
  }

  async update(id: string, dto: UpdateReservationDto, actorId: string) {
    const reservation = await this.getOrThrow(id);
    const merged = {
      ownerId: dto.ownerId ?? reservation.ownerId,
      petId: dto.petId === undefined ? reservation.petId : dto.petId,
      vetId: dto.vetId === undefined ? reservation.vetId : dto.vetId,
      clinicId:
        dto.clinicId === undefined ? reservation.clinicId : dto.clinicId,
    };
    // A transferred pet stays on its old reservations: check ownership only
    // when this edit changes the pet or the owner.
    const relinked =
      merged.petId !== reservation.petId ||
      merged.ownerId !== reservation.ownerId;
    await this.assertParties(
      relinked ? merged : { ...merged, petId: undefined },
    );

    const { scheduledAt: scheduledRaw, status, ...rest } = dto;
    const scheduledAt = scheduledRaw
      ? new Date(scheduledRaw)
      : reservation.scheduledAt;
    const durationMinutes = dto.durationMinutes ?? reservation.durationMinutes;
    const nextStatus = status ?? reservation.status;
    if (ACTIVE_STATUSES.includes(nextStatus)) {
      await this.assertNoConflict(
        merged.vetId,
        scheduledAt,
        durationMinutes,
        id,
      );
    }

    Object.assign(reservation, rest, { scheduledAt, durationMinutes });
    if (status && status !== reservation.status) {
      this.assertStatusChange(status);
      reservation.status = status;
      await this.addEvent(
        id,
        'status',
        `وضعیت رزرو به «${RESERVATION_STATUS_LABELS[status]}» تغییر کرد`,
        actorId,
      );
    }
    await this.reservationsRepository.save(reservation);
    await this.addEvent(id, 'edited', 'اطلاعات رزرو ویرایش شد', actorId);
    return this.findOne(id);
  }

  async reschedule(id: string, dto: RescheduleReservationDto, actorId: string) {
    const reservation = await this.getOrThrow(id);
    if (!ACTIVE_STATUSES.includes(reservation.status)) {
      throw new BadRequestException('فقط رزروهای فعال قابل جابجایی هستند');
    }
    const scheduledAt = new Date(dto.scheduledAt);
    const durationMinutes = dto.durationMinutes ?? reservation.durationMinutes;
    await this.assertNoConflict(
      reservation.vetId,
      scheduledAt,
      durationMinutes,
      id,
    );

    await this.reservationsRepository.update(id, {
      scheduledAt,
      durationMinutes,
    });
    await this.addEvent(id, 'rescheduled', 'زمان رزرو تغییر کرد', actorId, {
      reason: dto.reason || null,
      notes: dto.notes || null,
    });
    await this.notifyOwner(
      reservation,
      'تغییر زمان نوبت',
      `زمان نوبت «${reservation.serviceName}» شما تغییر کرد.`,
    );
    return this.findOne(id);
  }

  async changeStatus(id: string, status: ReservationStatus, actorId: string) {
    const reservation = await this.getOrThrow(id);
    this.assertStatusChange(status);
    if (status !== reservation.status) {
      if (
        ACTIVE_STATUSES.includes(status) &&
        !ACTIVE_STATUSES.includes(reservation.status)
      ) {
        await this.assertNoConflict(
          reservation.vetId,
          reservation.scheduledAt,
          reservation.durationMinutes,
          id,
        );
      }
      await this.reservationsRepository.update(id, {
        status,
        cancelReason: null,
        cancelledAt: null,
      });
      await this.addEvent(
        id,
        'status',
        `وضعیت رزرو به «${RESERVATION_STATUS_LABELS[status]}» تغییر کرد`,
        actorId,
      );
      await this.notifyOwner(
        reservation,
        'تغییر وضعیت نوبت',
        status === ReservationStatus.COMPLETED
          ? `نوبت «${reservation.serviceName}» انجام شد؛ نظر خود را ثبت کنید.`
          : `نوبت «${reservation.serviceName}» ${RESERVATION_STATUS_LABELS[status]} شد.`,
      );
    }
    return this.findOne(id);
  }

  async cancel(id: string, reason: string, actorId: string) {
    const reservation = await this.getOrThrow(id);
    if (!ACTIVE_STATUSES.includes(reservation.status)) {
      throw new BadRequestException('فقط رزروهای فعال قابل لغو هستند');
    }
    await this.reservationsRepository.update(id, {
      status: ReservationStatus.CANCELLED,
      cancelReason: reason,
      cancelledAt: new Date(),
    });
    await this.addEvent(id, 'cancelled', `رزرو لغو شد: ${reason}`, actorId);
    await this.notifyOwner(
      reservation,
      'لغو نوبت',
      `نوبت «${reservation.serviceName}» لغو شد: ${reason}`,
    );
    return this.findOne(id);
  }

  async remove(id: string): Promise<void> {
    await this.reservationsRepository.remove(await this.getOrThrow(id));
  }

  async addNote(
    id: string,
    text: string,
    authorId: string,
    extra: { title?: string; category?: string } = {},
  ) {
    await this.getOrThrow(id);
    await this.notesRepository.save(
      this.notesRepository.create({
        reservationId: id,
        text,
        authorId,
        title: extra.title || null,
        category: extra.category || null,
      }),
    );
    return (await this.findOne(id)).notes;
  }

  async removeNote(id: string, noteId: string): Promise<void> {
    const note = await this.notesRepository.findOne({
      where: { id: noteId, reservationId: id },
    });
    if (!note) throw new NotFoundException('یادداشت یافت نشد');
    await this.notesRepository.remove(note);
  }

  // ---- helpers ----

  private notifyOwner(reservation: Reservation, title: string, body: string) {
    return this.notificationsService.notify(reservation.ownerId, {
      type: NotificationType.RESERVATION,
      title,
      body,
      data: { reservationId: reservation.id },
    });
  }

  private baseQuery() {
    return this.reservationsRepository
      .createQueryBuilder('r')
      .innerJoinAndSelect('r.owner', 'owner')
      .leftJoinAndSelect('r.pet', 'pet')
      .leftJoinAndSelect('r.vet', 'vet');
  }

  private async getOrThrow(id: string): Promise<Reservation> {
    const reservation = await this.reservationsRepository.findOne({
      where: { id },
    });
    if (!reservation) throw new NotFoundException('رزرو یافت نشد');
    return reservation;
  }

  private assertStatusChange(status: ReservationStatus) {
    if (status === ReservationStatus.CANCELLED) {
      throw new BadRequestException('برای لغو رزرو از عملیات لغو استفاده کنید');
    }
  }

  private async assertParties(parties: {
    ownerId?: string;
    petId?: string | null;
    vetId?: string | null;
    clinicId?: string | null;
  }): Promise<void> {
    const ids = [parties.ownerId, parties.vetId, parties.clinicId].filter(
      (value): value is string => !!value,
    );
    const users = await this.usersRepository.find({ where: { id: In(ids) } });
    const byId = new Map(users.map((user) => [user.id, user]));

    if (!parties.ownerId || !byId.has(parties.ownerId)) {
      throw new NotFoundException('صاحب پت یافت نشد');
    }
    if (parties.vetId && byId.get(parties.vetId)?.role !== UserRole.VET) {
      throw new BadRequestException('دامپزشک انتخاب‌شده معتبر نیست');
    }
    if (
      parties.clinicId &&
      byId.get(parties.clinicId)?.role !== UserRole.CLINIC
    ) {
      throw new BadRequestException('کلینیک انتخاب‌شده معتبر نیست');
    }
    if (parties.petId) {
      const pet = await this.petsRepository.findOne({
        where: { id: parties.petId },
      });
      if (!pet || pet.ownerId !== parties.ownerId) {
        throw new BadRequestException('این پت متعلق به صاحب انتخاب‌شده نیست');
      }
    }
  }

  /** A vet can only be in one active appointment at a time. */
  private async assertNoConflict(
    vetId: string | null | undefined,
    start: Date,
    durationMinutes: number,
    exceptId?: string,
  ): Promise<void> {
    if (!vetId) return;
    const end = new Date(start.getTime() + durationMinutes * 60_000);
    const qb = this.reservationsRepository
      .createQueryBuilder('r')
      .where('r.vetId = :vetId', { vetId })
      .andWhere('r.status IN (:...active)', { active: ACTIVE_STATUSES })
      .andWhere('r.scheduledAt < :end', { end })
      .andWhere(
        `r.scheduledAt + (r.durationMinutes * interval '1 minute') > :start`,
        { start },
      );
    if (exceptId) qb.andWhere('r.id != :exceptId', { exceptId });
    if ((await qb.getCount()) > 0) {
      throw new ConflictException(
        'این دامپزشک در این بازه زمانی رزرو دیگری دارد',
      );
    }
  }

  private async addEvent(
    reservationId: string,
    type: string,
    message: string,
    actorId: string,
    extra: { reason?: string | null; notes?: string | null } = {},
  ): Promise<void> {
    await this.eventsRepository.insert({
      reservationId,
      type,
      message,
      actorId,
      ...extra,
    });
  }

  private async loadClinics(reservations: Reservation[]) {
    const ids = [
      ...new Set(
        reservations.map((r) => r.clinicId).filter((id): id is string => !!id),
      ),
    ];
    if (ids.length === 0) return new Map<string, Clinic>();
    const clinics = await this.clinicsRepository.find({
      where: { userId: In(ids) },
    });
    return new Map(clinics.map((clinic) => [clinic.userId, clinic]));
  }

  /** Admin cancel ignores owner ADR-0004 lead time; any active reservation is cancellable. */
  private adminCanCancel(reservation: Reservation): boolean {
    return ACTIVE_STATUSES.includes(reservation.status);
  }

  private applyListFilters(
    qb: ReturnType<ReservationsService['baseQuery']>,
    query: ReservationSearch,
  ) {
    if (query.search) {
      qb.andWhere(
        `(CAST(r.number AS text) = :code OR r.serviceName ILIKE :s OR owner.fullName ILIKE :s OR owner.phoneNumber ILIKE :s OR pet.name ILIKE :s OR vet.fullName ILIKE :s)`,
        { code: query.search.replace(/^BK-/i, ''), s: `%${query.search}%` },
      );
    }
    for (const key of [
      'status',
      'ownerId',
      'petId',
      'vetId',
      'clinicId',
    ] as const) {
      if (query[key]) qb.andWhere(`r.${key} = :${key}`, { [key]: query[key] });
    }
    if (query.serviceName) {
      qb.andWhere('r.serviceName = :serviceName', {
        serviceName: query.serviceName,
      });
    }
    if (query.petType)
      qb.andWhere('pet.type = :petType', { petType: query.petType });
    if (query.fromAt)
      qb.andWhere('r.scheduledAt >= :fromAt', { fromAt: query.fromAt });
    if (query.toAt) qb.andWhere('r.scheduledAt < :toAt', { toAt: query.toAt });
    if (query.from) qb.andWhere('r.scheduledAt >= :from', { from: query.from });
    if (query.to)
      qb.andWhere('r.scheduledAt < :to::date + 1', { to: query.to });

    if (query.paymentStatus) {
      this.applyPaymentStatusFilter(qb, query.paymentStatus);
    }
    return qb;
  }

  private applyPaymentStatusFilter(
    qb: ReturnType<ReservationsService['baseQuery']>,
    status: ReservationPaymentStatus,
  ) {
    if (status === ReservationPaymentStatus.PAID) {
      qb.andWhere(
        `EXISTS (SELECT 1 FROM payments p WHERE p."reservationId" = r.id AND p.status = :paidStatus)`,
        { paidStatus: PaymentStatus.SUCCESS },
      );
      return;
    }
    if (status === ReservationPaymentStatus.REFUNDED) {
      qb.andWhere(
        `EXISTS (SELECT 1 FROM payments p WHERE p."reservationId" = r.id AND p.status = :refundedStatus)
         AND NOT EXISTS (SELECT 1 FROM payments p2 WHERE p2."reservationId" = r.id AND p2.status = :paidStatus)`,
        {
          refundedStatus: PaymentStatus.REFUNDED,
          paidStatus: PaymentStatus.SUCCESS,
        },
      );
      return;
    }
    if (status === ReservationPaymentStatus.PENDING) {
      qb.andWhere(
        `EXISTS (SELECT 1 FROM payments p WHERE p."reservationId" = r.id AND p.status = :pendingStatus)
         AND NOT EXISTS (SELECT 1 FROM payments p2 WHERE p2."reservationId" = r.id AND p2.status IN (:...settled))`,
        {
          pendingStatus: PaymentStatus.PENDING,
          settled: [PaymentStatus.SUCCESS, PaymentStatus.REFUNDED],
        },
      );
      return;
    }
    qb.andWhere(
      `NOT EXISTS (SELECT 1 FROM payments p WHERE p."reservationId" = r.id AND p.status IN (:...anyPay))`,
      {
        anyPay: [
          PaymentStatus.SUCCESS,
          PaymentStatus.REFUNDED,
          PaymentStatus.PENDING,
        ],
      },
    );
  }

  private async loadPaymentSummaries(ids: string[]) {
    const map = new Map<
      string,
      { status: ReservationPaymentStatus; paidAmount: number }
    >();
    if (ids.length === 0) return map;
    const payments = await this.dataSource.getRepository(Payment).find({
      where: { reservationId: In(ids) },
      order: { createdAt: 'DESC' },
    });
    const byReservation = new Map<string, Payment[]>();
    for (const payment of payments) {
      if (!payment.reservationId) continue;
      const list = byReservation.get(payment.reservationId) ?? [];
      list.push(payment);
      byReservation.set(payment.reservationId, list);
    }
    for (const id of ids) {
      map.set(id, summarizePayments(byReservation.get(id) ?? []));
    }
    return map;
  }

  private toListItem(
    r: Reservation,
    clinics: Map<string, Clinic>,
    payment?: { status: ReservationPaymentStatus; paidAmount: number },
  ): ReservationListItem {
    const paymentStatus =
      payment?.status ?? ReservationPaymentStatus.UNPAID;
    return {
      id: r.id,
      code: reservationCode(r.number),
      status: r.status,
      statusLabel: RESERVATION_STATUS_LABELS[r.status],
      serviceName: r.serviceName,
      scheduledAt: r.scheduledAt,
      durationMinutes: r.durationMinutes,
      price: r.price,
      priority: r.priority,
      priorityLabel: PRIORITY_LABELS[r.priority],
      paymentStatus,
      paymentStatusLabel:
        PAYMENT_STATUS_LABELS[paymentStatus] ??
        PAYMENT_STATUS_LABELS[ReservationPaymentStatus.UNPAID],
      owner: {
        id: r.owner.id,
        fullName: r.owner.fullName,
        phoneNumber: r.owner.phoneNumber,
        profilePictureUrl: r.owner.profilePictureUrl ?? null,
      },
      pet: r.pet
        ? {
            id: r.pet.id,
            name: r.pet.name,
            photoUrl: r.pet.photoUrl ?? null,
            type: r.pet.type ?? null,
            breed: r.pet.breed ?? null,
          }
        : null,
      vet: r.vet
        ? {
            id: r.vet.id,
            fullName: r.vet.fullName,
            profilePictureUrl: r.vet.profilePictureUrl ?? null,
          }
        : null,
      clinic: r.clinicId
        ? { id: r.clinicId, name: clinics.get(r.clinicId)?.name ?? null }
        : null,
      createdAt: r.createdAt,
    };
  }
}
