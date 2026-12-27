import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ReservationStatus } from '../../common/enums/admin-panel.enums.js';
import {
  TEHRAN_TIME_ZONE,
  tehranDayRange,
  tehranToday,
} from '../../common/utils/tehran-time.js';
import { CalendarQueryDto } from '../clinic-panel/dto/panel-reservations.dto.js';
import { Pet } from '../pets/entities/pet.entity.js';
import { RescheduleReservationDto } from '../reservations/dto/reservation.dto.js';
import { Reservation } from '../reservations/entities/reservation.entity.js';
import { ReservationsService } from '../reservations/reservations.service.js';
import {
  VetCreateReservationDto,
  VetQueryReservationsDto,
  VetUpdateReservationDto,
} from './dto/vet-reservations.dto.js';
import { VetPatientsService } from './vet-patients.service.js';
import type { VetContext } from './vet-panel.guard.js';

const MAX_CALENDAR_DAYS = 62;

/** Vet-scoped wrapper around the shared reservations service. */
@Injectable()
export class VetReservationsService {
  constructor(
    private readonly reservationsService: ReservationsService,
    private readonly patientsService: VetPatientsService,
    @InjectRepository(Reservation)
    private readonly reservationsRepository: Repository<Reservation>,
    @InjectRepository(Pet)
    private readonly petsRepository: Repository<Pet>,
  ) {}

  list(ctx: VetContext, query: VetQueryReservationsDto) {
    const search: Parameters<ReservationsService['findAll']>[0] = {
      page: query.page,
      limit: query.limit,
      search: query.search,
      status: query.status,
      serviceName: query.serviceName,
      petType: query.petType,
      vetId: ctx.vetId,
      sort: query.sort === 'oldest' ? 'asc' : 'desc',
    };
    if (query.scope === 'today') {
      const { start, end } = tehranDayRange(tehranToday());
      search.fromAt = start;
      search.toAt = end;
      search.sort = 'asc';
    } else {
      if (query.from)
        search.fromAt = tehranDayRange(query.from.slice(0, 10)).start;
      if (query.to) search.toAt = tehranDayRange(query.to.slice(0, 10)).end;
    }
    return this.reservationsService.findAll(search);
  }

  /** Reservation counts per Tehran calendar day for the calendar view. */
  async calendar(ctx: VetContext, query: CalendarQueryDto) {
    const start = tehranDayRange(query.from.slice(0, 10)).start;
    const end = tehranDayRange(query.to.slice(0, 10)).end;
    if (end <= start) throw new BadRequestException('بازه تاریخ نامعتبر است');
    if ((end.getTime() - start.getTime()) / 86_400_000 > MAX_CALENDAR_DAYS) {
      throw new BadRequestException(
        `بازه نباید بیشتر از ${MAX_CALENDAR_DAYS} روز باشد`,
      );
    }
    const rows = await this.reservationsRepository
      .createQueryBuilder('r')
      .select(
        `to_char(r.scheduledAt AT TIME ZONE '${TEHRAN_TIME_ZONE}', 'YYYY-MM-DD')`,
        'day',
      )
      .addSelect('r.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .where('r.vetId = :vetId', { vetId: ctx.vetId })
      .andWhere('r.scheduledAt >= :start AND r.scheduledAt < :end', {
        start,
        end,
      })
      .groupBy('day')
      .addGroupBy('r.status')
      .orderBy('day', 'ASC')
      .getRawMany<{ day: string; status: ReservationStatus; count: string }>();

    const days = new Map<
      string,
      { date: string; total: number; byStatus: Record<string, number> }
    >();
    for (const row of rows) {
      const entry = days.get(row.day) ?? {
        date: row.day,
        total: 0,
        byStatus: {},
      };
      entry.total += Number(row.count);
      entry.byStatus[row.status] = Number(row.count);
      days.set(row.day, entry);
    }
    return { today: tehranToday(), days: [...days.values()] };
  }

  async findOne(ctx: VetContext, id: string) {
    await this.assertOwn(ctx, id);
    return this.reservationsService.findOne(id);
  }

  async create(ctx: VetContext, dto: VetCreateReservationDto) {
    const ownerId = await this.ownerOfPatient(ctx, dto.petId);
    return this.reservationsService.create(
      {
        ...dto,
        ownerId,
        vetId: ctx.vetId,
        status: dto.status ?? ReservationStatus.CONFIRMED,
      },
      ctx.userId,
    );
  }

  async update(ctx: VetContext, id: string, dto: VetUpdateReservationDto) {
    await this.assertOwn(ctx, id);
    const changes: Parameters<ReservationsService['update']>[1] = { ...dto };
    if (dto.petId) changes.ownerId = await this.ownerOfPatient(ctx, dto.petId);
    return this.reservationsService.update(id, changes, ctx.userId);
  }

  async reschedule(ctx: VetContext, id: string, dto: RescheduleReservationDto) {
    await this.assertOwn(ctx, id);
    return this.reservationsService.reschedule(id, dto, ctx.userId);
  }

  async changeStatus(ctx: VetContext, id: string, status: ReservationStatus) {
    await this.assertOwn(ctx, id);
    return this.reservationsService.changeStatus(id, status, ctx.userId);
  }

  /** Accepting a pending request confirms it. */
  async accept(ctx: VetContext, id: string) {
    const reservation = await this.assertOwn(ctx, id);
    if (reservation.status !== ReservationStatus.PENDING) {
      throw new BadRequestException(
        'فقط درخواست‌های در انتظار قابل پذیرش هستند',
      );
    }
    return this.reservationsService.changeStatus(
      id,
      ReservationStatus.CONFIRMED,
      ctx.userId,
    );
  }

  /** Rejecting a pending request; same effect as a cancel, with the reason. */
  async decline(ctx: VetContext, id: string, reason: string) {
    const reservation = await this.assertOwn(ctx, id);
    if (reservation.status !== ReservationStatus.PENDING) {
      throw new BadRequestException(
        'فقط درخواست‌های در انتظار قابل رد کردن هستند',
      );
    }
    return this.reservationsService.cancel(id, reason, ctx.userId);
  }

  async cancel(ctx: VetContext, id: string, reason: string) {
    await this.assertOwn(ctx, id);
    return this.reservationsService.cancel(id, reason, ctx.userId);
  }

  async remove(ctx: VetContext, id: string) {
    await this.assertOwn(ctx, id);
    await this.reservationsService.remove(id);
  }

  async addNote(ctx: VetContext, id: string, text: string) {
    await this.assertOwn(ctx, id);
    return this.reservationsService.addNote(id, text, ctx.userId);
  }

  async removeNote(ctx: VetContext, id: string, noteId: string) {
    await this.assertOwn(ctx, id);
    await this.reservationsService.removeNote(id, noteId);
  }

  private async assertOwn(ctx: VetContext, id: string): Promise<Reservation> {
    const reservation = await this.reservationsRepository.findOne({
      where: { id, vetId: ctx.vetId },
    });
    if (!reservation) throw new NotFoundException('رزرو یافت نشد');
    return reservation;
  }

  /** The pet must be one of the vet's patients; returns its owner. */
  private async ownerOfPatient(ctx: VetContext, petId: string) {
    await this.patientsService.assertPatient(ctx, petId);
    const pet = await this.petsRepository.findOneByOrFail({ id: petId });
    return pet.ownerId;
  }
}
