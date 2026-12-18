import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { todayKey } from '@/domain/dates';
import { isNamedPriority, PRIORITIES, type Agenda, type Folder, type Priority } from '@/domain/models';
import { agendaPriority } from '@/domain/services/agendaService';
import { agendaAppearsCompleted, countSubtasks } from '@/domain/services/subtaskService';
import { useAppStore, useServices, useSettings } from '@/state/appStore';
import { AgendaRow, PRIORITY_LABEL } from '@/ui/components/AgendaRow';
import { choose, confirm } from '@/ui/components/dialogs';
import { FolderForm } from '@/ui/components/FolderForm';
import { Sheet } from '@/ui/components/Pickers';
import { AppText, Button, EmptyState, ErrorState, Icon, IconButton, Input, LoadingState, type IconName } from '@/ui/components/primitives';
import { useAction, useQuery, useTheme, useToast } from '@/ui/hooks';
import { goBackOrDashboard, useSafeAndroidBack } from '@/ui/navigation';
import { radius, spacing } from '@/ui/theme';

/**
 * Folder detail (day-folder.jpeg): breadcrumb, priority chips,
 * Tasks with priority borders + subtask counts, collapsed grey Completed.
 */
export default function FolderDetailScreen() {
  const { id, focus } = useLocalSearchParams<{ id: string; focus?: string }>();
  const focusId = typeof focus === 'string' ? focus : undefined;
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const p = useTheme();
  const services = useServices();
  const settings = useSettings();
  const invalidate = useAppStore((s) => s.invalidate);
  const toast = useToast((s) => s.show);
  const run = useAction();
  useSafeAndroidBack();
  const today = todayKey(services.clock);
  const [quickEditOpen, setQuickEditOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [priority, setPriority] = useState<Priority | null>(null);
  const [tasksOpen, setTasksOpen] = useState(true);
  const [completedOpen, setCompletedOpen] = useState(false);

  const card = useQuery((s) => s.folders.card(id), [id]);
  const list = useQuery(
    (s) =>
      s.agenda.list({
        folderId: id,
        status: 'all',
        text: search,
        kinds: ['task'],
        sort: 'priority',
      }),
    [id, search],
  );

  const folder = card.data;

  const { pending, completed, counts } = useMemo(() => {
    const items = list.data ?? [];
    const pendingItems: Agenda[] = [];
    const completedItems: Agenda[] = [];
    for (const a of items) {
      if (agendaAppearsCompleted(a) || a.occurrence.status === 'completed') completedItems.push(a);
      else pendingItems.push(a);
    }
    const filterPrio = (rows: Agenda[]) =>
      priority ? rows.filter((a) => agendaPriority(a) === priority) : rows;
    const pendingF = filterPrio(pendingItems);
    const completedF = filterPrio(completedItems);
    const allForCounts = [...pendingItems, ...completedItems];
    const byPrio: Record<Priority, number> = { urgent: 0, high: 0, medium: 0, low: 0 };
    for (const a of pendingItems) byPrio[agendaPriority(a)]++;
    return {
      pending: pendingF,
      completed: completedF,
      counts: {
        all: pendingItems.length,
        ...byPrio,
        completed: completedItems.length,
        total: allForCounts.length,
      },
    };
  }, [list.data, priority]);

  async function quickAdd() {
    const name = title.trim();
    if (!name || !folder) return;
    if (folder.status === 'archived') {
      toast('Restore this folder before adding tasks.', 'error');
      return;
    }
    const ok = await run(
      (s) =>
        s.tasks.create({
          kind: 'task',
          title: name,
          notes: '',
          categoryId: null,
          folderId: folder.id,
          priority: isNamedPriority(folder.priority) ? folder.priority : 'medium',
          priorityExplicit: false,
          date: today,
          allDay: false,
          startTime: null,
          endTime: null,
          deadlineAt: null,
          reminderOffsetMinutes: null,
          deadlineReminderOffsetMinutes: null,
          reminderOffsets: null,
          reminderModes: null,
          location: null,
          attendees: null,
          recurrence: null,
        }),
      'Task added',
    );
    if (ok) {
      setTitle('');
      invalidate();
    }
  }

  async function onDelete(current: Folder) {
    const count = card.data?.taskCount ?? 0;
    if (count === 0) {
      if (!(await confirm('Delete this folder?', `"${current.name}" will be removed. It has no tasks.`, 'Delete', true))) return;
      const ok = await run((s) => s.folders.delete(current.id, { mode: 'unassign' }).then(() => true), 'Folder deleted');
      if (ok) goBackOrDashboard();
      return;
    }
    const mode = await choose<'unassign' | 'move'>(
      'Delete folder?',
      `${count} item${count === 1 ? '' : 's'} will stay on your schedule. What should happen to them?`,
      [
        { label: 'Leave unassigned', value: 'unassign', tone: 'secondary' },
        { label: 'Move to another folder', value: 'move', tone: 'primary' },
      ],
    );
    if (!mode) return;
    if (mode === 'unassign') {
      const ok = await run((s) => s.folders.delete(current.id, { mode: 'unassign' }).then(() => true), 'Folder deleted');
      if (ok) goBackOrDashboard();
      return;
    }
    const others = (await services.folders.list()).filter((f) => f.id !== current.id && f.status !== 'archived');
    if (!others.length) {
      toast('There is no other folder to move tasks into.', 'error');
      return;
    }
    const target = await choose<string>(
      'Move tasks to',
      'Pick an active folder.',
      others.map((f) => ({ label: f.name, value: f.id, tone: 'secondary' as const })),
    );
    if (!target) return;
    const ok = await run((s) => s.folders.delete(current.id, { mode: 'move', folderId: target }).then(() => true), 'Folder deleted');
    if (ok) goBackOrDashboard();
  }

  if (card.error) {
    return (
      <View style={{ flex: 1, backgroundColor: p.background, padding: spacing.lg }}>
        <EmptyState icon="folder-open-outline" title="Not available" message={card.error} action={<Button label="Go back" tone="secondary" onPress={goBackOrDashboard} />} />
      </View>
    );
  }
  if (!folder) return <LoadingState />;

  const chip = (id: Priority | null, label: string, count?: number) => {
    const on = priority === id;
    const color = id ? p.priority[id] : p.primary;
    const soft = id ? `${p.priority[id]}22` : p.primarySoft;
    return (
      <Pressable
        key={label}
        testID={`folder-prio-${id ?? 'all'}`}
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
        onPress={() => setPriority(id)}
        style={[
          styles.chip,
          {
            borderColor: color,
            backgroundColor: on ? color : soft,
          },
        ]}>
        {id ? <Icon name="flag" size={12} color={on ? '#fff' : color} /> : null}
        <AppText variant="caption" color={on ? '#fff' : color} style={{ fontWeight: '600' }}>
          {label}
          {typeof count === 'number' ? ` (${count})` : ''}
        </AppText>
      </Pressable>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: p.background }}>
      <ScrollView ref={scrollRef} contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: 180 }}>
        <View style={styles.breadcrumb}>
          <Pressable
            testID="folder-back-folders"
            accessibilityRole="button"
            onPress={() => router.push('/tasks')}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flex: 1, minWidth: 0 }}>
            <Icon name="chevron-back" size={20} color={p.primary} />
            <AppText color={p.primary} numberOfLines={1} style={{ flexShrink: 0 }}>
              Folders
            </AppText>
            <AppText muted> / </AppText>
            <Icon name={folder.icon as IconName} size={16} color={folder.color} />
            <AppText numberOfLines={1} style={{ flex: 1, fontWeight: '600' }}>
              {folder.name} ({counts.all})
            </AppText>
          </Pressable>
          <IconButton
            testID="folder-search-toggle"
            icon="search"
            label="Search"
            onPress={() => setSearchOpen((v) => !v)}
          />
          <IconButton testID="folder-options" icon="ellipsis-horizontal" label="Folder options" onPress={() => setOptionsOpen(true)} />
        </View>

        {searchOpen ? (
          <Input
            testID="folder-search"
            value={search}
            onChangeText={setSearch}
            placeholder="Search in this folder"
            autoFocus
          />
        ) : null}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
          {chip(null, 'All', counts.all)}
          {PRIORITIES.map((pr) => chip(pr, PRIORITY_LABEL[pr], counts[pr]))}
        </ScrollView>

        {settings.showFolderQuickAdd ? (
          <View style={[styles.quickAdd, { borderColor: p.border, backgroundColor: p.surface }]}>
            <Input testID="folder-quick-title" value={title} onChangeText={setTitle} placeholder="Task title" onSubmitEditing={quickAdd} style={{ flex: 1 }} />
            <Button testID="folder-quick-add" label="Add" icon="add" compact onPress={quickAdd} disabled={!title.trim() || folder.status === 'archived'} />
          </View>
        ) : null}

        {list.error ? <ErrorState message={list.error} onRetry={list.reload} /> : null}
        {!list.data && !list.error ? <LoadingState /> : null}

        <View style={{ gap: spacing.sm }} testID="folder-tasks-section">
          <Pressable
            testID="folder-tasks-toggle"
            accessibilityRole="button"
            accessibilityState={{ expanded: tasksOpen }}
            onPress={() => setTasksOpen((v) => !v)}
            style={styles.sectionHead}>
            <AppText variant="heading">Tasks ({pending.length})</AppText>
            <Icon name={tasksOpen ? 'chevron-up' : 'chevron-down'} color={p.textSecondary} />
          </Pressable>
          {tasksOpen ? (
            pending.length === 0 ? (
              <AppText muted>No tasks in this folder yet.</AppText>
            ) : (
              <View style={{ gap: spacing.sm }}>
                {pending.map((a, i) => {
                  const subs = countSubtasks(a.subtasks);
                  const highlighted = focusId === a.occurrence.id;
                  return (
                    <View
                      key={a.occurrence.id}
                      style={highlighted ? { borderWidth: 2, borderColor: p.primary, borderRadius: radius.md } : undefined}>
                      <AgendaRow a={a} compact hideFolder testID={`folder-task-${i}`} />
                      {subs.total > 0 ? (
                        <AppText variant="caption" muted style={{ marginLeft: spacing.xl, marginTop: -spacing.xs }}>
                          {subs.completed}/{subs.total} subtasks
                        </AppText>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            )
          ) : null}
        </View>

        {counts.completed > 0 ? (
          <View style={{ gap: spacing.sm }} testID="folder-completed-section">
            <Pressable
              testID="folder-completed-toggle"
              accessibilityRole="button"
              accessibilityState={{ expanded: completedOpen }}
              onPress={() => setCompletedOpen((v) => !v)}
              style={styles.sectionHead}>
              <AppText variant="heading" color={p.textSecondary} style={{ fontWeight: '600' }}>
                Completed ({completed.length})
              </AppText>
              <Icon name={completedOpen ? 'chevron-up' : 'chevron-down'} color={p.textSecondary} />
            </Pressable>
            {completedOpen ? (
              <View style={{ gap: spacing.sm }}>
                {completed.map((a, i) => (
                  <AgendaRow key={a.occurrence.id} a={a} compact hideFolder completedTone testID={`folder-done-${i}`} />
                ))}
              </View>
            ) : null}
          </View>
        ) : null}
      </ScrollView>

      <Pressable
        testID="folder-fab"
        accessibilityRole="button"
        accessibilityLabel="Quick add task to this folder"
        onPress={() => router.push({ pathname: '/quick-add', params: { kind: 'task', folderId: folder.id, date: today } })}
        style={({ pressed }) => [
          styles.fab,
          { backgroundColor: p.primary, opacity: pressed ? 0.85 : 1, shadowColor: p.scheme === 'dark' ? '#000000' : p.text },
        ]}>
        <Icon name="add" size={30} color={p.onPrimary} />
      </Pressable>

      <Sheet visible={optionsOpen} title="Options" onClose={() => setOptionsOpen(false)}>
        <View style={{ gap: spacing.sm }}>
          <Button
            testID="folder-quick-edit"
            label="Quick edit"
            icon="create-outline"
            tone="secondary"
            onPress={() => {
              setOptionsOpen(false);
              setQuickEditOpen(true);
            }}
          />
          <Button
            testID="folder-full-edit"
            label="Full edit"
            icon="options-outline"
            tone="secondary"
            onPress={() => {
              setOptionsOpen(false);
              router.push({ pathname: '/item/edit', params: { kind: 'task', date: today, folderId: folder.id } });
            }}
          />
          {folder.status === 'archived' ? (
            <Button
              testID="folder-restore"
              label="Restore"
              icon="arrow-undo-outline"
              tone="secondary"
              onPress={() => {
                setOptionsOpen(false);
                run((s) => s.folders.restore(folder.id), 'Restored');
              }}
            />
          ) : (
            <Button
              testID="folder-archive"
              label="Archive"
              icon="archive-outline"
              tone="secondary"
              onPress={() => {
                setOptionsOpen(false);
                run((s) => s.folders.archive(folder.id), 'Archived');
              }}
            />
          )}
          {folder.status !== 'completed' ? (
            <Button
              testID="folder-mark-completed"
              label="Mark Completed"
              icon="checkmark"
              tone="secondary"
              onPress={() => {
                setOptionsOpen(false);
                run((s) => s.folders.complete(folder.id), 'Completed');
              }}
            />
          ) : (
            <Button
              testID="folder-reopen"
              label="Reopen"
              icon="refresh"
              tone="secondary"
              onPress={() => {
                setOptionsOpen(false);
                run((s) => s.folders.restore(folder.id), 'Reopened');
              }}
            />
          )}
          <Button
            testID="folder-delete"
            label="Delete"
            icon="trash-outline"
            tone="ghost"
            onPress={() => {
              setOptionsOpen(false);
              onDelete(folder);
            }}
          />
        </View>
      </Sheet>

      <FolderForm
        visible={quickEditOpen}
        mode="quick"
        folder={folder}
        onClose={() => setQuickEditOpen(false)}
        onSaved={() => card.reload()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  breadcrumb: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: 44,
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
  quickAdd: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.lg,
    padding: spacing.sm,
  },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs,
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 20,
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
});
