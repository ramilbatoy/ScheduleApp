import { useEffect, useState } from 'react';
import { Linking, Modal, Pressable, ScrollView, Share, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSheetMenu } from '@/ui/hooks/useSheetMenu';

import { deadlineHasClockTime, formatAssignedOrDate, formatDateKey, formatTime, toDateKey } from '@/domain/dates';
import { describeRule } from '@/domain/recurrence';
import { displayTitle } from '@/domain/services/agendaService';
import { deadlineReminderOffsets, describeOffsets, startReminderOffsets } from '@/domain/services/reminderService';
import { countSubtasks } from '@/domain/services/subtaskService';
import type { EditScope } from '@/domain/services/taskService';
import { useAppStore } from '@/state/appStore';
import { PRIORITY_LABEL } from '@/ui/components/AgendaRow';
import { choose } from '@/ui/components/dialogs';
import { DeleteConfirmDialog } from '@/ui/components/DeleteConfirmDialog';
import { RecurringDeleteDialog } from '@/ui/components/RecurringDeleteDialog';
import { Sheet } from '@/ui/components/Pickers';
import { AppText, Badge, Icon, IconButton } from '@/ui/components/primitives';
import { AgendaSubtasks } from '@/ui/components/SubtaskList';
import { useAction, useQuery, useTheme } from '@/ui/hooks';
import { radius, spacing } from '@/ui/theme';

/**
 * Task quick view (task-quickview.jpeg / task-3dots.jpeg):
 * close, edit, overflow Mark Complete / Duplicate / Move to Folder / Delete.
 */
