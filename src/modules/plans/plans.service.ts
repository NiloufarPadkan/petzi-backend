import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import {
  PaymentPurpose,
  PaymentStatus,
} from '../../common/enums/admin-panel.enums.js';
import { SubscriptionPlan } from '../../common/enums/subscription-plan.enum.js';
import { SubscriptionStatus } from '../../common/enums/subscription-status.enum.js';
import { Payment } from '../payments/entities/payment.entity.js';
import { Subscription } from '../subscriptions/entities/subscription.entity.js';
import {
  CreatePlanDto,
  PlanResponseDto,
  PlansOverviewDto,
  PlanStatsDto,
  QueryPlansDto,
  UpdatePlanDto,
} from './dto/plan.dto.js';
import { PremiumPlan } from './entities/premium-plan.entity.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const MONTH_MS = 30 * DAY_MS;

@Injectable()
export class PlansService {
  constructor(
    @InjectRepository(PremiumPlan)
    private readonly plansRepository: Repository<PremiumPlan>,
    @InjectRepository(Subscription)
    private readonly subscriptionsRepository: Repository<Subscription>,
    private readonly dataSource: DataSource,
  ) {}

  async findAll(query: QueryPlansDto): Promise<PlanResponseDto[]> {
    const plans = await this.plansRepository.find({
      where: query.isActive === undefined ? {} : { isActive: query.isActive },
      order: { sortOrder: 'ASC', createdAt: 'ASC' },
    });
    const stats = await this.getStats(plans.map((plan) => plan.id));
    return plans.map((plan) => this.toResponse(plan, stats.get(plan.id)));
  }

  async findOne(id: string): Promise<PlanResponseDto> {
    const plan = await this.getPlanOrThrow(id);
    const stats = await this.getStats([id]);
    return this.toResponse(plan, stats.get(id));
  }

  async create(dto: CreatePlanDto): Promise<PlanResponseDto> {
    const plan = await this.plansRepository.save(
      this.plansRepository.create({
        ...dto,
        adminNotes: dto.adminNotes ?? null,
        periods: this.normalizePeriods(dto.periods),
      }),
    );
    return this.findOne(plan.id);
  }

  async update(id: string, dto: UpdatePlanDto): Promise<PlanResponseDto> {
    const plan = await this.getPlanOrThrow(id);
    const { periods, adminNotes, ...rest } = dto;
    Object.assign(plan, rest);
    if (adminNotes !== undefined) plan.adminNotes = adminNotes;
    if (periods !== undefined) plan.periods = this.normalizePeriods(periods);
    await this.plansRepository.save(plan);
    return this.findOne(id);
  }

  async remove(id: string): Promise<void> {
    const plan = await this.getPlanOrThrow(id);
    const stats = await this.getStats([id]);
    if ((stats.get(id)?.activeSubscribers ?? 0) > 0) {
      throw new ConflictException(
        'این پلن مشترک فعال دارد؛ ابتدا آن را غیرفعال کنید',
      );
    }
    await this.plansRepository.remove(plan);
  }

