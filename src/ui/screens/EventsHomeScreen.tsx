import { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { formatDateKey, formatTime, todayKey } from '@/domain/dates';
import {
  activeSeries,
  applyCategoryScope,
  applyEventFilter,
  attendeeCount,
  categoryMonthCounts,
  daySectionLabel,
  DEFAULT_EVENT_FILTER,
  eventFilterActive,
  eventHasEnded,
  eventStats,
  eventTimeRange,
  eventWindow,
  groupByDay,
  groupByWeek,
  matchEventText,
  monthBounds,
  recurrenceBadge,
  recurrenceWord,
  rollingWeekRange,
  splitEarlierUpcoming,
  startsInLabel,
  type CategoryScope,
  type EventListFilter,
} from '@/domain/eventsHub';
import type { Agenda, Category } from '@/domain/models';
import { CATEGORY_PALETTE } from '@/domain/services/categoryService';
import { displayTitle } from '@/domain/services/agendaService';
import { useAppStore, type EventsDetailChrome } from '@/state/appStore';
import { QuickAddButton } from '@/ui/components/QuickAddButton';
import { Sheet } from '@/ui/components/Pickers';
import { AppText, Button, ErrorState, Field, Icon, IconButton, Input, LoadingState } from '@/ui/components/primitives';
import { errorMessage, useQuery, useTheme } from '@/ui/hooks';
import { radius, spacing } from '@/ui/theme';

type EventsView =
  | { name: 'hub' }
  | { name: 'today' }
  | { name: 'week' }
  | { name: 'month' }
  | { name: 'recurring' }
  | { name: 'category'; categoryId: string };

const MEET = /https?:|meet\.google|zoom\.us|teams\.microsoft/i;

function isMeet(place: string | null): boolean {
  return !!place && MEET.test(place);
}

/** Events tab: hub plus Today, This Week, This Month, Recurring, and category drill-downs. */
export function EventsHomeScreen() {
  const p = useTheme();
  const services = useAppStore((s) => s.services);
  const setEventsDetail = useAppStore((s) => s.setEventsDetail);
  const backToken = useAppStore((s) => s.eventsBackToken);
  const searchToken = useAppStore((s) => s.eventsSearchToken);
  const invalidate = useAppStore((s) => s.invalidate);
  const today = services ? todayKey(services.clock) : '';
  const now = services ? services.clock.now() : new Date();
  const [view, setView] = useState<EventsView>({ name: 'hub' });
  const [text, setText] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [chip, setChip] = useState('all');
  const [scope, setScope] = useState<CategoryScope>('all');
  const [filter, setFilter] = useState<EventListFilter>(DEFAULT_EVENT_FILTER);
  const [filterOpen, setFilterOpen] = useState(false);
  const [draft, setDraft] = useState<EventListFilter>(DEFAULT_EVENT_FILTER);
  const [creating, setCreating] = useState(false);
  const [todayOpen, setTodayOpen] = useState(true);
  const viewKey = view.name === 'category' ? view.categoryId : view.name;

  const rangeQ = useQuery(async (s) => {
    const day = todayKey(s.clock);
    const window = eventWindow(day);
    const rows = await s.agenda.range(window.from, window.to);
    return rows.filter((a) => a.task.kind === 'event' && a.occurrence.status !== 'cancelled');
  }, [today]);
  const listQ = useQuery(async (s) => {
    const rows = await s.agenda.list({ kinds: ['event'], status: 'all', sort: 'date' });
    return rows.filter((a) => a.occurrence.status !== 'cancelled');
  }, [today]);
  const categoriesQ = useQuery((s) => s.categories.list(), []);

  const events = useMemo(() => {
    const map = new Map<string, Agenda>();
    for (const a of [...(rangeQ.data ?? []), ...(listQ.data ?? [])]) {
      if (a.task.kind !== 'event' || a.occurrence.status === 'cancelled') continue;
      map.set(a.occurrence.id, a);
    }
    return [...map.values()];
  }, [rangeQ.data, listQ.data]);

  const categories = categoriesQ.data ?? [];
  const stats = useMemo(() => (today ? eventStats(events, today, now) : null), [events, today, now]);
  const monthCounts = useMemo(() => (today ? categoryMonthCounts(events, today) : new Map<string, number>()), [events, today]);

  useEffect(() => {
    setChip('all');
    setScope('all');
    setText('');
    setSearchOpen(false);
  }, [viewKey]);

  const seenBack = useRef(backToken);
  const seenSearch = useRef(searchToken);
  useEffect(() => {
    if (seenBack.current === backToken) return;
    seenBack.current = backToken;
    setView({ name: 'hub' });
  }, [backToken]);
  useEffect(() => {
    if (seenSearch.current === searchToken) return;
    seenSearch.current = searchToken;
    setSearchOpen(true);
  }, [searchToken]);

  const week = today ? rollingWeekRange(today) : null;
  const month = today ? monthBounds(today) : null;
  const base = useMemo(() => {
    if (!today || !week || !month) return [] as Agenda[];
    if (view.name === 'today' || view.name === 'hub') return events.filter((a) => a.occurrence.date === today);
    if (view.name === 'week') return events.filter((a) => a.occurrence.date >= week.start && a.occurrence.date <= week.end);
    if (view.name === 'month') return events.filter((a) => a.occurrence.date >= month.start && a.occurrence.date <= month.end);
    if (view.name === 'category') return events.filter((a) => a.category?.id === view.categoryId);
    return events;
  }, [events, today, view, week, month]);

  const sheetOn = view.name === 'hub' || view.name === 'category';
  const afterSheet = sheetOn && today ? applyEventFilter(base, filter, today, now) : base;
  const scopeCounts = useMemo(() => {
    if (!today) return { all: 0, upcoming: 0, recurring: 0, past: 0 };
    return {
      all: afterSheet.length,
      upcoming: applyCategoryScope(afterSheet, 'upcoming', today, now).length,
      recurring: applyCategoryScope(afterSheet, 'recurring', today, now).length,
      past: applyCategoryScope(afterSheet, 'past', today, now).length,
    };
  }, [afterSheet, today, now]);
  const scoped = view.name === 'category' && today ? applyCategoryScope(afterSheet, scope, today, now) : afterSheet;
  const chipped = view.name === 'category' || chip === 'all' ? scoped : scoped.filter((a) => a.category?.id === chip);
  const visible = text.trim() ? chipped.filter((a) => matchEventText(a, text)) : chipped;
  const series = useMemo(() => (today ? activeSeries(view.name === 'recurring' ? events : [], today) : []), [events, today, view.name]);
  const seriesChipped = chip === 'all' ? series : series.filter((a) => a.category?.id === chip);
  const seriesVisible = text.trim() ? seriesChipped.filter((a) => matchEventText(a, text)) : seriesChipped;

  const headerCount = view.name === 'recurring' ? seriesVisible.length : visible.length;
  const category = view.name === 'category' ? categories.find((c) => c.id === view.categoryId) ?? null : null;

  useEffect(() => {
    if (view.name === 'hub') {
      setEventsDetail(null);
      return;
    }
    setEventsDetail(chromeFor(view, headerCount, category, p.primarySoft, p.primary, p.infoSoft, p.info, p.successSoft, p.success, p.warningSoft, p.warning));
  }, [view, headerCount, category, p.primary, p.primarySoft, p.info, p.infoSoft, p.success, p.successSoft, p.warning, p.warningSoft, setEventsDetail]);

  useEffect(() => {
    return () => setEventsDetail(null);
  }, [setEventsDetail]);

  function openFilter() {
    setDraft(filter);
    setFilterOpen(true);
  }

  const loading = (!rangeQ.data && !rangeQ.error) || (!listQ.data && !listQ.error);
  const error = rangeQ.error || listQ.error;
  const chipSource = view.name === 'category' ? afterSheet : base;

  return (
    <View style={{ flex: 1, backgroundColor: p.background }} testID="events-home">
      <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: 180, gap: spacing.md }} keyboardShouldPersistTaps="handled">
        {error ? <ErrorState message={error} onRetry={() => { rangeQ.reload(); listQ.reload(); }} /> : null}
        {loading && !error ? <LoadingState /> : null}
        {!loading && !error && view.name === 'hub' && stats ? (
          <Hub
            text={text}
            onText={setText}
            filterActive={eventFilterActive(filter)}
            onFilter={openFilter}
            categories={categories}
            chip={chip}
            onChip={setChip}
            stats={stats}
            counts={monthCounts}
            todayItems={visible}
            todayOpen={todayOpen}
            onToggleToday={() => setTodayOpen((v) => !v)}
            onOpen={(name) => {
              if (name === 'week') setView({ name: 'week' });
              else if (name === 'month') setView({ name: 'month' });
              else if (name === 'recurring') setView({ name: 'recurring' });
              else setView({ name: 'today' });
            }}
            onCategory={(id) => setView({ name: 'category', categoryId: id })}
            onCreate={() => setCreating(true)}
          />
        ) : null}
        {!loading && !error && view.name !== 'hub' && view.name !== 'recurring' && today ? (
          <DetailList
            view={view}
            today={today}
            now={now}
            text={text}
            onText={setText}
            searchOpen={searchOpen}
            categories={categories}
            chip={chip}
            onChip={setChip}
            chipSource={chipSource}
            scope={scope}
            onScope={setScope}
            scopeCounts={scopeCounts}
            items={visible}
            categoryName={category?.name ?? 'Category'}
            filterActive={eventFilterActive(filter)}
            onFilter={openFilter}
          />
        ) : null}
        {!loading && !error && view.name === 'recurring' && today ? (
          <RecurringList
            today={today}
            text={text}
            onText={setText}
            searchOpen={searchOpen}
            categories={categories}
            chip={chip}
            onChip={setChip}
            series={series}
            items={seriesVisible}
          />
        ) : null}
      </ScrollView>
      <QuickAddButton kind="event" />
      <EventFilterSheet
        visible={filterOpen}
        draft={draft}
        onChange={setDraft}
        onClose={() => setFilterOpen(false)}
        onReset={() => setDraft(DEFAULT_EVENT_FILTER)}
        onApply={() => {
          setFilter(draft);
          setFilterOpen(false);
        }}
      />
      <NewCategorySheet
        visible={creating}
        onClose={() => setCreating(false)}
        onCreate={async (name, color) => {
          if (!services) return;
          await services.categories.create(name, color);
          invalidate();
        }}
      />
    </View>
  );
}

