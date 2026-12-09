import { useEffect, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { formatDayTitle, todayKey } from '@/domain/dates';
import type { DateKey } from '@/domain/models';
import { filterAgendaItems } from '@/domain/services/agendaService';
import { useAppStore, useServices, type DashMode } from '@/state/appStore';
import { DayAgendaSections } from '@/ui/components/DayAgendaSections';
import { DateStrip, dayProgressFromAgenda, visibleWeekDays } from '@/ui/components/DateStrip';
import {
  DashboardMonthView,
  DashboardWeekView,
  currentWeekAnchor,
  shiftMonthAnchor,
  shiftWeekAnchor,
} from '@/ui/components/DashboardPlanner';
import { ReadyScreen } from '@/ui/components/ReadyScreen';
import { useWeekFilterState, WeekFilterBar } from '@/ui/components/WeekFilterBar';
import { type ListLayout } from '@/ui/components/ViewLayoutToggle';
import { useFolderGridColumns } from '@/ui/hooks/useFolderGridColumns';
import { FOLDER_GRID_GUTTER } from '@/ui/layout/folderGrid';
import { AppText, Card, ErrorState, Icon, IconButton, LoadingState, Segmented } from '@/ui/components/primitives';
import { QuickAddButton } from '@/ui/components/QuickAddButton';
import { useQuery, useTheme } from '@/ui/hooks';
import { radius, spacing } from '@/ui/theme';

const EMPTY_DAY_COPY = 'Nothing is currently listed here.';

function ProgressCard({ completed, total, carried }: { completed: number; total: number; carried: number }) {
  const p = useTheme();
  const [open, setOpen] = useState(false);
  const pct = total ? Math.round((completed / total) * 100) : 0;
  const remaining = Math.max(0, total - completed);
  return (
    <Card testID="progress-card" style={{ gap: spacing.sm }}>
      <Pressable
        testID="progress-toggle"
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${open ? 'Collapse' : 'Expand'} daily progress`}
        onPress={() => setOpen((v) => !v)}
        style={{ gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
          <View style={{ width: 40, height: 40, borderRadius: radius.md, backgroundColor: p.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="sunny-outline" color={p.primary} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="title" numberOfLines={1}>
              Daily progress
            </AppText>
            <AppText variant="caption" muted>
              {completed}/{total} completed · {pct}%
            </AppText>
          </View>
          <AppText variant="title" color={p.primary}>
            {pct}%
          </AppText>
          <Icon name={open ? 'chevron-up' : 'chevron-down'} color={p.textSecondary} />
        </View>
      </Pressable>
      <View style={[styles.track, { backgroundColor: p.surfaceVariant }]} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: pct }}>
        <View style={[styles.fill, { width: `${pct}%`, backgroundColor: p.success }]} />
      </View>
      {open ? (
        <View testID="progress-details" style={{ gap: spacing.xs }}>
          <AppText>
            {completed} of {total} completed
          </AppText>
          <AppText variant="caption" muted>
            {remaining} remaining
          </AppText>
          {carried > 0 ? (
            <AppText variant="caption" color={p.warning}>
              {carried} carried over
            </AppText>
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}

function TodayDashboard({
  selectedDate,
  onSelectDate,
}: {
  selectedDate: DateKey;
  onSelectDate: (d: DateKey) => void;
}) {
  const services = useServices();
  const systemToday = todayKey(services.clock);
  const dayQ = useQuery((s) => s.agenda.day(selectedDate), [selectedDate]);
  const overdueQ = useQuery((s) => s.agenda.pendingOverdueBeforeToday(), []);
  const stripDays = useMemo(() => visibleWeekDays(selectedDate), [selectedDate]);
  const stripStart = stripDays[0]!;
  const stripEnd = stripDays[stripDays.length - 1]!;
  const summariesQ = useQuery((s) => s.agenda.summaries(stripStart, stripEnd), [stripStart, stripEnd]);
  const filterCtl = useWeekFilterState({ status: 'all' });
  const [layout, setLayout] = useState<ListLayout>('grid');
  const { onGridLayout, gridAllowed, showGrid, windowWidth } = useFolderGridColumns(layout);
  const listingLayout: ListLayout = showGrid ? 'grid' : 'list';
  const now = services.clock.now();
  const items = dayQ.data ?? [];
  const filtered = filterAgendaItems(items, filterCtl.filter, systemToday, now);
  const pastOverdueRaw =
    selectedDate === systemToday ? (overdueQ.data ?? []).filter((a) => a.occurrence.date < systemToday) : [];
  const pastOverdue = filterAgendaItems(pastOverdueRaw, filterCtl.filter, systemToday, now);
  /** Dedupe overdue already on the selected day (carry / same occurrence). */
  const listedIds = new Set(filtered.map((a) => a.occurrence.id));
  const daySlice = [...filtered, ...pastOverdue.filter((a) => !listedIds.has(a.occurrence.id))];
  const progress = dayProgressFromAgenda(filtered);
  const hasListed = daySlice.length > 0;

  return (
    <View style={{ gap: spacing.sm }} testID="dashboard-today">
      <View
        key={windowWidth}
        collapsable={false}
        pointerEvents="none"
        onLayout={onGridLayout}
        style={{ height: 0, marginHorizontal: -FOLDER_GRID_GUTTER, overflow: 'hidden' }}
      />
      <DateStrip
        selected={selectedDate}
        today={systemToday}
        summaries={summariesQ.data}
        onSelect={onSelectDate}
        testID="today-date-strip"
      />

      <WeekFilterBar
        testID="today-status-filter"
        state={filterCtl.state}
        onText={filterCtl.setText}
        onStatus={filterCtl.setStatus}
        onPriority={filterCtl.setPriority}
        onCategoryId={filterCtl.setCategoryId}
        onFolder={filterCtl.setFolder}
        layout={gridAllowed ? layout : undefined}
        onLayoutChange={gridAllowed ? setLayout : undefined}
        searchPlaceholder="Search: task, events, or folder"
        searchCount={filterCtl.state.text.trim() && dayQ.data ? daySlice.length : undefined}
        filterResultCount={dayQ.data ? daySlice.length : undefined}
        leading={
          <AppText variant="title" testID="today-heading" numberOfLines={2}>
            {formatDayTitle(selectedDate)}
          </AppText>
        }
        beforeSearch={
          <IconButton testID="today-jump" icon="today-outline" label="Today" onPress={() => onSelectDate(systemToday)} />
        }
      />

      {dayQ.error ? <ErrorState message={dayQ.error} onRetry={dayQ.reload} /> : null}
      {!dayQ.data && !dayQ.error ? <LoadingState /> : null}

      {dayQ.data && !hasListed && !filterCtl.state.text.trim() && !filterCtl.filtersDirty ? (
        <View style={{ minHeight: 280, alignItems: 'center', justifyContent: 'center', paddingTop: 36 }}>
          <AppText muted testID="today-empty-copy" style={{ textAlign: 'center' }}>
            {EMPTY_DAY_COPY}
          </AppText>
        </View>
      ) : null}

      {dayQ.data && hasListed ? (
        <View style={{ gap: spacing.sm }} testID="today-listing">
          <DayAgendaSections
            items={daySlice}
            layout={listingLayout}
            showDate={(a) => a.occurrence.date < systemToday}
            testID="dash-today-sections"
          />
          {progress.total > 0 ? <ProgressCard completed={progress.completed} total={progress.total} carried={progress.carried} /> : null}
        </View>
      ) : null}
    </View>
  );
}

/** Placeholder while AppProvider finishes opening storage (Stack stays mounted). */
export default function TodayScreen() {
  return (
    <ReadyScreen testID="today-boot">
      <TodayScreenReady />
    </ReadyScreen>
  );
}

function TodayScreenReady() {
  const p = useTheme();
  const services = useServices();
  const invalidate = useAppStore((s) => s.invalidate);
  const mode = useAppStore((s) => s.dashMode);
  const setMode = useAppStore((s) => s.setDashMode);
  const dayFocusToken = useAppStore((s) => s.dayFocusToken);
  const today = todayKey(services.clock);
  const [selectedDate, setSelectedDate] = useState<DateKey>(today);
  const [weekAnchor, setWeekAnchor] = useState<DateKey>(() => currentWeekAnchor(today));
  const [weekNavigated, setWeekNavigated] = useState(false);
  const [monthAnchor, setMonthAnchor] = useState<DateKey>(today);
  const [refreshing, setRefreshing] = useState(false);

  // Footer Day tab bumps dayFocusToken → reset the date strip to today (Calendar uses Month and must not).
  useEffect(() => {
    if (dayFocusToken === 0) return;
    setSelectedDate(todayKey(services.clock));
  }, [dayFocusToken, services.clock]);

  // Open Week on the current week unless the user already used prev/next this session.
  useEffect(() => {
    if (mode === 'week' && !weekNavigated) {
      setWeekAnchor(currentWeekAnchor(today));
    }
  }, [mode, today, weekNavigated]);

  async function refresh() {
    setRefreshing(true);
    try {
      await services.runMaintenance();
    } finally {
      invalidate();
      setRefreshing(false);
    }
  }

  const quickAddDate = mode === 'month' ? monthAnchor : mode === 'week' ? weekAnchor : selectedDate;

  return (
    <View style={{ flex: 1, backgroundColor: p.background }}>
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: 120, gap: spacing.sm }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
        nestedScrollEnabled>
        <Segmented<DashMode>
          testID="dashboard-mode"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'today', label: 'Day' },
            { value: 'week', label: 'Week' },
            { value: 'month', label: 'Month' },
          ]}
        />

        {mode === 'today' ? <TodayDashboard selectedDate={selectedDate} onSelectDate={setSelectedDate} /> : null}
        {mode === 'week' ? (
          <DashboardWeekView
            anchor={weekAnchor}
            today={today}
            onShiftWeek={(dir) => {
              setWeekNavigated(true);
              setWeekAnchor((a) => shiftWeekAnchor(a, dir));
            }}
            onJumpThisWeek={() => {
              setWeekNavigated(false);
              setWeekAnchor(currentWeekAnchor(today));
            }}
          />
        ) : null}
        {mode === 'month' ? (
          <DashboardMonthView
            anchor={monthAnchor}
            today={today}
            onSelectDay={setMonthAnchor}
            onShiftMonth={(dir) => setMonthAnchor((a) => shiftMonthAnchor(a, dir))}
            onJumpThisMonth={() => setMonthAnchor(today)}
          />
        ) : null}
      </ScrollView>
      <QuickAddButton date={quickAddDate} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 10, borderRadius: radius.pill, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.pill },
});
