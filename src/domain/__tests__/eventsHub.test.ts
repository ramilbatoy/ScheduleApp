import type { Agenda, Category, Occurrence, RecurringRule, Task } from '@/domain/models';
import {
  activeSeries,
  applyEventFilter,
  attendeeCount,
  daySectionLabel,
  DEFAULT_EVENT_FILTER,
  eventHasEnded,
  eventStats,
  groupByWeek,
  mondayWeekBounds,
  monthBounds,
  recurrenceBadge,
  rollingWeekRange,
  splitEarlierUpcoming,
  startsInLabel,
  weekSectionLabel,
} from '@/domain/eventsHub';

function rule(partial: Partial<RecurringRule> & Pick<RecurringRule, 'frequency' | 'startDate'>): RecurringRule {
  return {
    id: partial.id ?? 'rule',
    interval: 1,
    byWeekday: null,
    byMonthday: null,
    endDate: null,
    endCount: null,
    timezone: 'Asia/Manila',
    generatedUntil: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...partial,
  };
}

function event(opts: {
  id: string;
  date?: string;
  start?: string | null;
  end?: string | null;
  status?: Occurrence['status'];
  title?: string;
  location?: string | null;
  attendees?: string | null;
  category?: Category | null;
  taskId?: string;
  rule?: RecurringRule | null;
}): Agenda {
  const date = opts.date ?? '2026-12-08';
  const occurrence: Occurrence = {
    id: opts.id,
    taskId: opts.taskId ?? `t-${opts.id}`,
    date,
    startTime: opts.start === undefined ? '10:00' : opts.start,
    endTime: opts.end === undefined ? '11:00' : opts.end,
    endDate: null,
    status: opts.status ?? 'pending',
    completedAt: null,
    isCarriedForward: false,
    carryForwardCount: 0,
    source: 'manual',
    recurrenceInstanceKey: null,
    originalDate: date,
    isException: false,
    titleOverride: null,
    notesOverride: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };
  const task: Task = {
    id: opts.taskId ?? `t-${opts.id}`,
    kind: 'event',
    title: opts.title ?? opts.id,
    notes: '',
    categoryId: opts.category?.id ?? null,
    folderId: null,
    priority: 'medium',
    priorityExplicit: true,
    allDay: false,
    defaultStartTime: null,
    defaultEndTime: null,
    deadlineAt: null,
    recurringRuleId: opts.rule?.id ?? null,
    seriesId: null,
    reminderOffsetMinutes: null,
    deadlineReminderOffsetMinutes: null,
    reminderOffsets: null,
    reminderModes: null,
    location: opts.location ?? null,
    attendees: opts.attendees ?? null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    deletedAt: null,
  };
  return { occurrence, task, rule: opts.rule ?? null, category: opts.category ?? null, subtasks: [], folder: null, history: [] };
}

const work: Category = {
  id: 'work',
  name: 'Work',
  color: '#7C3AED',
  isDefault: true,
  sortOrder: 0,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

describe('events hub ranges', () => {
  const today = '2026-12-08';

  it('uses the calendar month and a rolling 7-day week', () => {
    expect(monthBounds(today)).toEqual({ start: '2026-12-01', end: '2026-12-31' });
    expect(rollingWeekRange(today)).toEqual({ start: '2026-12-08', end: '2026-12-14' });
    expect(mondayWeekBounds(today)).toEqual({ start: '2026-12-07', end: '2026-12-13' });
    expect(weekSectionLabel('2026-12-07', '2026-12-13', today)).toBe('THIS WEEK • DEC 7 – 13');
    expect(weekSectionLabel('2026-12-14', '2026-12-20', today)).toBe('NEXT WEEK • DEC 14 – 20');
    expect(daySectionLabel(today, today)).toBe('TODAY • TUE, DEC 8');
  });

  it('counts today, the next 7 days, the month, and active series', () => {
    const weekly = rule({ id: 'w', frequency: 'weekly', startDate: '2026-12-08', byWeekday: [2] });
    const items = [
      event({ id: 'kick', date: '2026-12-08', start: '10:00', end: '10:45', status: 'completed', rule: weekly, taskId: 'kick-task' }),
      event({ id: 'sync', date: '2026-12-08', start: '14:30', end: '15:30', category: work }),
      event({ id: 'thu', date: '2026-12-10', start: '11:00', end: '12:00', rule: weekly, taskId: 'kick-task' }),
      event({ id: 'next', date: '2027-01-05', start: '09:00', end: '10:00' }),
    ];
    const now = new Date(2026, 11, 8, 12, 0, 0);
    const stats = eventStats(items, today, now);
    expect(stats.today).toBe(2);
    expect(stats.todayUpcoming).toBe(1);
    expect(stats.week).toBe(3);
    expect(stats.month).toBe(3);
    expect(stats.recurring).toBe(1);
    expect(activeSeries(items, today).map((a) => a.occurrence.id)).toEqual(['thu']);
  });

  it('splits earlier and upcoming by the clock and labels a later start', () => {
    const now = new Date(2026, 11, 8, 13, 30, 0);
    const early = event({ id: 'early', start: '10:00', end: '10:45', status: 'completed' });
    const later = event({ id: 'later', start: '14:30', end: '15:30' });
    const split = splitEarlierUpcoming([later, early], now);
    expect(split.earlier.map((a) => a.occurrence.id)).toEqual(['early']);
    expect(split.upcoming.map((a) => a.occurrence.id)).toEqual(['later']);
    expect(eventHasEnded(early, now)).toBe(true);
    expect(startsInLabel(later, now)).toBe('In 1 hr');
  });

  it('formats recurrence chips and attendee counts', () => {
    expect(recurrenceBadge(rule({ frequency: 'weekly', startDate: '2026-12-08', byWeekday: [2] }))).toBe('Weekly • Tue');
    expect(recurrenceBadge(rule({ frequency: 'monthly', startDate: '2026-12-10', byMonthday: 10 }))).toBe('Monthly • 2nd Thu');
    expect(recurrenceBadge(rule({ frequency: 'monthly', startDate: '2026-12-25', byMonthday: 25 }))).toBe('Monthly • Last Fri');
    expect(attendeeCount('Ada, Grace')).toBe(2);
    expect(attendeeCount('Ada and Grace')).toBe(2);
    expect(attendeeCount('  ')).toBe(0);
  });

  it('filters by location and groups a month into Monday weeks', () => {
    const items = [
      event({ id: 'room', date: '2026-12-08', location: 'Room B' }),
      event({ id: 'link', date: '2026-12-10', location: null }),
      event({ id: 'dinner', date: '2026-12-15', location: 'Home' }),
    ];
    const located = applyEventFilter(items, { ...DEFAULT_EVENT_FILTER, withLocation: true }, '2026-12-08', new Date(2026, 11, 8, 9, 0, 0));
    expect(located.map((a) => a.occurrence.id)).toEqual(['room', 'dinner']);
    const weeks = groupByWeek(items, '2026-12-08');
    expect(weeks.map((w) => w.label)).toEqual(['THIS WEEK • DEC 7 – 13', 'NEXT WEEK • DEC 14 – 20']);
    expect(weeks[0]?.days.map((d) => d.date)).toEqual(['2026-12-08', '2026-12-10']);
  });
});
