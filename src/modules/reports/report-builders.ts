import { Between, EntityManager, In } from 'typeorm';
import {
  PaymentMethod,
  PaymentPurpose,
  PaymentStatus,
  ReservationStatus,
} from '../../common/enums/admin-panel.enums.js';
import { ApprovalStatus } from '../../common/enums/approval-status.enum.js';
import {
  VaccineRecordStatus,
  VaccineType,
} from '../../common/enums/pet-file.enums.js';
import { buildXlsx, XlsxColumn } from '../../common/utils/excel.js';
import {
  TEHRAN_TIME_ZONE,
  tehranDayRange,
} from '../../common/utils/tehran-time.js';
import { ClinicReview } from '../clinics/entities/clinic-review.entity.js';
import { Clinic } from '../clinics/entities/clinic.entity.js';
import { Payment } from '../payments/entities/payment.entity.js';
import { paymentCode, PAYMENT_LABELS } from '../payments/payments.service.js';
import { PetVaccine } from '../pets/entities/pet-vaccine.entity.js';
import { Reservation } from '../reservations/entities/reservation.entity.js';
import {
  PAYMENT_STATUS_LABELS,
  PRIORITY_LABELS,
  reservationCode,
  RESERVATION_STATUS_LABELS,
  summarizePayments,
} from '../reservations/reservations.service.js';
import { User } from '../users/entities/user.entity.js';
import { VetReview } from '../vets/entities/vet-review.entity.js';
import { ReportType } from './report.constants.js';

/** Most rows one report holds. */
export const MAX_REPORT_ROWS = 10_000;

/** A `DataSource` or a transaction's manager. */
type Database = Pick<EntityManager, 'getRepository'>;

export interface ReportRange {
  from: string;
  to: string;
}

interface Sheet {
  name: string;
  columns: XlsxColumn[];
  rows: Record<string, unknown>[];
}

const jalali = (options: Intl.DateTimeFormatOptions, timeZone: string) =>
  new Intl.DateTimeFormat('fa-IR-u-ca-persian-nu-latn', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    ...options,
    timeZone,
  });