function chromeFor(
  view: EventsView,
  count: number,
  category: Category | null,
  primarySoft: string,
  primary: string,
  infoSoft: string,
  info: string,
  successSoft: string,
  success: string,
  warningSoft: string,
  warning: string,
): EventsDetailChrome {
  if (view.name === 'category') {
    return {
      title: category?.name ?? 'Category',
      count,
      icon: 'calendar-outline',
      bubble: primarySoft,
      iconColor: primary,
      dot: category?.color ?? primary,
      showSearch: false,
    };
  }
  if (view.name === 'week') {
    return { title: 'This Week', count, icon: 'calendar-outline', bubble: infoSoft, iconColor: info, dot: null, showSearch: true };
  }
  if (view.name === 'month') {
    return { title: 'This Month', count, icon: 'calendar-outline', bubble: successSoft, iconColor: success, dot: null, showSearch: true };
  }
  if (view.name === 'recurring') {
    return { title: 'Recurring', count, icon: 'repeat-outline', bubble: warningSoft, iconColor: warning, dot: null, showSearch: true };
  }
  return { title: 'Today', count, icon: 'calendar-outline', bubble: primarySoft, iconColor: primary, dot: null, showSearch: true };
}

function SearchRow({
  value,
  onChange,
  placeholder,
  onFilter,
  filterActive,
  testID,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  onFilter?: () => void;
  filterActive?: boolean;
  testID: string;
}) {
  const p = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
      <View style={[styles.search, { backgroundColor: p.surfaceVariant }]}>
        <Icon name="search" size={18} color={p.textSecondary} />
        <TextInput
          testID={testID}
          value={value}
          onChangeText={onChange}
          placeholder={placeholder}
          placeholderTextColor={p.textSecondary}
          style={{ flex: 1, color: p.text, fontSize: 15, paddingVertical: 8 }}
        />
      </View>
      {onFilter ? (
        <IconButton testID="events-filter" icon="options-outline" label="Filters" color={filterActive ? p.primary : p.text} onPress={onFilter} />
      ) : null}
    </View>
  );
}

