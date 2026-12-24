import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { Paginated, paginated } from '../../common/dto/pagination-query.dto.js';
import {
  PaymentStatus,
  TicketStatus,
} from '../../common/enums/admin-panel.enums.js';
import { UserRole } from '../../common/enums/user-role.enum.js';
import { buildXlsx } from '../../common/utils/excel.js';
import {
  TEHRAN_TIME_ZONE,
  tehranDayRange,
} from '../../common/utils/tehran-time.js';
import { Payment } from '../payments/entities/payment.entity.js';
import { Reservation } from '../reservations/entities/reservation.entity.js';
import { SupportTicket } from '../support/entities/support-ticket.entity.js';
import { User } from '../users/entities/user.entity.js';
import { CreateReportDto, QueryReportsDto } from './dto/report.dto.js';
import { Report } from './entities/report.entity.js';
import { buildReport } from './report-builders.js';
import {
  REPORT_CATEGORY_LABELS,
  REPORT_STATUS_LABELS,
  REPORT_TYPES,
  ReportStatus,
  ReportType,
} from './report.constants.js';

const DAY_MS = 24 * 60 * 60 * 1000;
/** «نسبت به ماه قبل»: the last 30 days against the 30 before them. */
const PERIOD_MS = 30 * DAY_MS;

const PUBLIC_ROLES = [
  UserRole.USER,
  UserRole.VET,
  UserRole.CLINIC,
  UserRole.PETSHOP,
  UserRole.SHELTER,
];

/** `null` when there is nothing to compare with. */
export const changePercent = (
  current: number,
  previous: number,
): number | null =>
  previous ? Math.round(((current - previous) / previous) * 1000) / 10 : null;

const toView = (report: Report) => {
  const type = REPORT_TYPES[report.type];
  return {
    id: report.id,
    title: report.title,
    type: report.type,
    typeLabel: type.label,
    category: type.category,
    categoryLabel: REPORT_CATEGORY_LABELS[type.category],
    status: report.status,
    statusLabel: REPORT_STATUS_LABELS[report.status],
    from: report.dateFrom,
    to: report.dateTo,
    recordCount: report.recordCount,
    fileSize: report.fileSize,
    format: 'xlsx',
    description: type.description,
    createdBy: report.createdBy
      ? {
          id: report.createdBy.id,
          fullName: report.createdBy.fullName,
          profilePictureUrl: report.createdBy.profilePictureUrl ?? null,
        }
      : null,
    createdAt: report.createdAt,
    updatedAt: report.updatedAt,
  };
};

export type ReportView = ReturnType<typeof toView>;

@Injectable()
export class ReportsService {
  private readonly logger = new Logger(ReportsService.name);

  constructor(
    @InjectRepository(Report)
    private readonly reportsRepository: Repository<Report>,
    private readonly dataSource: DataSource,
  ) {}

  async getStats(now = new Date()) {
    const current = { start: new Date(now.getTime() - PERIOD_MS), end: now };
    const previous = {
      start: new Date(current.start.getTime() - PERIOD_MS),
      end: current.start,
    };
    const createdIn = <T extends object>(
      entity: new () => T,
      range: { start: Date; end: Date },
    ) =>
      this.dataSource
        .getRepository(entity)
        .createQueryBuilder('t')
        .where('t.createdAt >= :start AND t.createdAt < :end', range);
    const newUsers = (range: { start: Date; end: Date }) =>
      createdIn(User, range)
        .andWhere('t.role IN (:...roles)', { roles: PUBLIC_ROLES })
        .getCount();
    const revenue = (range?: { start: Date; end: Date }) => {
      const qb = this.dataSource
        .getRepository(Payment)
        .createQueryBuilder('p')
        .select('COALESCE(SUM(p.finalAmount - p.refundedAmount), 0)', 'sum')
        .where('p.status IN (:...statuses)', {
          statuses: [PaymentStatus.SUCCESS, PaymentStatus.REFUNDED],
        });
      if (range) qb.andWhere('p.paidAt >= :start AND p.paidAt < :end', range);
      return qb
        .getRawOne<{ sum: string }>()
        .then((row) => Number(row?.sum ?? 0));
    };

    const [
      reservations,
      reservationsNow,
      reservationsBefore,
      revenueTotal,
      revenueNow,
      revenueBefore,
      usersNow,
      usersBefore,
      openTickets,
      ticketsNow,
      ticketsBefore,
    ] = await Promise.all([
      this.dataSource.getRepository(Reservation).count(),
      createdIn(Reservation, current).getCount(),
      createdIn(Reservation, previous).getCount(),
      revenue(),
      revenue(current),
      revenue(previous),
      newUsers(current),
      newUsers(previous),
      this.dataSource.getRepository(SupportTicket).count({
        where: {
          status: In([TicketStatus.OPEN, TicketStatus.IN_PROGRESS]),
        },
      }),
      createdIn(SupportTicket, current).getCount(),
      createdIn(SupportTicket, previous).getCount(),
    ]);

    return {
      reservations: {
        total: reservations,
        changePercent: changePercent(reservationsNow, reservationsBefore),
      },
      revenue: {
        total: revenueTotal,
        changePercent: changePercent(revenueNow, revenueBefore),
      },
      newUsers: {
        total: usersNow,
        changePercent: changePercent(usersNow, usersBefore),
      },
      openTickets: {
        total: openTickets,
        changePercent: changePercent(ticketsNow, ticketsBefore),
      },
    };
  }

