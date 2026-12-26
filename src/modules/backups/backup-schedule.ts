/** Automatic backup times are Tehran wall-clock times (UTC+3:30, no DST). */
const TEHRAN_OFFSET_MS = 3.5 * 3_600_000;
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
const SATURDAY = 6;

const persianDay = new Intl.DateTimeFormat('en-u-ca-persian', {
  day: 'numeric',
  timeZone: 'UTC',
});

/**
 * The latest moment at or before `now` when an automatic backup should have
 * run. Weekly means Saturday; monthly means the first day of the Jalali month.
 */
export function lastBackupSlot(
  now: Date,
  frequency: string,
  time: string,
): Date {
  const [hour, minute] = /^([01]\d|2[0-3]):[0-5]\d$/.test(time)
    ? time.split(':').map(Number)
    : [3, 0];
  // Shifted so that the UTC getters read as Tehran time.
  const local = now.getTime() + TEHRAN_OFFSET_MS;
  const slot = new Date(local);

  if (frequency === 'hourly') {
    slot.setUTCMinutes(minute, 0, 0);
    if (slot.getTime() > local) slot.setTime(slot.getTime() - HOUR_MS);
  } else {
    slot.setUTCHours(hour, minute, 0, 0);
    if (slot.getTime() > local) slot.setTime(slot.getTime() - DAY_MS);
    const isRunDay = (day: Date) =>
      frequency === 'weekly'
        ? day.getUTCDay() === SATURDAY
        : frequency === 'monthly'
          ? persianDay.format(day) === '1'
          : true;
    while (!isRunDay(slot)) slot.setTime(slot.getTime() - DAY_MS);
  }
  return new Date(slot.getTime() - TEHRAN_OFFSET_MS);
}
