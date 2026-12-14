import { endOfWeek, getDaysInMonth, startOfWeek } from 'date-fns';

import { addDaysKey, combineDateTime, formatDateKey, formatTime, fromDateKey, isoWeekday, toDateKey } from '@/domain/dates';
import type { Agenda, DateKey, RecurringRule } from '@/domain/models';
import { compareAgenda, displayTitle } from '@/domain/services/agendaService';
import { presetFor } from '@/domain/recurrence';

const WEEKDAY_SHORT = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Calendar month containing `today`. */
export function monthBounds(today: DateKey): { start: DateKey; end: DateKey } {
  const start = `${today.slice(0, 7)}-01` as DateKey;
  const end = addDaysKey(toDateKey(new Date(fromDateKey(start).getFullYear(), fromDateKey(start).getMonth() + 1, 1)), -1);
  return { start, end };
}

/** Today through the next 6 days (fevent “Next 7 days”). */
export function rollingWeekRange(today: DateKey): { start: DateKey; end: DateKey } {
  return { start: today, end: addDaysKey(today, 6) };
}

/** Monday–Sunday week that contains `day` (Events month groups). */
export function mondayWeekBounds(day: DateKey): { start: DateKey; end: DateKey } {
  const start = toDateKey(startOfWeek(fromDateKey(day), { weekStartsOn: 1 }));
  const end = toDateKey(endOfWeek(fromDateKey(day), { weekStartsOn: 1 }));
  return { start, end };
}

/** Occurrences loaded for the Events hub: a few weeks back through this month. */
export function eventWindow(today: DateKey): { from: DateKey; to: DateKey } {
  const { start, end } = monthBounds(today);
  return { from: addDaysKey(start, -21), to: end };
}

export function eventHasEnded(a: Agenda, now: Date): boolean {
  if (a.occurrence.status === 'completed' || a.occurrence.status === 'missed') return true;
  if (a.occurrence.status === 'cancelled') return true;
  const endDate = a.occurrence.endDate ?? a.occurrence.date;
  if (a.task.allDay) return combineDateTime(endDate, '23:59').getTime() <= now.getTime();
  const endTime = a.occurrence.endTime ?? a.occurrence.startTime;
  if (!endTime) return false;
  return combineDateTime(endDate, endTime).getTime() <= now.getTime();
}

/** “In 1 hr” / “In 30 min” when the start is still ahead. */
export function startsInLabel(a: Agenda, now: Date): string | null {
  if (eventHasEnded(a, now) || a.task.allDay || !a.occurrence.startTime) return null;
  const start = combineDateTime(a.occurrence.date, a.occurrence.startTime);
  const mins = Math.round((start.getTime() - now.getTime()) / 60000);
  if (mins <= 0) return null;
  if (mins < 60) return `In ${mins} min`;
  if (mins < 90) return 'In 1 hr';
  const hours = Math.round(mins / 60);
  return hours === 1 ? 'In 1 hr' : `In ${hours} hr`;
}

export function eventTimeRange(a: Agenda): string {
  if (a.task.allDay) return 'All day';
  const start = a.occurrence.startTime ? formatTime(a.occurrence.startTime) : '';
  const end = a.occurrence.endTime ? formatTime(a.occurrence.endTime) : '';
  if (start && end) return `${start} – ${end}`;
  return start || '—';
}

export function attendeeCount(raw: string | null | undefined): number {
  if (!raw?.trim()) return 0;
  return raw
    .split(/[,;\n]|(?:\s+and\s+)/i)
    .map((part) => part.trim())
    .filter(Boolean).length;
}

function ordinalWeekday(date: DateKey): string {
  const d = fromDateKey(date);
  const day = d.getDate();
  const name = WEEKDAY_SHORT[isoWeekday(date)] ?? '';
  const nth = Math.ceil(day / 7);
  if (day + 7 > getDaysInMonth(d)) return `Last ${name}`;
  const suffix = nth === 1 ? '1st' : nth === 2 ? '2nd' : nth === 3 ? '3rd' : `${nth}th`;
  return `${suffix} ${name}`;
}

/** Short word on a compact event row: Daily, Weekly, Weekdays. */
export function recurrenceWord(rule: RecurringRule): string {
  const preset = presetFor(rule);
  if (preset === 'weekdays') return 'Weekdays';
  if (preset === 'weekends') return 'Weekends';
  if (rule.frequency === 'daily') return 'Daily';
  if (rule.frequency === 'weekly') return 'Weekly';
  if (rule.frequency === 'monthly') return 'Monthly';
  return 'Yearly';
}