  async getOverview(): Promise<PlansOverviewDto> {
    const now = Date.now();
    const since = new Date(now - 30 * DAY_MS);
    const previousSince = new Date(now - 60 * DAY_MS);

    const paidActive = this.subscriptionsRepository
      .createQueryBuilder('sub')
      .where('sub.status = :status', { status: SubscriptionStatus.ACTIVE })
      .andWhere('sub.plan != :free', { free: SubscriptionPlan.FREE });

    const [activeSubscriptions, newSubscriptions] = await Promise.all([
      paidActive.clone().getCount(),
      paidActive
        .clone()
        .andWhere('sub.createdAt >= :since', { since })
        .getCount(),
    ]);

    const revenue = (from: Date, to: Date) =>
      this.dataSource
        .getRepository(Payment)
        .createQueryBuilder('p')
        .select('COALESCE(SUM(p.finalAmount - p.refundedAmount), 0)', 'sum')
        .where('p.purpose = :purpose', { purpose: PaymentPurpose.SUBSCRIPTION })
        .andWhere('p.status IN (:...statuses)', {
          statuses: [PaymentStatus.SUCCESS, PaymentStatus.REFUNDED],
        })
        .andWhere('p.paidAt >= :from AND p.paidAt < :to', { from, to })
        .getRawOne<{ sum: string }>()
        .then((row) => Number(row?.sum ?? 0));

    const [monthlyRevenue, previousRevenue, renewalCurrent, renewalPrevious] =
      await Promise.all([
        revenue(since, new Date(now + DAY_MS)),
        revenue(previousSince, since),
        this.renewalRate(since, new Date(now + DAY_MS)),
        this.renewalRate(previousSince, since),
      ]);

    const plans = await this.plansRepository.find();
    const stats = await this.getStats(plans.map((plan) => plan.id));
    let popular: PlansOverviewDto['mostPopularPlan'] = null;
    for (const plan of plans) {
      const subscribers = stats.get(plan.id)?.activeSubscribers ?? 0;
      if (subscribers > (popular?.subscribers ?? 0)) {
        popular = {
          id: plan.id,
          name: plan.name,
          subscribers,
          sharePercent: activeSubscriptions
            ? Math.round((subscribers / activeSubscriptions) * 100)
            : 0,
        };
      }
    }

    return {
      activeSubscriptions,
      newSubscriptions,
      monthlyRevenue,
      revenueChangePercent: previousRevenue
        ? Math.round(
            ((monthlyRevenue - previousRevenue) / previousRevenue) * 1000,
          ) / 10
        : null,
      renewalRate: renewalCurrent,
      renewalRateChangePercent:
        renewalCurrent != null && renewalPrevious != null
          ? Math.round((renewalCurrent - renewalPrevious) * 10) / 10
          : null,
      mostPopularPlan: popular,
    };
  }

  private async getPlanOrThrow(id: string): Promise<PremiumPlan> {
    const plan = await this.plansRepository.findOne({ where: { id } });
    if (!plan) throw new NotFoundException('پلن یافت نشد');
    return plan;
  }

  private normalizePeriods(
    periods?: { months: number; discountPercent: number }[],
  ) {
    const unique = new Map<
      number,
      { months: number; discountPercent: number }
    >();
    for (const period of periods ?? []) {
      unique.set(period.months, {
        months: period.months,
        discountPercent: period.discountPercent,
      });
    }
    return [...unique.values()].sort((a, b) => a.months - b.months);
  }

  /**
   * Of users whose paid subscription ended in [from, to), what share now have
   * an active paid subscription (renewed).
   */
  private async renewalRate(
    from: Date,
    to: Date,
    planId?: string,
  ): Promise<number | null> {
    const endedQb = this.subscriptionsRepository
      .createQueryBuilder('sub')
      .select('DISTINCT sub.userId', 'userId')
      .where('sub.plan != :free', { free: SubscriptionPlan.FREE })
      .andWhere(
        `(
          (sub."cancelledAt" IS NOT NULL AND sub."cancelledAt" >= :from AND sub."cancelledAt" < :to)
          OR
          (sub."expiresAt" IS NOT NULL AND sub."expiresAt" >= :from AND sub."expiresAt" < :to AND sub.status != :active)
        )`,
        { from, to, active: SubscriptionStatus.ACTIVE },
      );
    if (planId) endedQb.andWhere('sub.planId = :planId', { planId });

    const ended = await endedQb.getRawMany<{ userId: string }>();
    if (ended.length === 0) return null;

    const userIds = ended.map((row) => row.userId);
    const renewedQb = this.subscriptionsRepository
      .createQueryBuilder('sub')
      .select('COUNT(DISTINCT sub.userId)', 'count')
      .where('sub.userId IN (:...userIds)', { userIds })
      .andWhere('sub.status = :status', { status: SubscriptionStatus.ACTIVE })
      .andWhere('sub.plan != :free', { free: SubscriptionPlan.FREE });
    if (planId) renewedQb.andWhere('sub.planId = :planId', { planId });

    const renewed = Number(
      (await renewedQb.getRawOne<{ count: string }>())?.count ?? 0,
    );
    return Math.round((renewed / ended.length) * 1000) / 10;
  }

