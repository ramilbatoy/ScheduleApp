import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { addDaysKey, todayKey } from '@/domain/dates';
import { PRIORITIES, type Priority } from '@/domain/models';
import { agendaPriority } from '@/domain/services/agendaService';
import { useAppStore } from '@/state/appStore';
import { AgendaRow, PRIORITY_LABEL } from '@/ui/components/AgendaRow';
import { FolderForm } from '@/ui/components/FolderForm';
import { QuickAddButton } from '@/ui/components/QuickAddButton';
import { SearchFieldPopup } from '@/ui/components/SearchFieldPopup';
import { AppText, EmptyState, ErrorState, Icon, IconButton, LoadingState } from '@/ui/components/primitives';
import { useQuery, useTheme } from '@/ui/hooks';
import { radius, spacing } from '@/ui/theme';

/**
 * Tasks tab home (task.jpeg): search, priority chips, stats cards,
 * Folders list, General Tasks (unassigned).
 */
export function TasksHomeScreen() {
  const p = useTheme();
  const services = useAppStore((s) => s.services);
  const today = services ? todayKey(services.clock) : '';
  const [text, setText] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [priority, setPriority] = useState<Priority | null>(null);
  const [generalOpen, setGeneralOpen] = useState(true);
  const [newFolder, setNewFolder] = useState(false);

  const folders = useQuery((s) => s.folders.cards(), []);
  const allTasks = useQuery(
    (s) =>
      s.agenda.list({
        text,
        status: 'all',
        kinds: ['task'],
        priorities: priority ? [priority] : undefined,
        sort: 'date',
      }),
    [text, priority],
  );

  const stats = useMemo(() => {
    const items = allTasks.data ?? [];
    const pending = items.filter((a) => a.occurrence.status === 'pending');
    const todayItems = pending.filter((a) => a.occurrence.date === today);
    const weekEnd = today ? addDaysKey(today, 7) : '';
    const upcoming = pending.filter((a) => a.occurrence.date > today && a.occurrence.date <= weekEnd);
    const carried = pending.filter((a) => a.occurrence.isCarriedForward || a.occurrence.date < today);
    const weekStart = today ? addDaysKey(today, -6) : '';
    const completedWeek = items.filter(
      (a) => a.occurrence.status === 'completed' && a.occurrence.date >= weekStart && a.occurrence.date <= today,
    );
    return {
      today: todayItems.length,
      todayPending: todayItems.length,
      upcoming: upcoming.length,
      carried: carried.length,
      completed: completedWeek.length,
    };
  }, [allTasks.data, today]);

  const activeFolders = useMemo(
    () => (folders.data ?? []).filter((f) => f.status === 'active' || f.status === 'completed'),
    [folders.data],
  );

  const general = useMemo(() => {
    const items = (allTasks.data ?? []).filter((a) => !a.task.folderId && a.occurrence.status === 'pending');
    if (!priority) return items;
    return items.filter((a) => agendaPriority(a) === priority);
  }, [allTasks.data, priority]);

  const chip = (id: Priority | null, label: string, color?: string) => {
    const on = priority === id;
    return (
      <Pressable
        key={label}
        testID={`tasks-prio-${id ?? 'all'}`}
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
        onPress={() => setPriority(id)}
        style={[
          styles.chip,
          {
            borderColor: on ? (color ?? p.primary) : color ?? p.border,
            backgroundColor: on ? color ?? p.primary : p.surface,
          },
        ]}>
        {id ? <Icon name="flag" size={12} color={on ? '#fff' : color ?? p.text} /> : null}
        <AppText variant="caption" color={on ? '#fff' : color ?? p.text} style={{ fontWeight: '600' }}>
          {label}
        </AppText>
      </Pressable>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: p.background }}>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, paddingBottom: 180 }}>
        <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
          <Pressable
            testID="tasks-search-open"
            accessibilityRole="button"
            accessibilityLabel="Search tasks"
            onPress={() => setSearchOpen(true)}
            style={[styles.searchBar, { borderColor: p.border, backgroundColor: p.surface, flex: 1 }]}>
            <Icon name="search" size={18} color={p.textSecondary} />
            <AppText muted numberOfLines={1} style={{ flex: 1 }}>
              {text.trim() ? text : 'Search tasks...'}
            </AppText>
            {text.trim() ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Clear search"
                onPress={() => setText('')}
                hitSlop={8}>
                <Icon name="close-circle" size={18} color={p.textSecondary} />
              </Pressable>
            ) : null}
          </Pressable>
          <IconButton testID="tasks-filter" icon="options-outline" label="Filters" onPress={() => setPriority(null)} />
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
          {chip(null, 'All')}
          {PRIORITIES.map((pr) => chip(pr, PRIORITY_LABEL[pr], p.priority[pr]))}
        </ScrollView>

        <View style={styles.statsGrid}>
          <StatCard
            testID="tasks-stat-today"
            title="Today"
            value={stats.today}
            subtitle={`${stats.todayPending} pending`}
            bg={p.primarySoft}
            color={p.primary}
          />
          <StatCard
            testID="tasks-stat-upcoming"
            title="Upcoming"
            value={stats.upcoming}
            subtitle="Next 7 days"
            bg={p.infoSoft}
            color={p.info}
          />
          <StatCard
            testID="tasks-stat-carried"
            title="Carried Over"
            value={stats.carried}
            subtitle="Overdue / carried"
            bg={p.warningSoft}
            color={p.warning}
          />
          <StatCard
            testID="tasks-stat-completed"
            title="Completed"
            value={stats.completed}
            subtitle="This week"
            bg={p.successSoft}
            color={p.success}
          />
        </View>

        <View style={{ gap: spacing.sm }}>
          <View style={styles.sectionHead}>
            <AppText variant="heading">Folders</AppText>
            <Pressable testID="tasks-new-folder" accessibilityRole="button" onPress={() => setNewFolder(true)}>
              <AppText color={p.primary} style={{ fontWeight: '600' }}>
                + New Folder
              </AppText>
            </Pressable>
          </View>
          {folders.error ? <ErrorState message={folders.error} onRetry={folders.reload} /> : null}
          {!folders.data && !folders.error ? <LoadingState /> : null}
          {activeFolders.length === 0 && folders.data ? (
            <AppText muted>No folders yet.</AppText>
          ) : (
            <View style={[styles.folderList, { borderColor: p.border, backgroundColor: p.surface }]}>
              {activeFolders.map((f, i) => (
                <Pressable
                  key={f.id}
                  testID={`tasks-folder-${f.id}`}
                  accessibilityRole="button"
                  onPress={() => router.push({ pathname: '/folder/[id]', params: { id: f.id } })}
                  style={[
                    styles.folderRow,
                    i < activeFolders.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: p.border },
                  ]}>
                  <Icon name={(f.icon as 'folder-outline') || 'folder-outline'} size={20} color={f.color} />
                  <AppText style={{ flex: 1 }} numberOfLines={1}>
                    {f.name}{' '}
                    <AppText muted>({f.taskCount})</AppText>
                  </AppText>
                  <Icon name="chevron-forward" size={18} color={p.textSecondary} />
                </Pressable>
              ))}
            </View>
          )}
        </View>

        <View style={{ gap: spacing.sm }}>
          <Pressable
            testID="tasks-general-toggle"
            accessibilityRole="button"
            accessibilityState={{ expanded: generalOpen }}
            onPress={() => setGeneralOpen((v) => !v)}
            style={styles.sectionHead}>
            <AppText variant="heading">General Tasks ({general.length})</AppText>
            <Icon name={generalOpen ? 'chevron-up' : 'chevron-down'} color={p.textSecondary} />
          </Pressable>
          {allTasks.error ? <ErrorState message={allTasks.error} onRetry={allTasks.reload} /> : null}
          {!allTasks.data && !allTasks.error ? <LoadingState /> : null}
          {generalOpen ? (
            general.length === 0 ? (
              <EmptyState icon="checkbox-outline" title="No general tasks" message="Tasks without a folder show up here." />
            ) : (
              <View style={{ gap: spacing.sm }}>
                {general.map((a, i) => (
                  <AgendaRow key={a.occurrence.id} a={a} showDate testID={`tasks-general-${i}`} />
                ))}
              </View>
            )
          ) : null}
        </View>
      </ScrollView>

      <QuickAddButton kind="task" />
      <SearchFieldPopup
        visible={searchOpen}
        value={text}
        placeholder="Search tasks..."
        onChangeText={setText}
        onClose={() => setSearchOpen(false)}
        testID="tasks-search-popup"
        anchor={null}
      />
      <FolderForm
        visible={newFolder}
        mode="quick"
        onClose={() => setNewFolder(false)}
        onSaved={(folder) => {
          setNewFolder(false);
          folders.reload();
          router.push({ pathname: '/folder/[id]', params: { id: folder.id } });
        }}
      />
    </View>
  );
}

function StatCard({
  title,
  value,
  subtitle,
  bg,
  color,
  testID,
}: {
  title: string;
  value: number;
  subtitle: string;
  bg: string;
  color: string;
  testID: string;
}) {
  return (
    <View testID={testID} style={[styles.statCard, { backgroundColor: bg, borderColor: color }]}>
      <AppText variant="caption" color={color} style={{ fontWeight: '600' }}>
        {title}
      </AppText>
      <AppText variant="title" color={color} style={{ fontSize: 22, lineHeight: 26 }}>
        {value}
      </AppText>
      <AppText variant="caption" muted numberOfLines={1}>
        {subtitle}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 44,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.md,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    minHeight: 36,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  statCard: {
    width: '48%',
    flexGrow: 1,
    minWidth: 140,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    gap: 0,
  },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  folderList: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  folderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 52,
    paddingHorizontal: spacing.md,
  },
});