const dateTime = jalali(
  { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' },
  TEHRAN_TIME_ZONE,
);
const day = jalali({}, 'UTC');

const at = (value: Date | null) => (value ? dateTime.format(value) : '');
/** A `date` column: no time zone applies to it. */
const on = (ymd: string | null) =>
  ymd ? day.format(new Date(`${ymd}T00:00:00Z`)) : '';

const column = (header: string, key: string, width = 18): XlsxColumn => ({
  header,
  key,
  width,
});

/** The instants covering the whole range; `end` is exclusive. */
function instants({ from, to }: ReportRange) {
  return { start: tehranDayRange(from).start, end: tehranDayRange(to).end };
}

async function clinicNames(dataSource: Database, userIds: (string | null)[]) {
  const ids = [...new Set(userIds.filter((id): id is string => !!id))];
  if (ids.length === 0) return new Map<string, string>();
  const clinics = await dataSource
    .getRepository(Clinic)
    .find({ where: { userId: In(ids) } });
  return new Map(clinics.map((clinic) => [clinic.userId, clinic.name]));
}

async function paymentsByReservation(dataSource: Database, ids: string[]) {
  const map = new Map<string, Payment[]>();
  if (ids.length === 0) return map;
  const payments = await dataSource
    .getRepository(Payment)
    .find({ where: { reservationId: In(ids) } });
  for (const payment of payments) {
    const list = map.get(payment.reservationId!) ?? [];
    list.push(payment);
    map.set(payment.reservationId!, list);
  }
  return map;
}

/** Reservations whose appointment falls in the range. */
function scheduledIn(dataSource: Database, range: ReportRange) {
  return dataSource
    .getRepository(Reservation)
    .createQueryBuilder('r')
    .leftJoinAndSelect('r.owner', 'owner')
    .leftJoinAndSelect('r.pet', 'pet')
    .leftJoinAndSelect('r.vet', 'vet')
    .where('r.scheduledAt >= :start AND r.scheduledAt < :end', instants(range))
    .orderBy('r.scheduledAt', 'ASC')
    .take(MAX_REPORT_ROWS);
}

async function reservationsSheet(
  dataSource: Database,
  range: ReportRange,
): Promise<Sheet> {
  const reservations = await scheduledIn(dataSource, range).getMany();
  const clinics = await clinicNames(
    dataSource,
    reservations.map((r) => r.clinicId),
  );
  const payments = await paymentsByReservation(
    dataSource,
    reservations.map((r) => r.id),
  );
  return {
    name: 'Reservations',
    columns: [
      column('شناسه رزرو', 'code', 14),
      column('صاحب پت', 'owner', 22),
      column('موبایل', 'phone', 16),
      column('پت', 'pet'),
      column('کلینیک/مرکز', 'clinic', 26),
      column('دامپزشک', 'vet', 22),
      column('خدمت', 'service', 24),
      column('تاریخ و ساعت', 'scheduledAt', 20),
      column('وضعیت رزرو', 'status', 16),
      column('اولویت', 'priority', 12),
      column('وضعیت پرداخت', 'payment', 18),
      column('مبلغ (تومان)', 'price', 14),
    ],
    rows: reservations.map((r) => ({
      code: reservationCode(r.number),
      owner: r.owner?.fullName ?? '',
      phone: r.owner?.phoneNumber ?? '',
      pet: r.pet?.name ?? '',
      clinic: (r.clinicId && clinics.get(r.clinicId)) || '',
      vet: r.vet?.fullName ?? '',
      service: r.serviceName,
      scheduledAt: at(r.scheduledAt),
      status: RESERVATION_STATUS_LABELS[r.status],
      priority: PRIORITY_LABELS[r.priority],
      payment:
        PAYMENT_STATUS_LABELS[
          summarizePayments(payments.get(r.id) ?? []).status
        ],
      price: r.price,
    })),
  };
}

const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  [PaymentMethod.ONLINE]: 'آنلاین',
  [PaymentMethod.CASH]: 'نقدی',
  [PaymentMethod.WALLET]: 'کیف پول',
};

async function revenueSheet(
  dataSource: Database,
  range: ReportRange,
): Promise<Sheet> {
  const payments = await dataSource
    .getRepository(Payment)
    .createQueryBuilder('p')
    .leftJoinAndSelect('p.user', 'user')
    .leftJoinAndSelect('p.reservation', 'r')
    .where('p.status IN (:...statuses)', {
      statuses: [PaymentStatus.SUCCESS, PaymentStatus.REFUNDED],
    })
    .andWhere('p.paidAt >= :start AND p.paidAt < :end', instants(range))
    .orderBy('p.paidAt', 'ASC')
    .take(MAX_REPORT_ROWS)
    .getMany();
  const clinics = await clinicNames(
    dataSource,
    payments.map((p) => p.reservation?.clinicId ?? null),
  );
  return {
    name: 'Revenue',
    columns: [
      column('شناسه تراکنش', 'code', 14),
      column('پرداخت‌کننده', 'payer', 22),
      column('موبایل', 'phone', 16),
      column('بابت', 'purpose', 12),
      column('شناسه رزرو', 'reservation', 14),
      column('خدمت', 'service', 24),
      column('کلینیک/مرکز', 'clinic', 26),
      column('روش', 'method', 12),
      column('درگاه', 'gateway', 14),
      column('وضعیت', 'status', 16),
      column('تاریخ پرداخت', 'paidAt', 20),
      column('مبلغ (تومان)', 'amount', 14),
      column('بازگشت وجه', 'refunded', 14),
      column('خالص', 'net', 14),
    ],
    rows: payments.map((p) => ({
      code: paymentCode(p.number),
      payer: p.user?.fullName ?? '',
      phone: p.user?.phoneNumber ?? '',
      purpose: p.purpose === PaymentPurpose.SUBSCRIPTION ? 'اشتراک' : 'رزرو',
      reservation: p.reservation ? reservationCode(p.reservation.number) : '',
      service: p.reservation?.serviceName ?? '',
      clinic:
        (p.reservation?.clinicId && clinics.get(p.reservation.clinicId)) || '',
      method: PAYMENT_METHOD_LABELS[p.method],
      gateway: p.gateway ?? '',
      status: PAYMENT_LABELS[p.status],
      paidAt: at(p.paidAt),
      amount: p.finalAmount,
      refunded: p.refundedAmount,
      net: p.finalAmount - p.refundedAmount,
    })),
  };
}