  private async getStats(ids: string[]): Promise<Map<string, PlanStatsDto>> {
    const result = new Map<string, PlanStatsDto>();
    if (ids.length === 0) return result;
    for (const id of ids) {
      result.set(id, {
        activeSubscribers: 0,
        monthlyRevenue: 0,
        avgDurationMonths: null,
        renewalRate: null,
      });
    }

    const subscribers = await this.subscriptionsRepository
      .createQueryBuilder('sub')
      .select('sub.planId', 'planId')
      .addSelect('COUNT(*)', 'count')
      .where('sub.planId IN (:...ids)', { ids })
      .andWhere('sub.status = :status', { status: SubscriptionStatus.ACTIVE })
      .groupBy('sub.planId')
      .getRawMany<{ planId: string; count: string }>();
    for (const row of subscribers) {
      const stats = result.get(row.planId);
      if (stats) stats.activeSubscribers = Number(row.count);
    }

    const revenue = await this.dataSource
      .getRepository(Payment)
      .createQueryBuilder('p')
      .select('p.planId', 'planId')
      .addSelect('COALESCE(SUM(p.finalAmount - p.refundedAmount), 0)', 'sum')
      .where({ planId: In(ids) })
      .andWhere('p.status IN (:...statuses)', {
        statuses: [PaymentStatus.SUCCESS, PaymentStatus.REFUNDED],
      })
      .andWhere('p.paidAt >= :since', {
        since: new Date(Date.now() - 30 * DAY_MS),
      })
      .groupBy('p.planId')
      .getRawMany<{ planId: string; sum: string }>();
    for (const row of revenue) {
      const stats = result.get(row.planId);
      if (stats) stats.monthlyRevenue = Number(row.sum);
    }

    const durations = await this.subscriptionsRepository
      .createQueryBuilder('sub')
      .select('sub.planId', 'planId')
      .addSelect(
        `AVG(
          EXTRACT(EPOCH FROM (
            COALESCE(sub."expiresAt", NOW()) - COALESCE(sub."startedAt", sub."createdAt")
          )) / (${MONTH_MS / 1000})
        )`,
        'avgMonths',
      )
      .where('sub.planId IN (:...ids)', { ids })
      .andWhere('sub.status = :status', { status: SubscriptionStatus.ACTIVE })
      .andWhere('sub.plan != :free', { free: SubscriptionPlan.FREE })
      .groupBy('sub.planId')
      .getRawMany<{ planId: string; avgMonths: string | null }>();
    for (const row of durations) {
      const stats = result.get(row.planId);
      if (stats && row.avgMonths != null) {
        stats.avgDurationMonths =
          Math.round(Number(row.avgMonths) * 10) / 10 || null;
      }
    }

    const since = new Date(Date.now() - 30 * DAY_MS);
    const to = new Date(Date.now() + DAY_MS);
    await Promise.all(
      ids.map(async (id) => {
        const rate = await this.renewalRate(since, to, id);
        const stats = result.get(id);
        if (stats) stats.renewalRate = rate;
      }),
    );

    return result;
  }

  private toResponse(plan: PremiumPlan, stats?: PlanStatsDto): PlanResponseDto {
    return {
      id: plan.id,
      name: plan.name,
      description: plan.description,
      isActive: plan.isActive,
      color: plan.color,
      icon: plan.icon,
      badge: plan.badge,
      basePrice: plan.basePrice,
      periods: plan.periods,
      features: plan.features,
      sortOrder: plan.sortOrder,
      adminNotes: plan.adminNotes,
      stats: stats ?? {
        activeSubscribers: 0,
        monthlyRevenue: 0,
        avgDurationMonths: null,
        renewalRate: null,
      },
      createdAt: plan.createdAt,
      updatedAt: plan.updatedAt,
    };
  }
}