function ChoiceChips({
  categories,
  items,
  chip,
  onChip,
  testPrefix,
  withCounts = true,
}: {
  categories: Category[];
  items: Agenda[];
  chip: string;
  onChip: (id: string) => void;
  testPrefix: string;
  withCounts?: boolean;
}) {
  const all = items.length;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm, paddingRight: spacing.md }}>
      <FilterChip testID={`${testPrefix}-all`} label={withCounts ? `All (${all})` : 'All'} selected={chip === 'all'} onPress={() => onChip('all')} />
      {categories.map((c) => {
        const n = items.filter((a) => a.category?.id === c.id).length;
        return (
          <FilterChip
            key={c.id}
            testID={`${testPrefix}-${c.id}`}
            label={withCounts ? `${c.name} (${n})` : c.name}
            dot={c.color}
            selected={chip === c.id}
            onPress={() => onChip(c.id)}
          />
        );
      })}
    </ScrollView>
  );
}

function FilterChip({
  label,
  selected,
  onPress,
  dot,
  testID,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  dot?: string;
  testID?: string;
}) {
  const p = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 14,
        minHeight: 36,
        borderRadius: radius.pill,
        backgroundColor: selected ? p.primary : p.surface,
        borderWidth: 1,
        borderColor: selected ? p.primary : p.border,
      }}>
      {!selected && dot ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dot }} /> : null}
      <AppText variant="label" color={selected ? p.onPrimary : p.text} numberOfLines={1}>
        {label}
      </AppText>
    </Pressable>
  );
}

