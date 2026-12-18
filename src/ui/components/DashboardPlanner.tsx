import { addDays, addMonths, endOfWeek, format, startOfWeek } from 'date-fns';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { addDaysKey, deadlineHasClockTime, formatDateKey, formatTime, fromDateKey, toDateKey } from '@/domain/dates';
import type { Agenda, DateKey } from '@/domain/models';
import { isSameMonth } from '@/domain/monthTable';
import { agendaPriority, displayTitle, filterAgendaItems, type ListFilter } from '@/domain/services/agendaService';
import { AgendaFilterBar, useAgendaFilterState } from '@/ui/components/AgendaFilterBar';
import { DatePickerModal } from '@/ui/components/Pickers';
import { MonthWeekSections } from '@/ui/components/MonthWeekSections';
import { useWeekFilterState, WeekFilterBar } from '@/ui/components/WeekFilterBar';
import { type ListLayout } from '@/ui/components/ViewLayoutToggle';
import { AppText, Button, ErrorState, Icon, IconButton, LoadingState } from '@/ui/components/primitives';
import { agendaAppearsCompleted, countSubtasks } from '@/domain/services/subtaskService';
import { useFolderGridColumns } from '@/ui/hooks/useFolderGridColumns';
import { FOLDER_GRID_GUTTER } from '@/ui/layout/folderGrid';
import { useAction, useQuery, useTheme } from '@/ui/hooks';
import { useAppStore, useServices } from '@/state/appStore';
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
}: {
  anchor: DateKey;
  today: DateKey;
  onShiftWeek: (dir: 1 | -1) => void;
}) {
  const services = useServices();
  const [start, end] = mondayWeekRange(anchor);
  const items = useQuery((s) => s.agenda.range(start, end), [start, end]);
  const overdue = useQuery((s) => s.agenda.pendingOverdueBeforeToday(), []);
  const filterCtl = useWeekFilterState({ status: 'all' });
  const now = services.clock.now();
  const overdueRaw = overdue.data ?? [];
  const filtered = items.data ? applyPlannerFilter(items.data, filterCtl.filter, today, now) : [];
  const overdueFiltered = applyPlannerFilter(overdueRaw, filterCtl.filter, today, now);
  const earlier = overdueFiltered.filter((a) => a.occurrence.date < start);
  const listedIds = new Set(filtered.map((a) => a.occurrence.id));
  const weekSlice = [...filtered, ...earlier.filter((a) => !listedIds.has(a.occurrence.id))];
  const title = weekHeading(start, end);
  const weekListed = weekSlice.length > 0;
  const weekQuery = filterCtl.state.text.trim().length > 0;
  const weekFiltered = filterCtl.filtersDirty;

  return (
    <View style={{ gap: spacing.sm }} testID="dashboard-week">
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
        leading={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 0, minWidth: 0 }}>
            <IconButton testID="dash-week-prev" icon="chevron-back" label="Previous week" onPress={() => onShiftWeek(-1)} />
            <AppText variant="title" style={{ flexShrink: 1, fontSize: 16, lineHeight: 22 }} numberOfLines={2} testID="dash-week-title">
              {title}
            </AppText>
            <IconButton testID="dash-week-next" icon="chevron-forward" label="Next week" onPress={() => onShiftWeek(1)} />
          </View>
        }
      />
      {items.error ? <ErrorState message={items.error} onRetry={items.reload} /> : null}
      {!items.data && !items.error ? <LoadingState /> : null}
      {items.data && weekListed ? (
        <WeekDayList items={weekSlice} start={start} today={today} />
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

function eventEndKey(a: Agenda): DateKey {
  return a.occurrence.endDate ?? a.occurrence.date;
}

function spanLabel(start: DateKey, end: DateKey, day: DateKey): string | null {
  if (end <= start) return null;
  let count = 1;
  let cursor = start;
  while (cursor < end && count < 40) {
    cursor = addDaysKey(cursor, 1);
    count += 1;
  }
  let index = 1;
  cursor = start;
  while (cursor < day && index < 40) {
    cursor = addDaysKey(cursor, 1);
    index += 1;
  }
  return `Day ${index} of ${count}`;
}

function rowDone(a: Agenda): boolean {
  return a.occurrence.status === 'completed' || agendaAppearsCompleted(a);
}

/** Monday–Sunday list. Each day is a stacked label beside lavender event cards and task rows. */
function WeekDayList({
  items,
  start,
  today,
}: {
  items: Agenda[];
  start: DateKey;
  today: DateKey;
}) {
  const days = Array.from({ length: 7 }, (_, i) => addDaysKey(start, i));
  const earlier = items.filter((a) => a.occurrence.date < start && a.task.kind !== 'event');
  return (
    <View style={{ gap: 16 }} testID="dash-week-sections">
      {earlier.length ? (
        <View testID="dash-week-day-earlier" style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
          <WeekDayMark label="EAR" num="" today={false} />
          <View style={{ flex: 1, minWidth: 0 }}>
            {earlier.map((a, i) => (
              <WeekTaskLine key={a.occurrence.id} a={a} testID={`dash-week-sections-task-earlier-${i}`} />
            ))}
          </View>
        </View>
      ) : null}
      {days.map((day) => {
        const events = items.filter((a) => a.task.kind === 'event' && a.occurrence.date <= day && eventEndKey(a) >= day);
        const tasks = items.filter((a) => a.task.kind === 'task' && a.occurrence.date === day);
        return (
          <View key={day} testID={`dash-week-day-${day}`} style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-start' }}>
            <WeekDayMark day={day} today={day === today} />
            <View style={{ flex: 1, minWidth: 0, gap: 8 }}>
              {events.length + tasks.length === 0 ? (
                <WeekEmpty />
              ) : (
                <>
                  {events.map((a, i) => (
                    <WeekEventLine key={`${a.occurrence.id}-${day}`} a={a} day={day} testID={`dash-week-sections-event-${day}-${i}`} />
                  ))}
                  {tasks.length ? (
                    <View>
                      {tasks.map((a, i) => (
                        <WeekTaskLine key={a.occurrence.id} a={a} testID={`dash-week-sections-task-${day}-${i}`} />
                      ))}
                    </View>
                  ) : null}
                </>
              )}
            </View>
          </View>
        );
      })}
    </View>
  );
}

function WeekDayMark({
  day,
  today,
  label,
  num,
}: {
  day?: DateKey;
  today: boolean;
  label?: string;
  num?: string;
}) {
  const p = useTheme();
  const name = label ?? (day ? formatDateKey(day, 'EEE').slice(0, 3).toUpperCase() : '');
  const figure = num ?? (day ? String(Number(day.slice(8, 10))) : '');
  const ink = p.scheme === 'dark' ? '#A8AEBE' : '#9AA3B5';
  const numInk = p.scheme === 'dark' ? '#E8EAF2' : '#1F2430';
  return (
    <View style={{ width: 32, paddingTop: 2 }} accessibilityLabel={today ? `Today, ${name} ${figure}` : `${name} ${figure}`}>
      <AppText style={{ fontSize: 11, fontWeight: '600', letterSpacing: 0.4, color: ink }}>{name}</AppText>
      <AppText style={{ fontSize: 18, fontWeight: '700', lineHeight: 22, color: numInk }}>{figure}</AppText>
    </View>
  );
}

function WeekEmpty() {
  const p = useTheme();
  return (
    <AppText style={{ fontSize: 13, paddingTop: 8 }} color={p.scheme === 'dark' ? '#A8AEBE' : '#8B93A7'}>
      No events or tasks scheduled
    </AppText>
  );
}

function WeekEventLine({ a, day, testID }: { a: Agenda; day: DateKey; testID: string }) {
  const p = useTheme();
  const done = rowDone(a);
  const title = displayTitle(a);
  const grey = p.scheme === 'dark' ? '#A8AEBE' : '#8A91A4';
  const meta = p.scheme === 'dark' ? '#6B7288' : '#6E768C';
  const start = a.task.allDay ? 'All day' : a.occurrence.startTime ? formatTime(a.occurrence.startTime) : '—';
  const end = a.occurrence.endTime ? formatTime(a.occurrence.endTime) : null;
  const dayOf = spanLabel(a.occurrence.date, eventEndKey(a), day);
  const card = done ? (p.scheme === 'dark' ? '#2A2E3A' : '#ECEEF3') : p.scheme === 'dark' ? '#2A3148' : '#EEF0FF';
  const edge = done ? (p.scheme === 'dark' ? '#3A4158' : '#E0E3EB') : p.scheme === 'dark' ? '#3A4568' : '#E4E6F5';
  const detail = [a.category?.name, a.task.location].filter(Boolean).join('  •  ');
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={dayOf ? `${title}, ${dayOf}` : title}
      onPress={() => useAppStore.getState().openEventSheet(a.occurrence.id)}
      style={{
        flexDirection: 'row',
        alignItems: 'stretch',
        gap: 8,
        backgroundColor: card,
        borderRadius: 12,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: edge,
        paddingVertical: 10,
        paddingHorizontal: 6,
      }}>
      <View style={{ width: 58, justifyContent: 'center' }}>
        <AppText style={{ fontWeight: '700', fontSize: 12, lineHeight: 16 }} color={done ? grey : p.text}>
          {start}
        </AppText>
        {end ? (
          <AppText style={{ fontWeight: '400', fontSize: 12, lineHeight: 16 }} color={done ? grey : meta}>
            {end}
          </AppText>
        ) : null}
      </View>
      <View style={{ width: StyleSheet.hairlineWidth, backgroundColor: p.scheme === 'dark' ? '#3A4158' : '#D5D8EA' }} />
      <View style={{ flex: 1, minWidth: 0, justifyContent: 'center', gap: 2 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline' }}>
          <AppText
            color={done ? grey : p.text}
            style={{ fontWeight: done ? '400' : '700', fontSize: dayOf ? 12.5 : 15, lineHeight: dayOf ? 16 : 20, textDecorationLine: done ? 'line-through' : 'none' }}>
            {title}
          </AppText>
          {dayOf ? (
            <AppText color={done ? grey : p.text} style={{ fontWeight: '400', fontSize: 12.5, lineHeight: 16 }}>{` • ${dayOf}`}</AppText>
          ) : null}
        </View>
        {detail ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            {a.category ? <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: done ? grey : a.category.color }} /> : null}
            <AppText variant="caption" color={meta} numberOfLines={1} style={{ flex: 1 }}>
              {detail}
            </AppText>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

function weekDueLabel(a: Agenda): string {
  if (a.task.deadlineAt) {
    const at = new Date(a.task.deadlineAt);
    if (deadlineHasClockTime(a.task.deadlineAt)) {
      const clock = formatTime(`${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`);
      return `Due ${clock}`;
    }
    return `Due ${formatDateKey(toDateKey(at), 'MMM d')}`;
  }
  if (a.occurrence.startTime) return `Due ${formatTime(a.occurrence.startTime)}`;
  return `Due ${formatDateKey(a.occurrence.date, 'MMM d')}`;
}

function WeekTaskLine({ a, testID }: { a: Agenda; testID: string }) {
  const p = useTheme();
  const run = useAction();
  const done = rowDone(a);
  const title = displayTitle(a);
  const counts = countSubtasks(a.subtasks);
  const grey = p.scheme === 'dark' ? '#A8AEBE' : '#8A91A4';
  const meta = p.scheme === 'dark' ? '#A8AEBE' : '#8B93A7';
  const radio = done ? (p.scheme === 'dark' ? '#8E95A8' : '#C5CAD6') : p.priority[agendaPriority(a)];
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 4,
        paddingVertical: 8,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: p.border,
      }}>
      <Pressable
        testID={`${testID}-toggle`}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: done }}
        accessibilityLabel={done ? `Mark ${title} not completed` : `Mark ${title} completed`}
        hitSlop={6}
        onPress={() => run((s) => s.tasks.toggleComplete(a.occurrence.id))}
        style={{ width: 26, height: 26, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={done ? 'checkmark-circle' : 'ellipse-outline'} size={20} color={radio} />
      </Pressable>
      <Pressable
        testID={testID}
        onPress={() => useAppStore.getState().openTaskSheet(a.occurrence.id)}
        style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <AppText
          numberOfLines={2}
          color={done ? grey : p.text}
          style={{ fontWeight: done ? '400' : '700', fontSize: 15, lineHeight: 20, textDecorationLine: done ? 'line-through' : 'none' }}>
          {title}
        </AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4 }}>
          {a.folder ? (
            <>
              <Icon name="folder-outline" size={12} color={meta} />
              <AppText variant="caption" color={meta} numberOfLines={1}>
                {a.folder.name}
              </AppText>
              <AppText variant="caption" color={meta}>
                •
              </AppText>
            </>
          ) : null}
          <AppText variant="caption" color={meta}>
            {weekDueLabel(a)}
          </AppText>
          {counts.total > 0 ? (
            <>
              <AppText variant="caption" color={meta}>•</AppText>
              <Icon name="list-outline" size={12} color={meta} />
              <AppText variant="caption" color={meta}>
                {counts.completed}/{counts.total}
              </AppText>
            </>
          ) : null}
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  nav: { flexDirection: 'row', alignItems: 'center' },
  monthTitleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minWidth: 0, flex: 1 },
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
  dotSlot: { height: 6, justifyContent: 'center', alignItems: 'center' },
  dot: { width: 5, height: 5, borderRadius: 2.5 },
});