const average = (values: number[]) =>
  values.length
    ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10
    : '';

/** One row per vet with a reservation or an approved review in the range. */
async function vetPerformanceSheet(
  dataSource: Database,
  range: ReportRange,
): Promise<Sheet> {
  const { start, end } = instants(range);
  // Totals must cover every reservation, so this query is not capped.
  const reservations = await dataSource.getRepository(Reservation).find({
    where: { scheduledAt: Between(start, new Date(end.getTime() - 1)) },
  });
  const reviews = await dataSource.getRepository(VetReview).find({
    where: {
      status: ApprovalStatus.APPROVED,
      createdAt: Between(start, new Date(end.getTime() - 1)),
    },
  });
  const ids = [
    ...new Set([
      ...reservations.flatMap((r) => r.vetId ?? []),
      ...reviews.map((review) => review.vetId),
    ]),
  ];
  const vets = ids.length
    ? await dataSource
        .getRepository(User)
        .find({ where: { id: In(ids) }, order: { fullName: 'ASC' } })
    : [];
  const payments = await paymentsByReservation(
    dataSource,
    reservations.filter((r) => r.vetId).map((r) => r.id),
  );
  return {
    name: 'Vet performance',
    columns: [
      column('دامپزشک', 'vet', 24),
      column('موبایل', 'phone', 16),
      column('کل رزروها', 'total', 12),
      column('انجام شده', 'completed', 12),
      column('فعال', 'active', 10),
      column('لغو شده', 'cancelled', 12),
      column('عدم مراجعه', 'noShow', 14),
      column('درآمد خالص (تومان)', 'revenue', 20),
      column('تعداد نظر', 'reviews', 12),
      column('میانگین امتیاز', 'rating', 16),
    ],
    rows: vets.map((vet) => {
      const own = reservations.filter((r) => r.vetId === vet.id);
      const count = (...statuses: ReservationStatus[]) =>
        own.filter((r) => statuses.includes(r.status)).length;
      const ratings = reviews
        .filter((review) => review.vetId === vet.id)
        .map((review) => review.rating);
      return {
        vet: vet.fullName ?? '',
        phone: vet.phoneNumber,
        total: own.length,
        completed: count(ReservationStatus.COMPLETED),
        active: count(ReservationStatus.PENDING, ReservationStatus.CONFIRMED),
        cancelled: count(ReservationStatus.CANCELLED),
        noShow: count(ReservationStatus.NO_SHOW),
        revenue: own.reduce(
          (sum, r) =>
            sum + summarizePayments(payments.get(r.id) ?? []).paidAmount,
          0,
        ),
        reviews: ratings.length,
        rating: average(ratings),
      };
    }),
  };
}