  async findAll(query: QueryReportsDto): Promise<Paginated<ReportView>> {
    const [reports, total] = await this.filtered(query)
      .skip((query.page - 1) * query.limit)
      .take(query.limit)
      .getManyAndCount();
    return paginated(reports.map(toView), total, query);
  }

  /** Everyone who has generated a report, for the creator filter. */
  async findCreators() {
    const rows = await this.reportsRepository
      .createQueryBuilder('report')
      .innerJoin('report.createdBy', 'u')
      .select('u.id', 'id')
      .addSelect('u.fullName', 'fullName')
      .addSelect('u.profilePictureUrl', 'profilePictureUrl')
      .distinct(true)
      .orderBy('u.fullName', 'ASC')
      .getRawMany<{
        id: string;
        fullName: string | null;
        profilePictureUrl: string | null;
      }>();
    return rows;
  }

  /** The filtered list itself as a spreadsheet (not a report's file). */
  async exportList(query: QueryReportsDto): Promise<Buffer> {
    const reports = await this.filtered(query).take(10_000).getMany();
    const date = new Intl.DateTimeFormat('fa-IR-u-ca-persian-nu-latn', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      timeZone: TEHRAN_TIME_ZONE,
    });
    return buildXlsx(
      'Reports',
      [
        { header: 'عنوان گزارش', key: 'title', width: 32 },
        { header: 'دسته‌بندی', key: 'category', width: 18 },
        { header: 'تاریخ ایجاد', key: 'createdAt', width: 16 },
        { header: 'وضعیت', key: 'status', width: 16 },
        { header: 'ایجاد کننده', key: 'creator', width: 22 },
        { header: 'تعداد رکوردها', key: 'records', width: 14 },
      ],
      reports.map(toView).map((report) => ({
        title: report.title,
        category: report.categoryLabel,
        createdAt: date.format(report.createdAt),
        status: report.statusLabel,
        creator: report.createdBy?.fullName ?? '',
        records: report.recordCount,
      })),
      { rightToLeft: true },
    );
  }

  async findOne(id: string): Promise<ReportView> {
    const report = await this.reportsRepository.findOne({
      where: { id },
      relations: { createdBy: true },
    });
    if (!report) throw new NotFoundException('گزارش یافت نشد');
    return toView(report);
  }

  /**
   * Builds the file while the request waits. A build that fails is kept, with
   * status `failed`, so the list shows what happened.
   */
  async generate(
    dto: CreateReportDto,
    createdById: string,
  ): Promise<ReportView> {
    if (dto.from > dto.to) {
      throw new BadRequestException('تاریخ شروع نباید بعد از تاریخ پایان باشد');
    }
    const { id } = await this.reportsRepository.save(
      this.reportsRepository.create({
        title: dto.title || REPORT_TYPES[dto.type].title,
        type: dto.type,
        status: ReportStatus.PROCESSING,
        dateFrom: dto.from,
        dateTo: dto.to,
        createdById,
      }),
    );
    try {
      const { file, recordCount } = await buildReport(
        this.dataSource,
        dto.type,
        { from: dto.from, to: dto.to },
      );
      await this.reportsRepository.update(id, {
        status: ReportStatus.COMPLETED,
        recordCount,
        fileSize: file.length,
        file,
      });
    } catch (error) {
      this.logger.error(
        `Report ${id} failed`,
        error instanceof Error ? error.stack : String(error),
      );
      await this.reportsRepository.update(id, { status: ReportStatus.FAILED });
    }
    return this.findOne(id);
  }

  async download(
    id: string,
  ): Promise<{ file: Buffer; type: ReportType; from: string; to: string }> {
    const report = await this.reportsRepository.findOne({
      where: { id },
      select: {
        id: true,
        type: true,
        status: true,
        dateFrom: true,
        dateTo: true,
        file: true,
      },
    });
    if (!report) throw new NotFoundException('گزارش یافت نشد');
    if (report.status !== ReportStatus.COMPLETED || !report.file) {
      throw new ConflictException('فایل این گزارش آماده نیست');
    }
    return {
      file: report.file,
      type: report.type,
      from: report.dateFrom,
      to: report.dateTo,
    };
  }

  async remove(id: string): Promise<void> {
    const { affected } = await this.reportsRepository.delete(id);
    if (!affected) throw new NotFoundException('گزارش یافت نشد');
  }

  private filtered(query: QueryReportsDto) {
    const qb = this.reportsRepository
      .createQueryBuilder('report')
      .leftJoinAndSelect('report.createdBy', 'creator');
    if (query.search) {
      qb.andWhere('(report.title ILIKE :s OR creator.fullName ILIKE :s)', {
        s: `%${query.search}%`,
      });
    }
    if (query.type) {
      qb.andWhere('report.type = :type', { type: query.type });
    }
    if (query.category) {
      const types = Object.values(ReportType).filter(
        (type) => REPORT_TYPES[type].category === query.category,
      );
      qb.andWhere('report.type IN (:...types)', { types });
    }
    if (query.status) {
      qb.andWhere('report.status = :status', { status: query.status });
    }
    if (query.createdById) {
      qb.andWhere('report.createdById = :createdById', {
        createdById: query.createdById,
      });
    }
    if (query.from) {
      qb.andWhere('report.createdAt >= :start', {
        start: tehranDayRange(query.from).start,
      });
    }
    if (query.to) {
      qb.andWhere('report.createdAt < :end', {
        end: tehranDayRange(query.to).end,
      });
    }
    const direction = query.order === 'asc' ? 'ASC' : 'DESC';
    return qb
      .orderBy(`report.${query.sortBy}`, direction)
      .addOrderBy('report.id', 'ASC');
  }
}