/** Series card chip: “Weekly • Tue”, “Monthly • 2nd Thu”. */
export function recurrenceBadge(rule: RecurringRule): string {
  const preset = presetFor(rule);
  if (preset === 'daily') return 'Daily';
  if (preset === 'weekdays') return 'Weekdays';
  if (preset === 'weekends') return 'Weekends';
  if (preset === 'yearly' || rule.frequency === 'yearly') return 'Yearly';
  if (rule.frequency === 'weekly') {
    const days = (rule.byWeekday?.length ? rule.byWeekday : [isoWeekday(rule.startDate)]).map((d) => WEEKDAY_SHORT[d]);
    return days.length === 1 ? `Weekly • ${days[0]}` : `Weekly • ${days.join(', ')}`;
  }
  if (rule.frequency === 'monthly') {
    if (rule.byMonthday && rule.byMonthday !== fromDateKey(rule.startDate).getDate()) return `Monthly • day ${rule.byMonthday}`;
    return `Monthly • ${ordinalWeekday(rule.startDate)}`;
  }
  return recurrenceWord(rule);
}

export function matchEventText(a: Agenda, text: string): boolean {
  const q = text.trim().toLowerCase();
  if (!q) return true;
  const hay = [displayTitle(a), a.task.location ?? '', a.task.attendees ?? '', a.category?.name ?? ''].join(' ').toLowerCase();
  return hay.includes(q);
}

export interface EventListFilter {
  sort: 'earliest' | 'latest';
  range: 'all' | 'today' | 'week' | 'month';
  type: 'all' | 'once' | 'recurring';
  withLocation: boolean;
  ended: boolean;
}

export const DEFAULT_EVENT_FILTER: EventListFilter = {
  sort: 'earliest',
  range: 'all',
  type: 'all',
  withLocation: false,
  ended: false,
};

export function eventFilterActive(filter: EventListFilter): boolean {
  return (
    filter.sort !== 'earliest' ||
    filter.range !== 'all' ||
    filter.type !== 'all' ||
    filter.withLocation ||
    filter.ended
  );
}

export function applyEventFilter(items: Agenda[], filter: EventListFilter, today: DateKey, now: Date): Agenda[] {
  const week = rollingWeekRange(today);
  const month = monthBounds(today);
  let out = items.filter((a) => a.occurrence.status !== 'cancelled');
  if (filter.range === 'today') out = out.filter((a) => a.occurrence.date === today);
  if (filter.range === 'week') out = out.filter((a) => a.occurrence.date >= week.start && a.occurrence.date <= week.end);
  if (filter.range === 'month') out = out.filter((a) => a.occurrence.date >= month.start && a.occurrence.date <= month.end);
  if (filter.type === 'once') out = out.filter((a) => !a.rule);
  if (filter.type === 'recurring') out = out.filter((a) => !!a.rule);
  if (filter.withLocation) out = out.filter((a) => !!a.task.location?.trim());
  if (filter.ended) out = out.filter((a) => eventHasEnded(a, now));
  out.sort(compareAgenda);
  if (filter.sort === 'latest') out.reverse();
  return out;
}

export type CategoryScope = 'all' | 'upcoming' | 'recurring' | 'past';

export function applyCategoryScope(items: Agenda[], scope: CategoryScope, today: DateKey, now: Date): Agenda[] {
  if (scope === 'upcoming') return items.filter((a) => a.occurrence.date >= today && !eventHasEnded(a, now));
  if (scope === 'past') return items.filter((a) => a.occurrence.date < today || eventHasEnded(a, now));
  if (scope === 'recurring') return items.filter((a) => !!a.rule);
  return items;
}

export function splitEarlierUpcoming(items: Agenda[], now: Date): { earlier: Agenda[]; upcoming: Agenda[] } {
  const earlier: Agenda[] = [];
  const upcoming: Agenda[] = [];
  for (const a of [...items].sort(compareAgenda)) {
    if (eventHasEnded(a, now)) earlier.push(a);
    else upcoming.push(a);
  }
  return { earlier, upcoming };
}

