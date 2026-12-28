import { addDays, addMonths, endOfWeek, format, startOfWeek } from 'date-fns';
import { useEffect, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { fromDateKey, toDateKey, todayKey } from '@/domain/dates';
import type { Agenda, DateKey } from '@/domain/models';
import { groupAgendaByDate, isSameMonth } from '@/domain/monthTable';
import { filterAgendaItems, projectOverdueOntoToday } from '@/domain/services/agendaService';
import { useAppStore, useServices } from '@/state/appStore';
import { AgendaFilterBar, useAgendaFilterState } from '@/ui/components/AgendaFilterBar';
import { DayAgendaSections } from '@/ui/components/DayAgendaSections';
import { DatePickerModal } from '@/ui/components/Pickers';
import { MonthTaskGrid } from '@/ui/components/MonthTaskGrid';
import { QuickAddButton } from '@/ui/components/QuickAddButton';
import { ReadyScreen } from '@/ui/components/ReadyScreen';
import { AppText, Button, Card, ErrorState, LoadingState } from '@/ui/components/primitives';
import { useQuery, useTheme } from '@/ui/hooks';
import { spacing } from '@/ui/theme';

/**
 * Footer Calendar (calendarpage.jpeg + Google Calendar style):
 * full-month grid; tap a date scrolls to that day's list below (Day sections + filters).
 * Month title lives upper-right in AppHeader (inline with NeoPlanner).
 */
export default function CalendarScreen() {
  // Set header month label as soon as the route mounts (before ReadyScreen gate).
  const setCalendarMonthLabel = useAppStore((s) => s.setCalendarMonthLabel);
  const services = useAppStore((s) => s.services);
  useEffect(() => {
    const key = services ? todayKey(services.clock) : null;
    if (key) setCalendarMonthLabel(format(fromDateKey(key), 'MMMM yyyy'));
    return () => setCalendarMonthLabel(null);
  }, [services, setCalendarMonthLabel]);

  return (
    <ReadyScreen testID="calendar-boot">
      <CalendarScreenReady />
    </ReadyScreen>
  );
}

function CalendarScreenReady() {
  const p = useTheme();
  const services = useServices();
  const invalidate = useAppStore((s) => s.invalidate);
  const openEventSheet = useAppStore((s) => s.openEventSheet);
  const setCalendarMonthLabel = useAppStore((s) => s.setCalendarMonthLabel);
  const calendarGoToToken = useAppStore((s) => s.calendarGoToToken);
  const today = todayKey(services.clock);
  const [anchor, setAnchor] = useState<DateKey>(today);
  const [goToOpen, setGoToOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  // RN web ScrollView ref typing is awkward; keep a narrow scroll handle.
  const scrollRef = useRef<{ scrollTo: (opts: { y: number; animated?: boolean }) => void } | null>(null);
  const dayListY = useRef(0);

  const monthStart = `${anchor.slice(0, 7)}-01` as DateKey;
  const monthEnd = toDateKey(addDays(addMonths(fromDateKey(monthStart), 1), -1));
  const gridFirst = toDateKey(startOfWeek(fromDateKey(monthStart), { weekStartsOn: 0 }));
  const gridLast = toDateKey(endOfWeek(fromDateKey(monthEnd), { weekStartsOn: 0 }));
  const range = useQuery((s) => s.agenda.range(gridFirst, gridLast), [gridFirst, gridLast]);
  const day = useQuery((s) => s.agenda.day(anchor), [anchor]);
  const overdue = useQuery((s) => s.agenda.pendingOverdueBeforeToday(), []);
  const filterCtl = useAgendaFilterState({ sort: 'date', status: 'all' });
  const now = services.clock.now();
  const filteredRange = range.data ? filterAgendaItems(range.data, filterCtl.filter, today, now) : [];
  const overdueFiltered = filterAgendaItems(overdue.data ?? [], filterCtl.filter, today, now);
  const itemsByDate = projectOverdueOntoToday(groupAgendaByDate(filteredRange), overdueFiltered, today);
  const dayItems = day.data ? filterAgendaItems(day.data, filterCtl.filter, today, now) : [];

  useEffect(() => {
    setCalendarMonthLabel(format(fromDateKey(anchor), 'MMMM yyyy'));
    return () => setCalendarMonthLabel(null);
  }, [anchor, setCalendarMonthLabel]);

  useEffect(() => {
    if (calendarGoToToken > 0) setGoToOpen(true);
  }, [calendarGoToToken]);

  function selectDay(d: DateKey) {
    setAnchor(d);
    requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({ y: Math.max(0, dayListY.current - 12), animated: true });
    });
  }

  function openAgenda(a: Agenda) {
    if (a.task.kind === 'event') openEventSheet(a.occurrence.id);
    else useAppStore.getState().openTaskSheet(a.occurrence.id);
  }

  async function refresh() {
    setRefreshing(true);
    try {
      await services.runMaintenance();
    } finally {
      invalidate();
      setRefreshing(false);
    }
  }

  function onDayListLayout(e: LayoutChangeEvent) {
    dayListY.current = e.nativeEvent.layout.y;
  }

  return (
    <View style={{ flex: 1, backgroundColor: p.background }} testID="calendar-screen">
      <ScrollView
        ref={scrollRef as never}
        contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: 180, gap: spacing.md }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
        nestedScrollEnabled>
        <AgendaFilterBar
          testID="calendar-filter"
          state={filterCtl.state}
          onText={filterCtl.setText}
          onStatus={filterCtl.setStatus}
          onPriority={filterCtl.setPriority}
          onCategoryId={filterCtl.setCategoryId}
          onSort={filterCtl.setSort}
          searchCount={filterCtl.state.text.trim() && day.data ? dayItems.length : undefined}
          filterResultCount={day.data ? dayItems.length : undefined}
          leading={
            <View style={styles.titleRow}>
              <Pressable
                testID="header-calendar-month"
                accessibilityRole="button"
                accessibilityLabel="Go to date"
                onPress={() => setGoToOpen(true)}>
                <AppText variant="title" numberOfLines={1}>
                  {format(fromDateKey(anchor), 'MMMM yyyy')}
                </AppText>
              </Pressable>
              {!isSameMonth(anchor, today) ? (
                <Button label="This month" compact tone="ghost" icon="today-outline" onPress={() => setAnchor(today)} testID="calendar-this-month" />
              ) : null}
            </View>
          }
        />
        {range.error ? <ErrorState message={range.error} onRetry={range.reload} /> : null}
        {!range.data && !range.error ? <LoadingState /> : null}
        {range.data ? (
          <Card style={{ padding: spacing.sm }} testID="calendar-full-grid">
            <MonthTaskGrid
              month={anchor}
              selected={anchor}
              today={today}
              itemsByDate={itemsByDate}
              now={now}
              presentation="tasks"
              onSelectDay={selectDay}
              onSelectTask={openAgenda}
              onDoubleSelectDay={(d) => {
                selectDay(d);
                useAppStore.getState().openDayItemsPopup(d);
              }}
            />
          </Card>
        ) : null}

        <View onLayout={onDayListLayout} style={{ gap: spacing.sm }} testID="calendar-day-panel">
          <AppText variant="title" testID="calendar-day-heading">
            {format(fromDateKey(anchor), 'EEE, MMM d')}
          </AppText>
          {day.error ? <ErrorState message={day.error} onRetry={day.reload} /> : null}
          {!day.data && !day.error ? <LoadingState /> : null}
          {day.data && dayItems.length === 0 ? (
            <AppText muted testID="calendar-day-empty">
              Nothing scheduled this day.
            </AppText>
          ) : null}
          {dayItems.length > 0 ? <DayAgendaSections items={dayItems} layout="list" testID="calendar-day-sections" /> : null}
        </View>

        <DatePickerModal
          visible={goToOpen}
          value={anchor}
          today={today}
          title="Go to date"
          onChange={(d) => {
            selectDay(d);
            setGoToOpen(false);
          }}
          onClose={() => setGoToOpen(false)}
        />
      </ScrollView>
      <QuickAddButton date={anchor} />
    </View>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minWidth: 0, flex: 1 },
});