export function TaskViewSheet() {
  const p = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const status = useAppStore((s) => s.status);
  const occurrenceId = useAppStore((s) => s.taskSheetOccurrenceId);
  const close = useAppStore((s) => s.closeTaskSheet);
  const openTaskSheet = useAppStore((s) => s.openTaskSheet);
  const run = useAction();
  const { menuOpen, toggleMenu, closeMenu } = useSheetMenu();
  const visible = status === 'ready' && !!occurrenceId;
  useEffect(() => {
    if (!visible && menuOpen) closeMenu();
  }, [visible, menuOpen, closeMenu]);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [folderOpen, setFolderOpen] = useState(false);
  const detail = useQuery((s) => (occurrenceId ? s.tasks.getDetail(occurrenceId) : Promise.resolve(null)), [occurrenceId]);
  const folders = useQuery((s) => s.folders.list(), []);

  const d = detail.data;
  const loading = !!occurrenceId && !detail.data && !detail.error;
  const subCounts = d ? countSubtasks(d.subtasks) : { total: 0, completed: 0 };
  const done = d?.occurrence.status === 'completed';
  const folderList = (folders.data ?? []).filter((f) => f.status !== 'archived' || f.id === d?.task.folderId);

  async function onEdit() {
    if (!d) return;
    closeMenu();
    const id = d.occurrence.id;
    if (!d.rule) {
      useAppStore.getState().openEditSheet(id, 'series');
      return;
    }
    close();
    const scope = await choose<EditScope>(
      'Edit recurring task',
      'Which occurrences do you want to change?',
      [
        { label: 'This task only', value: 'occurrence', tone: 'secondary' },
        { label: 'This and following tasks', value: 'future', tone: 'secondary' },
        { label: 'All tasks in series', value: 'series', tone: 'primary' },
      ],
    );
    if (scope) useAppStore.getState().openEditSheet(id, scope);
  }

  async function onMarkComplete() {
    if (!d) return;
    closeMenu();
    await run((s) => s.tasks.toggleComplete(d.occurrence.id), done ? 'Marked as not completed' : 'Completed');
    if (!done) close();
  }

  async function onDuplicate() {
    if (!d) return;
    closeMenu();
    const copy = await run((s) => s.tasks.duplicate(d.occurrence.id), 'Duplicated');
    if (copy) {
      close();
      openTaskSheet(copy.id);
    }
  }

  async function applyFolder(folderId: string | null) {
    if (!d) return;
    setFolderOpen(false);
    const values = await run(async (s) => s.tasks.formValues(d.occurrence.id, 'series'), undefined);
    if (!values) return;
    await run(
      (s) => s.tasks.update(d.occurrence.id, { ...values, folderId }, 'series'),
      folderId ? 'Moved to folder' : 'Removed from folder',
    );
  }

  async function onDeleteConfirm(scope: EditScope = 'series') {
    if (!d) return;
    setDeleteOpen(false);
    const ok = await run((s) => s.tasks.delete(d.occurrence.id, scope).then(() => true), 'Deleted');
    if (ok) close();
  }

  if (!visible) return null;

  const whenLabel = (() => {
    if (!d) return '';
    if (d.task.deadlineAt) {
      const at = new Date(d.task.deadlineAt);
      const key = toDateKey(at);
      const day = formatDateKey(key, 'EEEE, MMM d');
      if (!deadlineHasClockTime(d.task.deadlineAt)) return day;
      const clock = formatTime(`${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`);
      return `${day} • ${clock}`;
    }
    const day = formatDateKey(d.occurrence.date, 'EEEE, MMM d');
    if (d.task.allDay) return `${day} • All day`;
    if (d.occurrence.startTime) return `${day} • ${formatTime(d.occurrence.startTime)}`;
    return day;
  })();

  return (
    <>
      <Modal visible transparent animationType="slide" onRequestClose={() => (menuOpen ? closeMenu() : close())}>
        <View style={styles.backdrop}>
          <Pressable
            testID="task-sheet-backdrop"
            style={StyleSheet.absoluteFill}
            onPress={() => (menuOpen ? closeMenu() : close())}
            accessibilityRole="button"
            accessibilityLabel="Dismiss"
          />
          <View
            testID="task-sheet"
            style={[
              styles.sheet,
              {
                backgroundColor: p.surface,
                marginBottom: Math.max(insets.bottom, 48),
                paddingBottom: spacing.md,
                maxHeight: Math.max(320, height - Math.max(insets.bottom, 48) - 16),
              },
            ]}>
            <View style={[styles.handle, { backgroundColor: p.border }]} />
            <View style={[styles.header, { zIndex: 40 }]}>
              <IconButton testID="task-sheet-close" icon="close" label="Close" onPress={close} />
              <View style={{ flex: 1 }} />
              <IconButton testID="task-sheet-edit" icon="pencil-outline" label="Edit" onPress={() => void onEdit()} />
              <IconButton
                testID="task-sheet-more"
                icon="ellipsis-vertical"
                label="More"
                onPress={toggleMenu}
              />
              {menuOpen ? (
                <View style={[styles.menu, styles.menuAnchor, { backgroundColor: p.surface, borderColor: p.border, zIndex: 50 }]} testID="task-sheet-menu">
                  <MenuRow
                    label={done ? 'Mark as Incomplete' : 'Mark as Complete'}
                    icon="checkmark-circle-outline"
                    onPress={onMarkComplete}
                  />
                  <MenuRow label="Duplicate" icon="copy-outline" onPress={onDuplicate} />
                  <MenuRow
                    label="Move to Folder"
                    icon="folder-open-outline"
                    onPress={() => {
                      closeMenu();
                      setFolderOpen(true);
                    }}
                  />
                  <MenuRow
                    label="Delete"
                    icon="trash-outline"
                    danger
                    divided
                    onPress={() => {
                      closeMenu();
                      setDeleteOpen(true);
                    }}
                  />
                </View>
              ) : null}
            </View>

            {detail.error ? (
              <AppText color={p.error} style={{ padding: spacing.lg }}>
                {detail.error}
              </AppText>
            ) : null}
            {loading ? (
              <AppText muted style={{ padding: spacing.lg }}>
                Loading…
              </AppText>
            ) : null}

            {d ? (
              <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.xl, gap: spacing.sm }}>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs }}>
                  {d.folder ? (
                    <Badge label={d.folder.name} color={d.folder.color} background={`${d.folder.color}22`} icon="folder-outline" />
                  ) : null}
                  <View style={[styles.priorityChip, { backgroundColor: `${p.priority[d.task.priority]}22` }]}>
                    <View style={[styles.priorityDot, { backgroundColor: p.priority[d.task.priority] }]} />
                    <AppText variant="caption" color={p.priority[d.task.priority]} style={{ fontWeight: '600' }}>
                      {PRIORITY_LABEL[d.task.priority]}
                    </AppText>
                  </View>
                  {d.occurrence.isCarriedForward ? (
                    <View style={[styles.outlineChip, { borderColor: p.warning }]}>
                      <Icon name="return-down-forward" size={12} color={p.warning} />
                      <AppText variant="caption" color={p.warning} style={{ fontWeight: '600' }}>
                        {d.occurrence.carryForwardCount > 1 ? `×${d.occurrence.carryForwardCount}` : 'Carried'}
                      </AppText>
                    </View>
                  ) : null}
                  {d.rule ? (
                    <View style={[styles.outlineChip, { borderColor: p.border }]}>
                      <Icon name="repeat" size={12} color={p.textSecondary} />
                      <AppText variant="caption" color={p.textSecondary}>
                        {describeRule(d.rule)}
                      </AppText>
                    </View>
                  ) : null}
                </View>
                <AppText testID="task-sheet-title" style={[styles.sheetTitle, { color: p.text }]}>
                  {displayTitle(d)}
                </AppText>
                <View style={{ alignItems: 'flex-start', gap: spacing.xs }}>
                  <View style={styles.infoRow}>
                    <Icon name="time-outline" size={18} color={p.scheme === 'dark' ? '#C5C8D6' : '#3E465C'} />
                    <AppText variant="body" style={{ flex: 1 }} color={p.scheme === 'dark' ? '#C5C8D6' : '#3E465C'}>
                      {whenLabel}
                    </AppText>
                  </View>
                  {deadlineReminderOffsets(d.task).length ? (
                    <View style={styles.reminderIndent}>
                      <View style={[styles.outlineChip, { borderColor: p.border }]}>
                        <Icon name="notifications-outline" size={14} color={p.text} />
                        <AppText variant="caption">{describeOffsets(deadlineReminderOffsets(d.task), 'deadline')}</AppText>
                      </View>
                    </View>
                  ) : startReminderOffsets(d.task).length ? (
                    <View style={styles.reminderIndent}>
                      <View style={[styles.outlineChip, { borderColor: p.border }]}>
                        <Icon name="notifications-outline" size={14} color={p.text} />
                        <AppText variant="caption">{describeOffsets(startReminderOffsets(d.task))}</AppText>
                      </View>
                    </View>
                  ) : null}
                </View>
                {subCounts.total > 0 ? (
                  <View style={{ gap: spacing.xs, marginTop: spacing.xs }}>
                    <View style={styles.infoRow}>
                      <Icon name="list-outline" size={18} color={p.scheme === 'dark' ? '#C5C8D6' : '#3E465C'} />
                      <AppText style={{ fontSize: 15, fontWeight: '600' }} color={p.scheme === 'dark' ? '#C5C8D6' : '#3E465C'}>
                        Subtasks ({subCounts.completed}/{subCounts.total})
                      </AppText>
                    </View>
                    <View style={{ paddingLeft: 26 }}>
                      <AgendaSubtasks nodes={d.subtasks} detail testID="task-sheet-subs" />
                    </View>
                  </View>
                ) : null}
                {d.occurrence.notesOverride ?? d.task.notes ? (
                  <View style={{ gap: spacing.xs, marginTop: spacing.xs }}>
                    <View style={styles.infoRow}>
                      <Icon name="document-text-outline" size={18} color={p.scheme === 'dark' ? '#C5C8D6' : '#3E465C'} />
                      <AppText style={{ fontSize: 15, fontWeight: '600' }} color={p.scheme === 'dark' ? '#C5C8D6' : '#3E465C'}>
                        Notes
                      </AppText>
                    </View>
                    <AppText variant="body" style={{ paddingLeft: 26, lineHeight: 22 }}>
                      {d.occurrence.notesOverride ?? d.task.notes}
                    </AppText>
                  </View>
                ) : null}
              </ScrollView>
            ) : null}
            {menuOpen ? (
              <Pressable
                testID="task-sheet-menu-dismiss"
                style={[StyleSheet.absoluteFill, { zIndex: 30 }]}
                onPress={() => closeMenu()}
                accessibilityRole="button"
                accessibilityLabel="Dismiss menu"
              />
            ) : null}
          </View>
        </View>
      </Modal>

      {d?.rule ? (
        <RecurringDeleteDialog
          visible={deleteOpen && !!d}
          title="Delete Recurring Task?"
          message={`Choose which occurrences of '${displayTitle(d)}' you want to delete.`}
          options={[
            { value: 'occurrence', label: 'This task only', hint: formatDateKey(d.occurrence.date, 'EEEE, MMM d') },
            { value: 'future', label: 'This and following tasks' },
            { value: 'series', label: 'All tasks in series' },
          ]}
          onCancel={() => setDeleteOpen(false)}
          onConfirm={(scope) => void onDeleteConfirm(scope)}
          testID="task-delete-confirm"
        />
      ) : (
        <DeleteConfirmDialog
          visible={deleteOpen && !!d}
          title="Delete Task?"
          message={
            d
              ? subCounts.total > 0
                ? `Are you sure you want to delete '${displayTitle(d)}' and its ${subCounts.total} subtask${subCounts.total === 1 ? '' : 's'}? This action cannot be undone.`
                : `Are you sure you want to delete '${displayTitle(d)}'? This action cannot be undone.`
              : ''
          }
          onCancel={() => setDeleteOpen(false)}
          onConfirm={() => void onDeleteConfirm('series')}
          testID="task-delete-confirm"
        />
      )}

      <Sheet visible={folderOpen} title="Move to Folder" onClose={() => setFolderOpen(false)}>
        <ScrollView style={{ maxHeight: 360 }} contentContainerStyle={{ gap: 4 }}>
          <Pressable
            testID="task-move-folder-none"
            accessibilityRole="button"
            onPress={() => void applyFolder(null)}
            style={[styles.folderRow, !d?.task.folderId && { backgroundColor: p.primarySoft }]}>
            <Icon name="folder-outline" size={18} color={p.textSecondary} />
            <AppText style={{ flex: 1 }}>No folder</AppText>
          </Pressable>
          {folderList.map((f) => (
            <Pressable
              key={f.id}
              testID={`task-move-folder-${f.id}`}
              accessibilityRole="button"
              onPress={() => void applyFolder(f.id)}
              style={[styles.folderRow, d?.task.folderId === f.id && { backgroundColor: p.primarySoft }]}>
              <View style={[styles.swatch, { backgroundColor: `${f.color}22` }]}>
                <Icon name={(f.icon as 'folder-outline') || 'folder-outline'} size={16} color={f.color} />
              </View>
              <AppText style={{ flex: 1 }}>{f.name}</AppText>
            </Pressable>
          ))}
        </ScrollView>
      </Sheet>
    </>
  );
}

