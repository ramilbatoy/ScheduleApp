import { addDays, addMonths, endOfWeek, format, startOfWeek } from 'date-fns';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { fromDateKey, toDateKey, todayKey } from '@/domain/dates';
import type { Agenda, DateKey } from '@/domain/models';
import { groupAgendaByDate, isSameMonth } from '@/domain/monthTable';
import { filterAgendaItems, projectOverdueOntoToday } from '@/domain/services/agendaService';
import { useAppStore, useServices } from '@/state/appStore';
import { AgendaFilterBar, useAgendaFilterState } from '@/ui/components/AgendaFilterBar';
import { DatePickerModal } from '@/ui/components/Pickers';
import { MonthTaskGrid } from '@/ui/components/MonthTaskGrid';
import { QuickAddButton } from '@/ui/components/QuickAddButton';
import { ReadyScreen } from '@/ui/components/ReadyScreen';
import { AppText, Button, Card, ErrorState, LoadingState } from '@/ui/components/primitives';
import { useQuery, useTheme } from '@/ui/hooks';
import { spacing } from '@/ui/theme';

/**
 * Footer Calendar module (calendarpage.jpeg): full-month grid, no All/Work chips,
 * filter icon inline with month title (Go To Date), ≤2 items/cell, double-tap day popup.
 */
export default function CalendarScreen() {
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
  const openDayItems = useAppStore((s) => s.openDayItemsPopup);
  const openEventSheet = useAppStore((s) => s.openEventSheet);
  const today = todayKey(services.clock);
  const [anchor, setAnchor] = useState<DateKey>(today);
  const [goToOpen, setGoToOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const monthStart = `${anchor.slice(0, 7)}-01` as DateKey;
  const monthEnd = toDateKey(addDays(addMonths(fromDateKey(monthStart), 1), -1));
  const gridFirst = toDateKey(startOfWeek(fromDateKey(monthStart), { weekStartsOn: 0 }));
  const gridLast = toDateKey(endOfWeek(fromDateKey(monthEnd), { weekStartsOn: 0 }));
  const range = useQuery((s) => s.agenda.range(gridFirst, gridLast), [gridFirst, gridLast]);
  const overdue = useQuery((s) => s.agenda.pendingOverdueBeforeToday(), []);
  const filterCtl = useAgendaFilterState({ sort: 'date', status: 'all' });
  const now = services.clock.now();
  const filteredRange = range.data ? filterAgendaItems(range.data, filterCtl.filter, today, now) : [];
  const overdueFiltered = filterAgendaItems(overdue.data ?? [], filterCtl.filter, today, now);
  const itemsByDate = projectOverdueOntoToday(groupAgendaByDate(filteredRange), overdueFiltered, today);

  function openAgenda(a: Agenda) {
    if (a.task.kind === 'event') openEventSheet(a.occurrence.id);
    else router.push({ pathname: '/item/[id]', params: { id: a.occurrence.id } });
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

  return (
    <View style={{ flex: 1, backgroundColor: p.background }} testID="calendar-screen">
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: 120, gap: spacing.md }}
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
          searchCount={filterCtl.state.text.trim() && range.data ? filteredRange.length : undefined}
          filterResultCount={range.data ? filteredRange.length : undefined}
          leading={
            <View style={styles.titleRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Go to date"
                onPress={() => setGoToOpen(true)}
                testID="calendar-month-title"
                style={({ pressed }) => [{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4, opacity: pressed ? 0.75 : 1 }]}>
                <AppText variant="title" numberOfLines={1} style={{ flexShrink: 1 }}>
                  {format(fromDateKey(anchor), 'MMMM yyyy')}
                </AppText>
                <AppText color={p.textSecondary}>▾</AppText>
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
              onSelectDay={setAnchor}
              onSelectTask={openAgenda}
              onDoubleSelectDay={(d) => {
                setAnchor(d);
                openDayItems(d);
              }}
            />
          </Card>
        ) : null}
        <DatePickerModal
          visible={goToOpen}
          value={anchor}
          today={today}
          title="Go to date"
          onChange={setAnchor}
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
