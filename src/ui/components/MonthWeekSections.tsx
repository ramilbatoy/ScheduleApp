import { addDays, endOfWeek, format, getWeekOfMonth, isSameMonth, startOfWeek } from 'date-fns';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { formatDateKey, fromDateKey, toDateKey } from '@/domain/dates';
import type { Agenda, DateKey } from '@/domain/models';
import { agendaAppearsCompleted } from '@/domain/services/subtaskService';
import { DayAgendaSections } from '@/ui/components/DayAgendaSections';
import { AppText, Badge, Icon } from '@/ui/components/primitives';
import { useTheme } from '@/ui/hooks';
import { radius, spacing } from '@/ui/theme';

const WEEK_STARTS_ON = 0 as const; // Sunday — matches monthview.jpeg week ranges

type WeekBucket = {
  key: string;
  label: string;
  start: DateKey;
  end: DateKey;
  items: Agenda[];
  isThisWeek: boolean;
};

function addMonthsSafe(d: Date, n: number): Date {
  const next = new Date(d);
  next.setMonth(next.getMonth() + n);
  return next;
}

function monthWeeks(monthAnchor: DateKey, today: DateKey, items: Agenda[]): WeekBucket[] {
  const monthStart = fromDateKey(`${monthAnchor.slice(0, 7)}-01` as DateKey);
  const monthEnd = addDays(addMonthsSafe(monthStart, 1), -1);
  const first = startOfWeek(monthStart, { weekStartsOn: WEEK_STARTS_ON });
  const last = endOfWeek(monthEnd, { weekStartsOn: WEEK_STARTS_ON });
  const todayStart = toDateKey(startOfWeek(fromDateKey(today), { weekStartsOn: WEEK_STARTS_ON }));
  const buckets: WeekBucket[] = [];
  for (let cursor = first; cursor <= last; cursor = addDays(cursor, 7)) {
    const weekStart = cursor;
    const weekEnd = endOfWeek(weekStart, { weekStartsOn: WEEK_STARTS_ON });
    const rangeStart = weekStart < monthStart ? monthStart : weekStart;
    const rangeEnd = weekEnd > monthEnd ? monthEnd : weekEnd;
    if (rangeStart > monthEnd || rangeEnd < monthStart) continue;
    const start = toDateKey(rangeStart);
    const end = toDateKey(rangeEnd);
    const weekItems = items.filter((a) => a.occurrence.date >= start && a.occurrence.date <= end);
    const n = getWeekOfMonth(rangeStart, { weekStartsOn: WEEK_STARTS_ON });
    const label =
      start === end
        ? `Week ${n} • ${formatDateKey(start, 'MMM d')}`
        : `Week ${n} • ${format(rangeStart, 'MMM d')} – ${format(rangeEnd, 'd')}`;
    buckets.push({
      key: start,
      label,
      start,
      end,
      items: weekItems,
      isThisWeek: toDateKey(weekStart) === todayStart && isSameMonth(weekStart, monthStart),
    });
  }
  return buckets;
}

function weekSummary(items: Agenda[]): { done: number; total: number; events: number; tasks: number } {
  let events = 0;
  let tasks = 0;
  let done = 0;
  for (const a of items) {
    if (a.occurrence.status === 'cancelled') continue;
    const completed = agendaAppearsCompleted(a) || a.occurrence.status === 'completed';
    if (a.task.kind === 'event') events += 1;
    else tasks += 1;
    if (completed) done += 1;
  }
  return { done, total: events + tasks, events, tasks };
}

/**
 * Month tab listing (monthview.jpeg): collapsible week sections with Events/Tasks,
 * This Week badge, and progress pills. Event/task taps reuse DayAgendaSections behavior.
 */
export function MonthWeekSections({
  month,
  today,
  items,
  testID = 'month-weeks',
}: {
  month: DateKey;
  today: DateKey;
  items: Agenda[];
  testID?: string;
}) {
  const p = useTheme();
  const weeks = useMemo(() => monthWeeks(month, today, items), [month, today, items]);
  const defaultOpen = weeks.find((w) => w.isThisWeek)?.key ?? weeks[0]?.key ?? null;
  const [openKey, setOpenKey] = useState<string | null>(defaultOpen);

  return (
    <View style={{ gap: spacing.sm }} testID={testID}>
      {weeks.map((w) => {
        const open = openKey === w.key;
        const summary = weekSummary(w.items);
        return (
          <View
            key={w.key}
            testID={`${testID}-${w.key}`}
            style={[styles.card, { backgroundColor: p.surface, borderColor: p.border }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: open }}
              accessibilityLabel={w.label}
              testID={`${testID}-${w.key}-toggle`}
              onPress={() => setOpenKey((cur) => (cur === w.key ? null : w.key))}
              style={styles.header}>
              <AppText variant="heading" style={{ flex: 1 }} numberOfLines={2}>
                {w.label}
              </AppText>
              {w.isThisWeek ? (
                <Badge label="This Week" color={p.primary} background={p.primarySoft} />
              ) : summary.total > 0 && summary.done === summary.total ? (
                <Badge label={`${summary.done}/${summary.total} done`} color={p.textSecondary} background={p.surfaceVariant} icon="checkmark" />
              ) : (
                <AppText variant="caption" muted numberOfLines={2} style={{ maxWidth: 120, textAlign: 'right' }}>
                  {[summary.tasks ? `${summary.tasks} task${summary.tasks === 1 ? '' : 's'}` : null, summary.events ? `${summary.events} event${summary.events === 1 ? '' : 's'}` : null]
                    .filter(Boolean)
                    .join(' • ') || 'Empty'}
                </AppText>
              )}
              <Icon name={open ? 'chevron-up' : 'chevron-down'} color={p.textSecondary} />
            </Pressable>
            {open ? (
              w.items.length ? (
                <View style={{ paddingHorizontal: spacing.sm, paddingBottom: spacing.sm }}>
                  <DayAgendaSections items={w.items} layout="list" showDate={() => true} testID={`${testID}-${w.key}-sections`} />
                </View>
              ) : (
                <AppText muted style={{ paddingHorizontal: spacing.md, paddingBottom: spacing.md }}>
                  Nothing in this week.
                </AppText>
              )
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    gap: spacing.sm,
    paddingTop: spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    minHeight: 44,
  },
});