function Hub({
  text,
  onText,
  filterActive,
  onFilter,
  categories,
  chip,
  onChip,
  stats,
  counts,
  todayItems,
  todayOpen,
  onToggleToday,
  onOpen,
  onCategory,
  onCreate,
}: {
  text: string;
  onText: (v: string) => void;
  filterActive: boolean;
  onFilter: () => void;
  categories: Category[];
  chip: string;
  onChip: (id: string) => void;
  stats: { today: number; todayUpcoming: number; week: number; month: number; recurring: number };
  counts: Map<string, number>;
  todayItems: Agenda[];
  todayOpen: boolean;
  onToggleToday: () => void;
  onOpen: (name: 'today' | 'week' | 'month' | 'recurring') => void;
  onCategory: (id: string) => void;
  onCreate: () => void;
}) {
  const p = useTheme();
  return (
    <View style={{ gap: spacing.md }} testID="events-hub">
      <SearchRow value={text} onChange={onText} placeholder="Search events..." onFilter={onFilter} filterActive={filterActive} testID="events-search" />
      <ChoiceChips categories={categories} items={[]} chip={chip} onChip={onChip} testPrefix="events-hub-chip" withCounts={false} />
      <View style={{ flexDirection: 'row', gap: spacing.xs }}>
        <StatCard testID="events-stat-today" label="Today" value={stats.today} hint={`${stats.todayUpcoming} upcoming`} background={p.primarySoft} onPress={() => onOpen('today')} />
        <StatCard testID="events-stat-week" label="This Week" value={stats.week} hint="Next 7 days" background={p.infoSoft} onPress={() => onOpen('week')} />
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.xs }}>
        <StatCard testID="events-stat-recurring" label="Recurring" value={stats.recurring} hint="Active series" background={p.warningSoft} onPress={() => onOpen('recurring')} />
        <StatCard testID="events-stat-month" label="This Month" value={stats.month} hint="Scheduled" background={p.successSoft} onPress={() => onOpen('month')} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <AppText variant="heading" style={{ flex: 1 }}>
          Categories
        </AppText>
        <Pressable testID="events-new-category" accessibilityRole="button" onPress={onCreate} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Icon name="add" size={16} color={p.primary} />
          <AppText color={p.primary} style={{ fontWeight: '700' }}>
            New Category
          </AppText>
        </Pressable>
      </View>
      <View>
        {categories.map((c, i) => (
          <View key={c.id}>
            {i > 0 ? <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: p.border }} /> : null}
            <Pressable
              testID={`events-category-${c.id}`}
              accessibilityRole="button"
              accessibilityLabel={c.name}
              onPress={() => onCategory(c.id)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 14 }}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.color }} />
              <AppText style={{ flex: 1, fontWeight: '600' }}>{c.name}</AppText>
              <AppText muted>{`(${counts.get(c.id) ?? 0})`}</AppText>
              <Icon name="chevron-forward" size={18} color={p.textSecondary} />
            </Pressable>
          </View>
        ))}
      </View>
      <Pressable
        testID="events-today-toggle"
        accessibilityRole="button"
        accessibilityState={{ expanded: todayOpen }}
        onPress={onToggleToday}
        style={{ flexDirection: 'row', alignItems: 'center' }}>
        <AppText variant="heading" style={{ flex: 1 }} testID="events-today-title">
          {`Today's Events (${todayItems.length})`}
        </AppText>
        <Icon name={todayOpen ? 'chevron-up' : 'chevron-down'} color={p.textSecondary} />
      </Pressable>
      {todayOpen
        ? todayItems.map((a) => <EventLine key={a.occurrence.id} a={a} testID={`events-row-${a.occurrence.id}`} />)
        : null}
    </View>
  );
}