function seriesRank(a: Agenda, today: DateKey): string {
  const future = a.occurrence.date >= today ? '0' : '1';
  const pending = a.occurrence.status === 'pending' ? '0' : '1';
  return `${future}${pending}${a.occurrence.date}${a.occurrence.startTime ?? '99:99'}`;
}

/** One card per active event series. Prefers the next pending occurrence. */
export function activeSeries(items: Agenda[], today: DateKey): Agenda[] {
  const best = new Map<string, Agenda>();
  for (const a of items) {
    if (a.task.kind !== 'event' || !a.rule) continue;
    if (a.occurrence.status === 'cancelled') continue;
    if (a.rule.endDate && a.rule.endDate < today) continue;
    const prev = best.get(a.task.id);
    if (!prev || seriesRank(a, today) < seriesRank(prev, today)) best.set(a.task.id, a);
  }
  return [...best.values()].sort(compareAgenda);
}

export interface EventStats {
  today: number;
  todayUpcoming: number;
  week: number;
  month: number;
  recurring: number;
}

export function eventStats(items: Agenda[], today: DateKey, now: Date): EventStats {
  const events = items.filter((a) => a.task.kind === 'event' && a.occurrence.status !== 'cancelled');
  const week = rollingWeekRange(today);
  const month = monthBounds(today);
  const todayItems = events.filter((a) => a.occurrence.date === today);
  return {
    today: todayItems.length,
    todayUpcoming: todayItems.filter((a) => !eventHasEnded(a, now)).length,
    week: events.filter((a) => a.occurrence.date >= week.start && a.occurrence.date <= week.end).length,
    month: events.filter((a) => a.occurrence.date >= month.start && a.occurrence.date <= month.end).length,
    recurring: activeSeries(events, today).length,
  };
}

/** Event rows whose date falls in the current calendar month, keyed by category id. */
export function categoryMonthCounts(items: Agenda[], today: DateKey): Map<string, number> {
  const { start, end } = monthBounds(today);
  const map = new Map<string, number>();
  for (const a of items) {
    if (a.task.kind !== 'event' || !a.category || a.occurrence.status === 'cancelled') continue;
    if (a.occurrence.date < start || a.occurrence.date > end) continue;
    map.set(a.category.id, (map.get(a.category.id) ?? 0) + 1);
  }
  return map;
}

export interface DayGroup {
  date: DateKey;
  label: string;
  items: Agenda[];
}

export interface WeekGroup {
  start: DateKey;
  label: string;
  days: DayGroup[];
}

export function daySectionLabel(day: DateKey, today: DateKey): string {
  if (day === today) return `TODAY • ${formatDateKey(day, 'EEE, MMM d').toUpperCase()}`;
  return `${formatDateKey(day, 'EEE').toUpperCase()} • ${formatDateKey(day, 'MMM d').toUpperCase()}`;
}

export function weekSectionLabel(start: DateKey, end: DateKey, today: DateKey): string {
  const thisWeek = mondayWeekBounds(today);
  const nextStart = addDaysKey(thisWeek.start, 7);
  const range =
    start.slice(0, 7) === end.slice(0, 7)
      ? `${formatDateKey(start, 'MMM d').toUpperCase()} – ${formatDateKey(end, 'd')}`
      : `${formatDateKey(start, 'MMM d').toUpperCase()} – ${formatDateKey(end, 'MMM d').toUpperCase()}`;
  if (start === thisWeek.start) return `THIS WEEK • ${range}`;
  if (start === nextStart) return `NEXT WEEK • ${range}`;
  return range;
}

export function groupByDay(items: Agenda[], today: DateKey): DayGroup[] {
  const dates = [...new Set(items.map((a) => a.occurrence.date))].sort();
  return dates.map((date) => ({
    date,
    label: daySectionLabel(date, today),
    items: items.filter((a) => a.occurrence.date === date).sort(compareAgenda),
  }));
}

export function groupByWeek(items: Agenda[], today: DateKey): WeekGroup[] {
  const weeks = new Map<string, WeekGroup>();
  for (const day of groupByDay(items, today)) {
    const bounds = mondayWeekBounds(day.date);
    const existing = weeks.get(bounds.start);
    if (existing) existing.days.push(day);
    else weeks.set(bounds.start, { start: bounds.start, label: weekSectionLabel(bounds.start, bounds.end, today), days: [day] });
  }
  return [...weeks.values()].sort((a, b) => (a.start < b.start ? -1 : 1));
}
