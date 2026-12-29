import type { Response } from 'express';
import { buildXlsx, sendXlsx } from '../../common/utils/excel.js';
import { TEHRAN_TIME_ZONE } from '../../common/utils/tehran-time.js';
import type { Reservation } from '../reservations/entities/reservation.entity.js';
import {
  RESERVATION_STATUS_LABELS,
  reservationCode,
} from '../reservations/reservations.service.js';
import type { Range } from './clinic-analytics.service.js';

const COLUMNS = [
  { header: 'کد رزرو', key: 'code', width: 14 },
  { header: 'تاریخ و ساعت', key: 'scheduledAt', width: 20 },
  { header: 'پت', key: 'pet', width: 18 },
  { header: 'صاحب پت', key: 'owner', width: 24 },
  { header: 'خدمت', key: 'service', width: 24 },
  { header: 'دامپزشک', key: 'vet', width: 24 },
  { header: 'مبلغ (تومان)', key: 'price', width: 16 },
  { header: 'وضعیت', key: 'status', width: 16 },
];

/** YYYY-MM-DD HH:mm on the Tehran clock. */
const tehranDateTime = (date: Date) =>
  date.toLocaleString('sv-SE', {
    timeZone: TEHRAN_TIME_ZONE,
    dateStyle: 'short',
    timeStyle: 'short',
  });

/** Sends the reservations of a report range as an .xlsx download. */
export async function sendReservationsXlsx(
  res: Response,
  { range, rows }: { range: Range; rows: Reservation[] },
) {
  const file = await buildXlsx(
    'Reservations',
    COLUMNS,
    rows.map((r) => ({
      code: reservationCode(r.number),
      scheduledAt: tehranDateTime(r.scheduledAt),
      pet: r.pet?.name ?? '',
      owner: r.owner?.fullName ?? '',
      service: r.serviceName,
      vet: r.vet?.fullName ?? '',
      price: r.price,
      status: RESERVATION_STATUS_LABELS[r.status],
    })),
    { rightToLeft: true },
  );
  sendXlsx(res, `reservations-${range.from}_${range.to}.xlsx`, file);
}