async function satisfactionSheet(
  dataSource: Database,
  range: ReportRange,
): Promise<Sheet> {
  const { start, end } = instants(range);
  const where = {
    status: ApprovalStatus.APPROVED,
    createdAt: Between(start, new Date(end.getTime() - 1)),
  };
  const vetReviews = await dataSource.getRepository(VetReview).find({
    where,
    relations: { author: true, vet: { user: true } },
    take: MAX_REPORT_ROWS,
  });
  const clinicReviews = await dataSource.getRepository(ClinicReview).find({
    where,
    relations: { author: true, clinic: true },
    take: MAX_REPORT_ROWS,
  });
  const all = [
    ...vetReviews.map((review) => ({
      review,
      kind: 'دامپزشک',
      target: review.vet?.user?.fullName ?? '',
    })),
    ...clinicReviews.map((review) => ({
      review,
      kind: 'کلینیک',
      target: review.clinic?.name ?? '',
    })),
  ]
    .sort((a, b) => a.review.createdAt.getTime() - b.review.createdAt.getTime())
    .slice(0, MAX_REPORT_ROWS);
  return {
    name: 'Satisfaction',
    columns: [
      column('تاریخ ثبت', 'createdAt', 20),
      column('نوع', 'kind', 12),
      column('دامپزشک/کلینیک', 'target', 26),
      column('نویسنده', 'author', 22),
      column('امتیاز (از ۵)', 'rating', 14),
      column('نظر', 'comment', 60),
      column('پاسخ', 'reply', 40),
    ],
    rows: all.map(({ review, kind, target }) => ({
      createdAt: at(review.createdAt),
      kind,
      target,
      author: review.author?.fullName ?? '',
      rating: review.rating,
      comment: review.comment,
      reply: review.reply ?? '',
    })),
  };
}

const VACCINE_TYPE_LABELS: Record<VaccineType, string> = {
  [VaccineType.MANDATORY]: 'اجباری',
  [VaccineType.OPTIONAL]: 'اختیاری',
  [VaccineType.BOOSTER]: 'یادآور',
};

const VACCINE_STATUS_LABELS: Record<VaccineRecordStatus, string> = {
  [VaccineRecordStatus.DONE]: 'انجام شده',
  [VaccineRecordStatus.PENDING]: 'در انتظار',
  [VaccineRecordStatus.CANCELLED]: 'لغو شده',
};

async function vaccinationSheet(
  dataSource: Database,
  { from, to }: ReportRange,
): Promise<Sheet> {
  const vaccines = await dataSource.getRepository(PetVaccine).find({
    where: { vaccineDate: Between(from, to) },
    relations: { pet: { owner: true }, vet: true },
    order: { vaccineDate: 'ASC' },
    take: MAX_REPORT_ROWS,
  });
  return {
    name: 'Vaccination',
    columns: [
      column('پت', 'pet'),
      column('صاحب پت', 'owner', 22),
      column('موبایل', 'phone', 16),
      column('واکسن', 'vaccine', 26),
      column('نوع', 'type', 12),
      column('تاریخ تزریق', 'date', 16),
      column('نوبت بعدی', 'next', 16),
      column('وضعیت', 'status', 14),
      column('دامپزشک', 'vet', 22),
      column('محل تزریق', 'place', 26),
    ],
    rows: vaccines.map((v) => ({
      pet: v.pet?.name ?? '',
      owner: v.pet?.owner?.fullName ?? '',
      phone: v.pet?.owner?.phoneNumber ?? '',
      vaccine: v.vaccineName,
      type: v.type ? VACCINE_TYPE_LABELS[v.type as VaccineType] : '',
      date: on(v.vaccineDate),
      next: on(v.nextDueDate),
      status: VACCINE_STATUS_LABELS[v.status as VaccineRecordStatus],
      vet: v.vet?.fullName ?? '',
      place: v.place ?? '',
    })),
  };
}

const SHEETS: Record<
  ReportType,
  (dataSource: Database, range: ReportRange) => Promise<Sheet>
> = {
  [ReportType.RESERVATIONS]: reservationsSheet,
  [ReportType.REVENUE]: revenueSheet,
  [ReportType.VET_PERFORMANCE]: vetPerformanceSheet,
  [ReportType.OWNER_SATISFACTION]: satisfactionSheet,
  [ReportType.VACCINATION]: vaccinationSheet,
};

/** The report's Excel file and how many data rows it holds. */
export async function buildReport(
  dataSource: Database,
  type: ReportType,
  range: ReportRange,
): Promise<{ file: Buffer; recordCount: number }> {
  const sheet = await SHEETS[type](dataSource, range);
  return {
    file: await buildXlsx(sheet.name, sheet.columns, sheet.rows, {
      rightToLeft: true,
    }),
    recordCount: sheet.rows.length,
  };
}
