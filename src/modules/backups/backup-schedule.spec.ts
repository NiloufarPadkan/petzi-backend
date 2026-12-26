import { lastBackupSlot } from './backup-schedule.js';

const slot = (now: string, frequency: string, time = '02:00') =>
  lastBackupSlot(new Date(now), frequency, time).toISOString();

describe('lastBackupSlot', () => {
  it('uses today once the Tehran time has passed, otherwise yesterday', () => {
    // 02:00 in Tehran is 22:30 UTC on the day before.
    expect(slot('2026-12-26T22:30:00Z', 'daily')).toBe(
      '2026-12-26T22:30:00.000Z',
    );
    expect(slot('2026-12-26T22:29:00Z', 'daily')).toBe(
      '2026-12-25T22:30:00.000Z',
    );
  });

  it('runs hourly on the minute', () => {
    expect(slot('2026-12-26T10:10:00Z', 'hourly', '00:15')).toBe(
      '2026-12-26T09:45:00.000Z',
    );
  });

  it('runs weekly on Saturday', () => {
    // 2026-12-26 is a Saturday.
    expect(slot('2026-12-30T12:00:00Z', 'weekly')).toBe(
      '2026-12-25T22:30:00.000Z',
    );
  });

  it('runs monthly on the first Jalali day', () => {
    // 1 Dey 1405 is 2026-12-22.
    expect(slot('2026-12-30T12:00:00Z', 'monthly')).toBe(
      '2026-12-21T22:30:00.000Z',
    );
  });

  it('falls back to 03:00 when the stored time is not valid', () => {
    expect(slot('2026-12-26T12:00:00Z', 'daily', 'soon')).toBe(
      '2026-12-25T23:30:00.000Z',
    );
  });
});
