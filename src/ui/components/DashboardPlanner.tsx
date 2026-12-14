import { addDays, addMonths, endOfWeek, format, startOfWeek } from 'date-fns';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { addDaysKey, formatDateKey, fromDateKey, toDateKey } from '@/domain/dates';
import type { Agenda, DateKey } from '@/domain/models';
import { isSameMonth } from '@/domain/monthTable';
import { agendaPriority, filterAgendaItems, type ListFilter } from '@/domain/services/agendaService';
import { AgendaFilterBar, useAgendaFilterState } from '@/ui/components/AgendaFilterBar';
import { WeekDayStrip } from '@/ui/components/DateStrip';
import { DatePickerModal } from '@/ui/components/Pickers';
import { MonthWeekSections } from '@/ui/components/MonthWeekSections';
import { AgendaRow } from '@/ui/components/AgendaRow';
import { EventDayCard } from '@/ui/components/EventDayCard';
import { useWeekFilterState, WeekFilterBar } from '@/ui/components/WeekFilterBar';
import { type ListLayout } from '@/ui/components/ViewLayoutToggle';
import { AppText, Button, ErrorState, LoadingState } from '@/ui/components/primitives';
import { agendaAppearsCompleted } from '@/domain/services/subtaskService';
import { useFolderGridColumns } from '@/ui/hooks/useFolderGridColumns';
import { FOLDER_GRID_GUTTER } from '@/ui/layout/folderGrid';
import { useQuery, useTheme } from '@/ui/hooks';
import { useServices } from '@/state/appStore';
import { radius, spacing } from '@/ui/theme';

/** Notion weekly planner: Monday–Sunday. */
export const DASHBOARD_WEEK_STARTS_ON = 1 as const;

/** Civil-date week start for `day` (0 = Sunday, 1 = Monday). */
export function weekStartKey(day: DateKey, weekStartsOn: 0 | 1 = DASHBOARD_WEEK_STARTS_ON): DateKey {
  return toDateKey(startOfWeek(fromDateKey(day), { weekStartsOn }));
}

export function mondayWeekRange(anchor: DateKey): [DateKey, DateKey] {
  const start = weekStartKey(anchor, DASHBOARD_WEEK_STARTS_ON);
  return [start, toDateKey(endOfWeek(fromDateKey(anchor), { weekStartsOn: DASHBOARD_WEEK_STARTS_ON }))];
}

/** Week tab (weekview.jpeg): Sunday–Saturday. */
export function sundayWeekRange(anchor: DateKey): [DateKey, DateKey] {
  const start = weekStartKey(anchor, 0);
  return [start, addDaysKey(start, 6)];
}

function weekHeading(start: DateKey, end: DateKey): string {
  return `${formatDateKey(start, 'MMM d')} – ${formatDateKey(end, 'MMM d')}, ${end.slice(0, 4)}`;
}

function weekDayLabel(day: DateKey, today: DateKey): string {
  const line = day === today ? `Today • ${formatDateKey(day, 'EEE, MMM d')}` : `${formatDateKey(day, 'EEE')} • ${formatDateKey(day, 'MMM d')}`;
  return line.toUpperCase();
}

/** Current-week anchor for first mount / switching into Week (before user prev/next). */
export function currentWeekAnchor(today: DateKey, weekStartsOn: 0 | 1 = DASHBOARD_WEEK_STARTS_ON): DateKey {
  return weekStartKey(today, weekStartsOn);
}

export function shiftWeekAnchor(anchor: DateKey, dir: 1 | -1): DateKey {
  return toDateKey(addDays(fromDateKey(anchor), 7 * dir));
}

export function shiftMonthAnchor(anchor: DateKey, dir: 1 | -1): DateKey {
  return toDateKey(addMonths(fromDateKey(anchor), dir));
}

function applyPlannerFilter(items: Agenda[], filter: ListFilter, today: DateKey, now: Date): Agenda[] {
  return filterAgendaItems(items, filter, today, now);
}

