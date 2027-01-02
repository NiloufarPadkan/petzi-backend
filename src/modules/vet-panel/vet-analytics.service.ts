import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ReservationStatus } from '../../common/enums/admin-panel.enums.js';
import { tehranDayRange } from '../../common/utils/tehran-time.js';
import { ClinicAnalyticsService } from '../clinic-panel/clinic-analytics.service.js';
import { ALL_CLINIC_PERMISSIONS } from '../clinic-panel/clinic-panel.constants.js';
import type { ClinicContext } from '../clinic-panel/clinic-panel.guard.js';
import {
  DashboardQueryDto,
  ReportRangeDto,
  ReportTransactionsQueryDto,
} from '../clinic-panel/dto/reports.dto.js';
import { Reservation } from '../reservations/entities/reservation.entity.js';
import { VetProfile } from '../vets/entities/vet-profile.entity.js';
import type { VetContext } from './vet-panel.guard.js';

/**
 * The clinic dashboard and reports, scoped to one vet's reservations
 * (`reservations.vetId`) instead of a clinic's.
 */
@Injectable()
export class VetAnalyticsService extends ClinicAnalyticsService {
  protected override readonly ownerColumn: 'clinicId' | 'vetId' = 'vetId';

  constructor(dataSource: DataSource) {
    super(dataSource);
  }

  async vetDashboard(ctx: VetContext, query: DashboardQueryDto) {
    const base = await this.dashboard(this.asClinicContext(ctx), query);
    const today = base.today;
    const { start, end } = tehranDayRange(today);

    const repo = this.dataSource.getRepository(Reservation);
    const [profile, next, revenueToday, patientsToday] = await Promise.all([
      this.dataSource.getRepository(VetProfile).findOne({
        where: { userId: ctx.vetId },
        relations: { user: true },
      }),
      repo
        .createQueryBuilder('r')
        .innerJoinAndSelect('r.owner', 'owner')
        .leftJoinAndSelect('r.pet', 'pet')
        .where('r.vetId = :vetId', { vetId: ctx.vetId })
        .andWhere('r.status IN (:...active)', {
          active: [ReservationStatus.PENDING, ReservationStatus.CONFIRMED],
        })
        .andWhere('r.scheduledAt >= :now', { now: new Date() })
        .orderBy('r.scheduledAt', 'ASC')
        .getOne(),
      this.paidInRange(ctx.vetId, this.toRange(today, today))
        .select('COALESCE(SUM(p.finalAmount - p.refundedAmount), 0)', 'sum')
        .getRawOne<{ sum: string }>(),
      repo
        .createQueryBuilder('r')
        .select('COUNT(DISTINCT r.petId)', 'count')
        .where('r.vetId = :vetId', { vetId: ctx.vetId })
        .andWhere('r.scheduledAt >= :start AND r.scheduledAt < :end', {
          start,
          end,
        })
        .andWhere('r.status != :cancelled', {
          cancelled: ReservationStatus.CANCELLED,
        })
        .getRawOne<{ count: string }>(),
    ]);

    return {
      ...base,
      vet: {
        id: ctx.vetId,
        fullName: profile?.user.fullName ?? null,
        profilePictureUrl: profile?.user.profilePictureUrl ?? null,
        clinicName: profile?.clinicName ?? null,
      },
      next: next ? this.scheduleItem(next) : null,
      overview: {
        ...base.overview!,
        revenueToday: Number(revenueToday?.sum ?? 0),
        patientsToday: Number(patientsToday?.count ?? 0),
      },
    };
  }

  financial(ctx: VetContext, query: ReportRangeDto) {
    return this.financialReport(this.asClinicContext(ctx), query);
  }

  reservationsSummary(ctx: VetContext, query: ReportRangeDto) {
    return this.reservationsReport(this.asClinicContext(ctx), query);
  }

  transactions(ctx: VetContext, query: ReportTransactionsQueryDto) {
    return this.transactionsReport(this.asClinicContext(ctx), query);
  }

  financialRows(ctx: VetContext, query: ReportRangeDto) {
    return this.financialExport(this.asClinicContext(ctx), query);
  }

  reservationRows(ctx: VetContext, query: ReportRangeDto) {
    return this.reservationsExport(this.asClinicContext(ctx), query);
  }

  /** The analytics code is keyed by `ctx.clinicId`; here that is the vet id. */
  private asClinicContext(ctx: VetContext): ClinicContext {
    return {
      clinicId: ctx.vetId,
      userId: ctx.userId,
      isManager: true,
      memberId: null,
      permissions: new Set(ALL_CLINIC_PERMISSIONS),
    };
  }
}