function StatCard({
  label,
  value,
  hint,
  background,
  onPress,
  testID,
}: {
  label: string;
  value: number;
  hint: string;
  background: string;
  onPress: () => void;
  testID: string;
}) {
  const p = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${value}`}
      onPress={onPress}
      style={{
        flex: 1,
        backgroundColor: background,
        borderRadius: radius.lg,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: p.border,
        paddingHorizontal: spacing.sm,
        paddingVertical: spacing.xs,
        gap: 0,
        minHeight: 72,
      }}>
      <AppText variant="label" muted>
        {label}
      </AppText>
      <AppText style={{ fontSize: 22, lineHeight: 26, fontWeight: '700' }}>{value}</AppText>
      <AppText variant="caption" muted>
        {hint}
      </AppText>
    </Pressable>
  );
}

function DetailList({
  view,
  today,
  now,
  text,
  onText,
  searchOpen,
  categories,
  chip,
  onChip,
  chipSource,
  scope,
  onScope,
  scopeCounts,
  items,
  categoryName,
  filterActive,
  onFilter,
}: {
  view: EventsView;
  today: string;
  now: Date;
  text: string;
  onText: (v: string) => void;
  searchOpen: boolean;
  categories: Category[];
  chip: string;
  onChip: (id: string) => void;
  chipSource: Agenda[];
  scope: CategoryScope;
  onScope: (s: CategoryScope) => void;
  scopeCounts: { all: number; upcoming: number; recurring: number; past: number };
  items: Agenda[];
  categoryName: string;
  filterActive: boolean;
  onFilter: () => void;
}) {
  const p = useTheme();
  const week = rollingWeekRange(today);
  const split = view.name === 'today' ? splitEarlierUpcoming(items, now) : null;
  const ended = split?.earlier.length ?? 0;
  const upcoming = split?.upcoming.length ?? 0;
  return (
    <View style={{ gap: spacing.md }} testID={`events-view-${view.name}`}>
      {view.name === 'today' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <AppText variant="title" style={{ flex: 1, fontWeight: '700' }} numberOfLines={1}>
            {formatDateKey(today, 'EEEE, MMM d, yyyy')}
          </AppText>
          <View style={{ backgroundColor: p.primarySoft, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 }}>
            <AppText variant="caption" color={p.primary} testID="events-today-summary">
              {`${ended} completed • ${upcoming} upcoming`}
            </AppText>
          </View>
        </View>
      ) : null}
      {view.name === 'week' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <AppText variant="title" style={{ flex: 1, fontWeight: '700' }} numberOfLines={1} testID="events-week-range">
            {`${formatDateKey(week.start, 'MMM d')} – ${formatDateKey(week.end, 'MMM d, yyyy')}`}
          </AppText>
          <View style={{ backgroundColor: p.infoSoft, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 }}>
            <AppText variant="caption" color={p.info}>
              Next 7 days
            </AppText>
          </View>
        </View>
      ) : null}
      {view.name === 'category' ? (
        <SearchRow
          value={text}
          onChange={onText}
          placeholder={`Search in ${categoryName}...`}
          onFilter={onFilter}
          filterActive={filterActive}
          testID="events-category-search"
        />
      ) : null}
      {searchOpen && view.name !== 'category' ? (
        <SearchRow value={text} onChange={onText} placeholder="Search events..." testID="events-detail-search" />
      ) : null}
      {view.name === 'category' ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
          <FilterChip testID="events-scope-all" label={`All (${scopeCounts.all})`} selected={scope === 'all'} onPress={() => onScope('all')} />
          <FilterChip testID="events-scope-upcoming" label={`Upcoming (${scopeCounts.upcoming})`} selected={scope === 'upcoming'} onPress={() => onScope('upcoming')} />
          <FilterChip testID="events-scope-recurring" label={`Recurring (${scopeCounts.recurring})`} selected={scope === 'recurring'} onPress={() => onScope('recurring')} />
          <FilterChip testID="events-scope-past" label={`Past (${scopeCounts.past})`} selected={scope === 'past'} onPress={() => onScope('past')} />
        </ScrollView>
      ) : (
        <ChoiceChips categories={categories} items={chipSource} chip={chip} onChip={onChip} testPrefix="events-chip" />
      )}
      {view.name === 'today' && split && items.length > 0 ? (
        <View style={{ gap: spacing.md }}>
          <SectionLabel icon="time-outline" label={`EARLIER TODAY (${split.earlier.length})`} />
          {split.earlier.map((a) => (
            <EventLine key={a.occurrence.id} a={a} boxed range now={now} testID={`events-row-${a.occurrence.id}`} />
          ))}
          <SectionLabel label={`UPCOMING (${split.upcoming.length})`} />
          {split.upcoming.map((a) => (
            <EventLine key={a.occurrence.id} a={a} boxed range now={now} testID={`events-row-${a.occurrence.id}`} />
          ))}
        </View>
      ) : null}
      {view.name === 'month' && items.length > 0 ? <WeekBlocks items={items} today={today} /> : null}
      {(view.name === 'week' || view.name === 'category') && items.length > 0 ? <DayBlocks items={items} today={today} /> : null}
      {items.length === 0 ? (
        <AppText muted testID="events-empty">
          Nothing is currently listed here.
        </AppText>
      ) : null}
    </View>
  );
}

function SectionLabel({ label, icon }: { label: string; icon?: 'time-outline' }) {
  const p = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
      {icon ? <Icon name={icon} size={14} color={p.textSecondary} /> : null}
      <AppText variant="caption" color={p.textSecondary} style={{ fontWeight: '700', letterSpacing: 0.6 }}>
        {label}
      </AppText>
      <View style={{ flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: p.border }} />
    </View>
  );
}

function DayBlocks({ items, today }: { items: Agenda[]; today: string }) {
  const p = useTheme();
  const groups = groupByDay(items, today);
  if (!groups.length) return null;
  return (
    <View style={{ gap: spacing.md }}>
      {groups.map((g) => (
        <View key={g.date} style={{ gap: spacing.sm }} testID={`events-day-${g.date}`}>
          <AppText variant="caption" color={p.textSecondary} style={{ fontWeight: '700', letterSpacing: 0.6 }}>
            {g.label}
          </AppText>
          {g.items.map((a) => (
            <EventLine key={a.occurrence.id} a={a} boxed testID={`events-row-${a.occurrence.id}`} />
          ))}
        </View>
      ))}
    </View>
  );
}

function WeekBlocks({ items, today }: { items: Agenda[]; today: string }) {
  const p = useTheme();
  const weeks = groupByWeek(items, today);
  if (!weeks.length) return null;
  return (
    <View style={{ gap: spacing.md }}>
      {weeks.map((week) => (
        <View key={week.start} style={{ gap: spacing.sm }} testID={`events-weekblock-${week.start}`}>
          <View style={{ backgroundColor: p.surfaceVariant, marginHorizontal: -spacing.lg, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm }}>
            <AppText variant="caption" color={p.textSecondary} style={{ fontWeight: '700', letterSpacing: 0.6 }}>
              {week.label}
            </AppText>
          </View>
          {week.days.map((g) => (
            <View key={g.date} style={{ gap: spacing.sm }}>
              <AppText variant="caption" color={p.textSecondary} style={{ fontWeight: '700', letterSpacing: 0.6 }}>
                {g.label || daySectionLabel(g.date, today)}
              </AppText>
              {g.items.map((a) => (
                <EventLine key={a.occurrence.id} a={a} boxed testID={`events-row-${a.occurrence.id}`} />
              ))}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

function RecurringList({
  today,
  text,
  onText,
  searchOpen,
  categories,
  chip,
  onChip,
  series,
  items,
}: {
  today: string;
  text: string;
  onText: (v: string) => void;
  searchOpen: boolean;
  categories: Category[];
  chip: string;
  onChip: (id: string) => void;
  series: Agenda[];
  items: Agenda[];
}) {
  return (
    <View style={{ gap: spacing.md }} testID="events-view-recurring">
      {searchOpen ? <SearchRow value={text} onChange={onText} placeholder="Search events..." testID="events-detail-search" /> : null}
      <ChoiceChips categories={categories} items={series} chip={chip} onChip={onChip} testPrefix="events-chip" />
      {items.map((a) => (
        <SeriesCard key={a.task.id} a={a} today={today} testID={`events-series-${a.task.id}`} />
      ))}
      {items.length === 0 ? (
        <AppText muted testID="events-empty">
          Nothing is currently listed here.
        </AppText>
      ) : null}
    </View>
  );
}

function TimeStack({ label, color }: { label: string; color: string }) {
  const [clock, suffix] = label.split(' ');
  if (!suffix) {
    return (
      <AppText variant="caption" color={color} style={{ fontWeight: '700', textAlign: 'center' }}>
        {label}
      </AppText>
    );
  }
  return (
    <View style={{ alignItems: 'center', width: 52 }}>
      <AppText color={color} style={{ fontWeight: '700', fontSize: 16, lineHeight: 20 }}>
        {clock}
      </AppText>
      <AppText color={color} style={{ fontWeight: '700', fontSize: 11, lineHeight: 14 }}>
        {suffix}
      </AppText>
    </View>
  );
}

function EventMeta({ a }: { a: Agenda }) {
  const p = useTheme();
  const place = a.task.location?.trim() || null;
  const people = attendeeCount(a.task.attendees);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
      {a.category ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: `${a.category.color}22`, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 }}>
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: a.category.color }} />
          <AppText variant="caption" color={a.category.color}>
            {a.category.name}
          </AppText>
        </View>
      ) : null}
      {place ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: 160 }}>
          <Icon name={isMeet(place) ? 'videocam-outline' : 'location-outline'} size={14} color={p.textSecondary} />
          <AppText variant="caption" muted numberOfLines={1}>
            {place}
          </AppText>
        </View>
      ) : null}
      {a.rule ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Icon name="repeat" size={14} color={p.textSecondary} />
          <AppText variant="caption" muted>
            {recurrenceWord(a.rule)}
          </AppText>
        </View>
      ) : null}
      {people > 0 ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
          <Icon name="people-outline" size={14} color={p.textSecondary} />
          <AppText variant="caption" muted>
            {people}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

function EventLine({
  a,
  boxed = false,
  range = false,
  now,
  testID,
}: {
  a: Agenda;
  boxed?: boolean;
  range?: boolean;
  now?: Date;
  testID: string;
}) {
  const p = useTheme();
  const title = displayTitle(a);
  const time = a.task.allDay ? 'All day' : a.occurrence.startTime ? formatTime(a.occurrence.startTime) : '—';
  const upcomingLabel = now ? startsInLabel(a, now) : null;
  const showEnded = !!now && eventHasEnded(a, now);
  const badge = showEnded ? 'Ended' : upcomingLabel;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={() => useAppStore.getState().openEventSheet(a.occurrence.id)}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        borderWidth: boxed ? 1 : 0,
        borderColor: p.border,
        borderRadius: boxed ? radius.lg : 0,
        backgroundColor: boxed ? p.surface : 'transparent',
        paddingVertical: spacing.sm,
        paddingHorizontal: boxed ? spacing.md : 0,
      }}>
      {range ? (
        <View style={{ flex: 1, gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <AppText variant="caption" muted style={{ flex: 1 }}>
              {eventTimeRange(a)}
            </AppText>
            {badge ? <StatusPill label={badge} ended={showEnded} /> : null}
          </View>
          <AppText style={{ fontWeight: '700' }} numberOfLines={2}>
            {title}
          </AppText>
          <EventMeta a={a} />
        </View>
      ) : (
        <>
          <TimeStack label={time} color={p.primary} />
          {boxed ? <View style={{ width: StyleSheet.hairlineWidth, alignSelf: 'stretch', backgroundColor: p.border }} /> : null}
          <View style={{ flex: 1, gap: 4, minWidth: 0 }}>
            <AppText style={{ fontWeight: '700' }} numberOfLines={2}>
              {title}
            </AppText>
            <EventMeta a={a} />
          </View>
        </>
      )}
    </Pressable>
  );
}

function StatusPill({ label, ended }: { label: string; ended: boolean }) {
  const p = useTheme();
  const color = ended ? p.success : p.primary;
  const bg = ended ? p.successSoft : p.primarySoft;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: bg, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3 }}>
      {ended ? <Icon name="checkmark-circle" size={12} color={color} /> : null}
      <AppText variant="caption" color={color} style={{ fontWeight: '700' }}>
        {label}
      </AppText>
    </View>
  );
}

function SeriesCard({ a, today, testID }: { a: Agenda; today: string; testID: string }) {
  const p = useTheme();
  const title = displayTitle(a);
  const place = a.task.location?.trim() || null;
  const people = attendeeCount(a.task.attendees);
  const next = a.occurrence.date >= today ? a.occurrence.date : null;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={() => useAppStore.getState().openEventSheet(a.occurrence.id)}
      style={{ borderWidth: 1, borderColor: p.border, borderRadius: radius.lg, backgroundColor: p.surface, padding: spacing.md, gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: a.category?.color ?? p.textSecondary }} />
        <AppText style={{ flex: 1, fontWeight: '700' }} numberOfLines={2}>
          {title}
        </AppText>
        {a.rule ? (
          <View style={{ backgroundColor: p.warningSoft, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3 }}>
            <AppText variant="caption" color={p.warning} style={{ fontWeight: '700' }}>
              {recurrenceBadge(a.rule)}
            </AppText>
          </View>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm }}>
        <Icon name="time-outline" size={14} color={p.textSecondary} />
        <AppText variant="caption" muted>
          {eventTimeRange(a)}
        </AppText>
        {place ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Icon name={isMeet(place) ? 'videocam-outline' : 'location-outline'} size={14} color={p.textSecondary} />
            <AppText variant="caption" muted numberOfLines={1}>
              {place}
            </AppText>
          </View>
        ) : null}
        {people > 0 ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
            <Icon name="people-outline" size={14} color={p.textSecondary} />
            <AppText variant="caption" muted>
              {people}
            </AppText>
          </View>
        ) : null}
      </View>
      <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: p.border }} />
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <AppText variant="caption" muted style={{ flex: 1 }}>
          {next ? `Next: ${formatDateKey(next, 'EEE, MMM d')}` : 'No upcoming date'}
        </AppText>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: p.success }} />
          <AppText variant="caption" color={p.success} style={{ fontWeight: '700' }}>
            Active
          </AppText>
        </View>
      </View>
    </Pressable>
  );
}

function EventFilterSheet({
  visible,
  draft,
  onChange,
  onClose,
  onReset,
  onApply,
}: {
  visible: boolean;
  draft: EventListFilter;
  onChange: (next: EventListFilter) => void;
  onClose: () => void;
  onReset: () => void;
  onApply: () => void;
}) {
  const p = useTheme();
  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: p.overlay }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Dismiss" onPress={onClose} style={StyleSheet.absoluteFill} />
        <View testID="events-filter-sheet" style={{ backgroundColor: p.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: spacing.lg, gap: spacing.md }}>
          <View style={{ alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: p.border }} />
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <AppText variant="title" style={{ flex: 1, fontWeight: '700' }}>
              Filter & Sort
            </AppText>
            <Pressable testID="events-filter-reset" accessibilityRole="button" onPress={onReset}>
              <AppText color={p.primary} style={{ fontWeight: '700' }}>
                Reset
              </AppText>
            </Pressable>
          </View>
          <ChipGroup label="SORT BY" value={draft.sort} onChange={(sort) => onChange({ ...draft, sort })} options={[{ id: 'earliest', label: 'Earliest First' }, { id: 'latest', label: 'Latest First' }]} />
          <ChipGroup
            label="DATE RANGE"
            value={draft.range}
            onChange={(range) => onChange({ ...draft, range })}
            options={[
              { id: 'all', label: 'All Dates' },
              { id: 'today', label: 'Today' },
              { id: 'week', label: 'This Week' },
              { id: 'month', label: 'This Month' },
            ]}
          />
          <ChipGroup
            label="EVENT TYPE"
            value={draft.type}
            onChange={(type) => onChange({ ...draft, type })}
            options={[
              { id: 'all', label: 'All Types' },
              { id: 'once', label: 'One-Time' },
              { id: 'recurring', label: 'Recurring' },
            ]}
          />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            <FilterChip testID="events-filter-location" label="With Location" selected={draft.withLocation} onPress={() => onChange({ ...draft, withLocation: !draft.withLocation })} />
            <FilterChip testID="events-filter-ended" label="Event Ended" selected={draft.ended} onPress={() => onChange({ ...draft, ended: !draft.ended })} />
          </View>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <View style={{ flex: 1 }}>
              <Button label="Cancel" tone="secondary" onPress={onClose} testID="events-filter-cancel" style={{ width: '100%' }} />
            </View>
            <View style={{ flex: 1 }}>
              <Button label="Apply Filters" onPress={onApply} testID="events-filter-apply" style={{ width: '100%' }} />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function ChipGroup<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: { id: T; label: string }[];
}) {
  const p = useTheme();
  return (
    <View style={{ gap: spacing.sm }}>
      <AppText variant="caption" color={p.textSecondary} style={{ fontWeight: '700', letterSpacing: 0.6 }}>
        {label}
      </AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {options.map((o) => (
          <FilterChip key={o.id} testID={`events-filter-${o.id}`} label={o.label} selected={value === o.id} onPress={() => onChange(o.id)} />
        ))}
      </View>
    </View>
  );
}

function NewCategorySheet({
  visible,
  onClose,
  onCreate,
}: {
  visible: boolean;
  onClose: () => void;
  onCreate: (name: string, color: string) => Promise<void>;
}) {
  const p = useTheme();
  const [name, setName] = useState('');
  const [color, setColor] = useState<string>(CATEGORY_PALETTE[0] ?? '#3B82F6');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!visible) return;
    setName('');
    setColor(CATEGORY_PALETTE[0] ?? '#3B82F6');
    setError(null);
  }, [visible]);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await onCreate(name, color);
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet visible={visible} title="New category" onClose={onClose}>
      <Field label="Name" error={error}>
        <Input testID="events-category-name" value={name} onChangeText={setName} placeholder="e.g. Work" maxLength={40} autoFocus />
      </Field>
      <Field label="Color">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {CATEGORY_PALETTE.map((c) => (
            <Pressable
              key={c}
              testID={`events-category-color-${c}`}
              accessibilityRole="radio"
              accessibilityState={{ checked: c === color }}
              onPress={() => setColor(c)}
              style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: c, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: c === color ? p.text : 'transparent' }}>
              {c === color ? <Icon name="checkmark" size={16} color="#fff" /> : null}
            </Pressable>
          ))}
        </View>
      </Field>
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm }}>
        <Button label="Cancel" tone="ghost" compact onPress={onClose} />
        <Button label="Save" compact loading={busy} onPress={() => void save()} testID="events-category-save" />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  search: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    minHeight: 44,
  },
});