export function DashboardWeekView({
  anchor,
  today,
  onShiftWeek,
  onJumpThisWeek,
}: {
  anchor: DateKey;
  today: DateKey;
  onShiftWeek: (dir: 1 | -1) => void;
  onJumpThisWeek: () => void;
}) {
  const p = useTheme();
  const services = useServices();
  const [layout, setLayout] = useState<ListLayout>('list');
  const [picked, setPicked] = useState<DateKey | null>(null);
  const { onGridLayout, gridAllowed, showGrid, windowWidth } = useFolderGridColumns(layout);
  const listingLayout: ListLayout = showGrid ? 'grid' : 'list';
  const [start, end] = sundayWeekRange(anchor);
  const thisWeekStart = weekStartKey(today, 0);
  const items = useQuery((s) => s.agenda.range(start, end), [start, end]);
  const overdue = useQuery((s) => s.agenda.pendingOverdueBeforeToday(), []);
  const filterCtl = useWeekFilterState({ status: 'all' });
  const now = services.clock.now();
  const overdueRaw = overdue.data ?? [];
  const filtered = items.data ? applyPlannerFilter(items.data, filterCtl.filter, today, now) : [];
  const overdueFiltered = applyPlannerFilter(overdueRaw, filterCtl.filter, today, now);
  const days = Array.from({ length: 7 }, (_, i) => addDaysKey(start, i));
  const earlier = overdueFiltered.filter((a) => a.occurrence.date < start);
  const listedIds = new Set(filtered.map((a) => a.occurrence.id));
  const weekSlice = [...filtered, ...earlier.filter((a) => !listedIds.has(a.occurrence.id))];
  const title = weekHeading(start, end);
  const selected = picked && picked >= start && picked <= end ? picked : today >= start && today <= end ? today : start;
  const markers: Partial<Record<DateKey, string[]>> = {};
  for (const a of weekSlice) {
    if (a.occurrence.date < start || a.occurrence.date > end) continue;
    const color = a.task.kind === 'event' ? (a.category?.color ?? p.primary) : p.priority[agendaPriority(a)];
    const list = markers[a.occurrence.date] ?? [];
    if (!list.includes(color) && list.length < 3) list.push(color);
    markers[a.occurrence.date] = list;
  }
  const weekListed = weekSlice.length > 0;
  const weekQuery = filterCtl.state.text.trim().length > 0;
  const weekFiltered = filterCtl.filtersDirty;

  return (
    <View style={{ gap: spacing.sm }} testID="dashboard-week">
      <View
        key={windowWidth}
        collapsable={false}
        pointerEvents="none"
        onLayout={onGridLayout}
        style={{ height: 0, marginHorizontal: -FOLDER_GRID_GUTTER, overflow: 'hidden' }}
      />
      <WeekFilterBar
        testID="dash-week-filter"
        state={filterCtl.state}
        onText={filterCtl.setText}
        onStatus={filterCtl.setStatus}
        onPriority={filterCtl.setPriority}
        onCategoryId={filterCtl.setCategoryId}
        onFolder={filterCtl.setFolder}
        searchCount={filterCtl.state.text.trim() && items.data ? weekSlice.length : undefined}
        filterResultCount={items.data ? weekSlice.length : undefined}
        layout={gridAllowed ? layout : undefined}
        onLayoutChange={gridAllowed ? setLayout : undefined}
        leading={
          <View style={styles.weekHeading} testID="dash-week-title-row">
            <AppText variant="title" style={{ flexShrink: 1 }} numberOfLines={1} testID="dash-week-title">
              {title}
            </AppText>
            {start === thisWeekStart ? (
              <View style={[styles.thisWeek, { backgroundColor: `${p.primary}18` }]} testID="dash-week-this-badge">
                <AppText variant="caption" color={p.primary} style={{ fontWeight: '700' }}>
                  This Week
                </AppText>
              </View>
            ) : (
              <Button label="This Week" compact tone="ghost" onPress={onJumpThisWeek} testID="dash-week-this" />
            )}
          </View>
        }
      />
      <WeekDayStrip
        days={days}
        selected={selected}
        today={today}
        appearance="plain"
        markerColors={markers}
        onSelect={setPicked}
        onPrev={() => onShiftWeek(-1)}
        onNext={() => onShiftWeek(1)}
        prevLabel="Previous week"
        nextLabel="Next week"
        testID="dash-week-days"
        prevTestID="dash-week-prev"
        nextTestID="dash-week-next"
        dayTestID={(d) => `dash-week-${d}`}
        dotTestID={(d) => `dash-week-dot-${d}`}
      />
      {items.error ? <ErrorState message={items.error} onRetry={items.reload} /> : null}
      {!items.data && !items.error ? <LoadingState /> : null}
      {items.data && weekListed ? (
        <WeekDayList items={weekSlice} start={start} today={today} layout={listingLayout} />
      ) : null}
      {items.data && !weekListed && !weekQuery && !weekFiltered ? (
        <View style={{ minHeight: 280, alignItems: 'center', justifyContent: 'center', paddingTop: 36 }}>
          <AppText muted testID="week-empty-copy" style={{ textAlign: 'center' }}>
            Nothing is currently listed here.
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

export function DashboardMonthView({
  anchor,
  today,
  onSelectDay,
  onShiftMonth: _onShiftMonth,
  onJumpThisMonth,
}: {
  anchor: DateKey;
  today: DateKey;
  onSelectDay: (d: DateKey) => void;
  /** Kept for parent API; month title opens Go To Date instead of chevron nav. */
  onShiftMonth: (dir: 1 | -1) => void;
  onJumpThisMonth: () => void;
}) {
  const p = useTheme();
  const services = useServices();
  const [goToOpen, setGoToOpen] = useState(false);
  const [layout, setLayout] = useState<ListLayout>('list');
  const { onGridLayout, gridAllowed, windowWidth } = useFolderGridColumns(layout);
  const monthStart = `${anchor.slice(0, 7)}-01` as DateKey;
  const monthEnd = toDateKey(addDays(addMonths(fromDateKey(monthStart), 1), -1));
  const range = useQuery((s) => s.agenda.range(monthStart, monthEnd), [monthStart, monthEnd]);
  const filterCtl = useAgendaFilterState({ sort: 'date', status: 'all' });
  const now = services.clock.now();
  const monthItems = range.data ? applyPlannerFilter(range.data, filterCtl.filter, today, now) : [];
  const progressTotal = monthItems.filter((a) => a.task.kind === 'task' && a.occurrence.status !== 'cancelled').length;
  const progressDone = monthItems.filter(
    (a) => a.task.kind === 'task' && a.occurrence.status !== 'cancelled' && (agendaAppearsCompleted(a) || a.occurrence.status === 'completed'),
  ).length;

  return (
    <View style={{ gap: spacing.md }} testID="dashboard-month">
      <View
        key={windowWidth}
        collapsable={false}
        pointerEvents="none"
        onLayout={onGridLayout}
        style={{ height: 0, marginHorizontal: -FOLDER_GRID_GUTTER, overflow: 'hidden' }}
      />
      {/* Month tab = week accordion only (monthview.jpeg). Full-month grid lives on Calendar tab. */}
      <AgendaFilterBar
        testID="dash-month-filter"
        state={filterCtl.state}
        onText={filterCtl.setText}
        onStatus={filterCtl.setStatus}
        onPriority={filterCtl.setPriority}
        onCategoryId={filterCtl.setCategoryId}
        onSort={filterCtl.setSort}
        searchCount={filterCtl.state.text.trim() && range.data ? monthItems.length : undefined}
        filterResultCount={range.data ? monthItems.length : undefined}
        layout={gridAllowed ? layout : undefined}
        onLayoutChange={gridAllowed ? setLayout : undefined}
        leading={
          <View style={styles.monthTitleRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Go to date"
              onPress={() => setGoToOpen(true)}
              testID="dash-month-title"
              style={({ pressed }) => [{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4, opacity: pressed ? 0.75 : 1 }]}>
              <AppText variant="title" numberOfLines={1} style={{ flexShrink: 1 }}>
                {format(fromDateKey(anchor), 'MMMM yyyy')}
              </AppText>
              <AppText color={p.textSecondary}>▾</AppText>
            </Pressable>
            {!isSameMonth(anchor, today) ? (
              <Button label="This month" compact tone="ghost" icon="today-outline" onPress={onJumpThisMonth} testID="dash-month-this" />
            ) : null}
          </View>
        }
      />
      {range.error ? <ErrorState message={range.error} onRetry={range.reload} /> : null}
      {!range.data && !range.error ? <LoadingState /> : null}
      {range.data ? (
        <>
          <View style={{ gap: spacing.xs }} testID="dash-month-progress">
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <AppText variant="label">Monthly Progress</AppText>
              <AppText variant="caption" muted testID="dash-month-progress-count">
                {progressDone} / {progressTotal} tasks
              </AppText>
            </View>
            <View style={[styles.progressTrack, { backgroundColor: p.surfaceVariant }]}>
              <View
                style={{
                  width: `${progressTotal ? Math.round((progressDone / progressTotal) * 100) : 0}%`,
                  height: '100%',
                  backgroundColor: p.primary,
                  borderRadius: radius.pill,
                }}
              />
            </View>
          </View>
          <MonthWeekSections month={anchor} today={today} items={monthItems} testID="dash-month-weeks" />
        </>
      ) : null}
      <DatePickerModal
        visible={goToOpen}
        value={anchor}
        today={today}
        title="Go to date"
        onChange={onSelectDay}
        onClose={() => setGoToOpen(false)}
      />
    </View>
  );
}

function weekRowRank(a: Agenda): number {
  const done = a.occurrence.status === 'completed' || agendaAppearsCompleted(a);
  if (a.task.kind === 'event' && !done) return 0;
  if (!done) return 1;
  return 2;
}

/** One block per day (weekview.jpeg): events, then open tasks, then completed. */
function WeekDayList({
  items,
  start,
  today,
  layout,
}: {
  items: Agenda[];
  start: DateKey;
  today: DateKey;
  layout: ListLayout;
}) {
  const p = useTheme();
  const earlier = items.filter((a) => a.occurrence.date < start);
  const dates = [...new Set(items.filter((a) => a.occurrence.date >= start).map((a) => a.occurrence.date))].sort();
  const groups: { key: string; label: string; rows: Agenda[] }[] = [];
  if (earlier.length) {
    groups.push({
      key: 'earlier',
      label: 'EARLIER',
      rows: [...earlier].sort((a, b) => weekRowRank(a) - weekRowRank(b) || a.occurrence.date.localeCompare(b.occurrence.date)),
    });
  }
  for (const day of dates) {
    groups.push({
      key: day,
      label: weekDayLabel(day, today),
      rows: items.filter((a) => a.occurrence.date === day).sort((a, b) => weekRowRank(a) - weekRowRank(b)),
    });
  }
  return (
    <View style={{ gap: spacing.md }} testID="dash-week-sections">
      {groups.map((g) => (
        <View key={g.key} style={{ gap: spacing.sm }} testID={`dash-week-day-${g.key}`}>
          <AppText variant="caption" color={p.textSecondary} style={{ fontWeight: '700', letterSpacing: 0.6 }}>
            {g.label}
          </AppText>
          {g.rows.map((a, i) =>
            a.task.kind === 'event' ? (
              <EventDayCard key={a.occurrence.id} a={a} testID={`dash-week-sections-event-${g.key}-${i}`} />
            ) : (
              <AgendaRow
                key={a.occurrence.id}
                a={a}
                lineMeta
                showDate={false}
                compact={layout === 'grid'}
                completedTone={a.occurrence.status === 'completed' || agendaAppearsCompleted(a)}
                testID={`dash-week-sections-task-${g.key}-${i}`}
              />
            ),
          )}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  nav: { flexDirection: 'row', alignItems: 'center' },
  monthTitleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minWidth: 0, flex: 1 },
  weekHeading: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minWidth: 0, flexWrap: 'wrap' },
  thisWeek: { borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3 },
  progressTrack: { height: 8, borderRadius: radius.pill, overflow: 'hidden' },
  weekStrip: { flexDirection: 'row', gap: spacing.xs },
  weekDayChip: {
    flex: 1,
    minWidth: 0,
    borderRadius: radius.md,
    paddingVertical: spacing.xs,
    paddingHorizontal: 2,
    alignItems: 'center',
    gap: 2,
  },
  thisWeekBtn: { alignSelf: 'center' },
  dotSlot: { height: 6, justifyContent: 'center', alignItems: 'center' },
  dot: { width: 5, height: 5, borderRadius: 2.5 },
});