function MenuRow({
  label,
  icon,
  onPress,
  danger,
  divided,
}: {
  label: string;
  icon: 'copy-outline' | 'trash-outline' | 'checkmark-circle-outline' | 'folder-open-outline' | 'create-outline';
  onPress: () => void;
  danger?: boolean;
  divided?: boolean;
}) {
  const p = useTheme();
  return (
    <Pressable
      testID={`task-sheet-menu-${label.toLowerCase().replace(/\s+/g, '-')}`}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.menuRow,
        divided && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.border },
        pressed && { opacity: 0.7 },
      ]}>
      <Icon name={icon} size={18} color={danger ? p.error : p.text} />
      <AppText color={danger ? p.error : p.text}>{label}</AppText>
    </Pressable>
  );
}

/** Share helper — prefer email (mailto), fall back to system share sheet. */
export async function shareViaEmail(subject: string, body: string) {
  const url = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  try {
    const can = await Linking.canOpenURL(url);
    if (can) {
      await Linking.openURL(url);
      return;
    }
  } catch {
    /* fall through */
  }
  await Share.share({ message: body, title: subject });
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(15,18,32,0.4)' },
  sheet: {
    maxHeight: '88%',
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingBottom: spacing.lg,
  },
  sheetTitle: { fontSize: 18, lineHeight: 24, fontWeight: '700', marginTop: 2 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 24 },
  reminderIndent: { marginLeft: 26 },
  priorityChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
    alignSelf: 'flex-start',
    flexGrow: 0,
  },
  priorityDot: { width: 7, height: 7, borderRadius: 4 },
  outlineChip: {
    alignSelf: 'flex-start',
    flexGrow: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
    backgroundColor: 'transparent',
  },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, marginTop: spacing.sm },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.sm, minHeight: 48, position: 'relative' },
  menuAnchor: { position: 'absolute', top: '100%', right: spacing.sm, zIndex: 40 },
  menu: {
    minWidth: 220,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: spacing.xs,
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  menuDivider: { height: StyleSheet.hairlineWidth, marginVertical: spacing.xs, marginHorizontal: spacing.sm },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    minHeight: 44,
  },
  folderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
  },
  swatch: { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
});
