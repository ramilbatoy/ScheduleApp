import { addDays, addMonths, differenceInCalendarDays, format, isValid, parse } from 'date-fns';

import type { DateKey, TimeOfDay } from './models';

/** Injectable time source so services and tests agree on "now". */
export interface Clock {
  now(): Date;
}

export const systemClock: Clock = { now: () => new Date() };

export function fixedClock(iso: string | Date): Clock & { set(d: string | Date): void } {
  let current = new Date(iso);
  return {
    now: () => new Date(current),
    set: (d) => {
      current = new Date(d);
    },
  };
}

export function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isDateKey(v: unknown): v is DateKey {
  return typeof v === 'string' && DATE_RE.test(v) && isValid(parse(v, 'yyyy-MM-dd', new Date(2000, 0, 1)));
}

export function isTimeOfDay(v: unknown): v is TimeOfDay {
  return typeof v === 'string' && TIME_RE.test(v);
}

/** Local civil date of an instant. */
export function toDateKey(d: Date): DateKey {
  return format(d, 'yyyy-MM-dd');
}

/** Local midnight of a civil date. */
export function fromDateKey(key: DateKey): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function todayKey(clock: Clock): DateKey {
  return toDateKey(clock.now());
}

export function addDaysKey(key: DateKey, n: number): DateKey {
  return toDateKey(addDays(fromDateKey(key), n));
}

/** Adds calendar months, clamping to the last day of shorter months. */
export function addMonthsKeySafe(key: DateKey, n: number): DateKey {
  return toDateKey(addMonths(fromDateKey(key), n));
}

export function diffDays(later: DateKey, earlier: DateKey): number {
  return differenceInCalendarDays(fromDateKey(later), fromDateKey(earlier));
}

/** Instant for a civil date + wall time in the device zone (DST-correct via the JS engine). */
export function combineDateTime(date: DateKey, time: TimeOfDay | null): Date {
  const [y, m, d] = date.split('-').map(Number);
  if (!time) return new Date(y, m - 1, d);
  const [hh, mm] = time.split(':').map(Number);
  return new Date(y, m - 1, d, hh, mm);
}

export function nowIso(clock: Clock): string {
  return clock.now().toISOString();
}

/** ISO weekday Mon=1 … Sun=7. */
export function isoWeekday(key: DateKey): number {
  const js = fromDateKey(key).getDay();
  return js === 0 ? 7 : js;
}

export function dateRange(start: DateKey, end: DateKey): DateKey[] {
  const out: DateKey[] = [];
  for (let k = start; k <= end; k = addDaysKey(k, 1)) out.push(k);
  return out;
}

export function formatTime(time: TimeOfDay | null): string {
  if (!time) return '';
  const [h, m] = time.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, '0')} ${suffix}`;
}

/** Current local wall clock as `HH:mm` (minutes not snapped). Used to seed empty time pickers. */
export function nowTimeOfDay(clock: Clock = systemClock): TimeOfDay {
  const d = clock.now();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function formatDateKey(key: DateKey, pattern = 'EEE, MMM d'): string {
  return format(fromDateKey(key), pattern);
}

const WEEKDAY_ABBR = ['Sun', 'Mon', 'Tues', 'Wed', 'Thurs', 'Fri', 'Sat'] as const;

/** Day heading: "Dec 3 - Thurs". */
export function formatDayTitle(date: DateKey): string {
  const d = fromDateKey(date);
  return `${format(d, 'MMM d')} - ${WEEKDAY_ABBR[d.getDay()]}`;
}

/** Week heading with short months: "Dec 1 - 7" / "Nov 30 - Dec 6". */
export function formatWeekTitle(start: DateKey, end: DateKey): string {
  if (start.slice(0, 7) === end.slice(0, 7)) return `${formatDateKey(start, 'MMM d')} - ${formatDateKey(end, 'd')}`;
  return `${formatDateKey(start, 'MMM d')} - ${formatDateKey(end, 'MMM d')}`;
}

/**
 * True when the ISO instant is local midnight — used as “date only, no clock time set”
 * (End Date/Time defaults to none; picking a date without a time stores midnight).
 */
export function deadlineHasClockTime(iso: string): boolean {
  const d = new Date(iso);
  return d.getHours() !== 0 || d.getMinutes() !== 0;
}

/**
 * Short local date, plus time only when a clock time was set.
 * Assigned / Date on item detail uses {@link formatAssignedOrDate} in the same style.
 */
export function formatDeadline(iso: string): string {
  const d = new Date(iso);
  if (!deadlineHasClockTime(iso)) {
    return d.toLocaleString([], { month: 'short', day: 'numeric' });
  }
  return d.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

/** Assigned (task) / Date (event) display — same shape as {@link formatDeadline}. */
export function formatAssignedOrDate(date: DateKey, startTime: TimeOfDay | null, allDay: boolean): string {
  if (allDay || !startTime) {
    return format(fromDateKey(date), 'MMM d');
  }
  return combineDateTime(date, startTime).toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function minutesOf(time: TimeOfDay): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}
