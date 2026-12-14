import { useState } from 'react';
import { Linking, Modal, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';

import { deadlineHasClockTime, formatAssignedOrDate, formatDateKey, formatTime, toDateKey } from '@/domain/dates';
import { describeRule } from '@/domain/recurrence';
import { displayTitle } from '@/domain/services/agendaService';
import { describeOffsets, startReminderOffsets } from '@/domain/services/reminderService';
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
  const status = useAppStore((s) => s.status);
  const occurrenceId = useAppStore((s) => s.taskSheetOccurrenceId);
  const close = useAppStore((s) => s.closeTaskSheet);
  const openTaskSheet = useAppStore((s) => s.openTaskSheet);
  const run = useAction();
  const [menuOpen, setMenuOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [folderOpen, setFolderOpen] = useState(false);
  const detail = useQuery((s) => (occurrenceId ? s.tasks.getDetail(occurrenceId) : Promise.resolve(null)), [occurrenceId]);
  const folders = useQuery((s) => s.folders.list(), []);
  const visible = status === 'ready' && !!occurrenceId;

  const d = detail.data;
  const loading = !!occurrenceId && !detail.data && !detail.error;
  const subCounts = d ? countSubtasks(d.subtasks) : { total: 0, completed: 0 };
  const done = d?.occurrence.status === 'completed';
  const folderList = (folders.data ?? []).filter((f) => f.status !== 'archived' || f.id === d?.task.folderId);

  async function onEdit() {
    if (!d) return;
    setMenuOpen(false);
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
    setMenuOpen(false);
    await run((s) => s.tasks.toggleComplete(d.occurrence.id), done ? 'Marked as not completed' : 'Completed');
    if (!done) close();
  }

  async function onDuplicate() {
    if (!d) return;
    setMenuOpen(false);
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
      <Modal visible transparent animationType="slide" onRequestClose={close}>
        <View style={styles.backdrop}>
          <Pressable
            testID="task-sheet-backdrop"
            style={StyleSheet.absoluteFill}
            onPress={close}
            accessibilityRole="button"
            accessibilityLabel="Dismiss"
          />
          <View testID="task-sheet" style={[styles.sheet, { backgroundColor: p.surface, borderColor: p.border }]}>
            <View style={[styles.handle, { backgroundColor: p.border }]} />
            <View style={[styles.header, { zIndex: 30 }]}>
              <IconButton testID="task-sheet-close" icon="close" label="Close" onPress={close} />
              <View style={{ flex: 1 }} />
              <IconButton testID="task-sheet-edit" icon="create-outline" label="Edit" onPress={() => void onEdit()} />
              <IconButton
                testID="task-sheet-more"
                icon="ellipsis-vertical"
                label="More"
                onPress={() => setMenuOpen((open) => !open)}
              />
              {menuOpen ? (
                <View style={[styles.menu, styles.menuAnchor, { backgroundColor: p.surface, borderColor: p.border }]} testID="task-sheet-menu">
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
                      setMenuOpen(false);
                      setFolderOpen(true);
                    }}
                  />
                  <MenuRow label="Edit" icon="create-outline" onPress={() => void onEdit()} />
                  <View style={[styles.menuDivider, { backgroundColor: p.border }]} />
                  <MenuRow
                    label="Delete"
                    icon="trash-outline"
                    danger
                    onPress={() => {
                      setMenuOpen(false);
                      setDeleteOpen(true);
                    }}
                  />
                </View>
              ) : null}
            </View>
            {menuOpen ? (
              <Pressable
                style={[StyleSheet.absoluteFill, { zIndex: 20 }]}
                onPress={() => setMenuOpen(false)}
                accessibilityRole="button"
                accessibilityLabel="Dismiss menu"
              />
            ) : null}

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
              <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.xl, gap: spacing.md }}>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                  {d.folder ? (
                    <Badge label={d.folder.name} color={d.folder.color} background={`${d.folder.color}22`} icon="folder-outline" />
                  ) : null}
                  <Badge
                    label={PRIORITY_LABEL[d.task.priority]}
                    color={p.priority[d.task.priority]}
                    background={`${p.priority[d.task.priority]}22`}
                  />
                  {d.occurrence.isCarriedForward ? (
                    <Badge
                      label={d.occurrence.carryForwardCount > 1 ? `×${d.occurrence.carryForwardCount}` : 'Carried'}
                      color={p.warning}
                      background={p.warningSoft}
                      icon="return-down-forward"
                    />
                  ) : null}
                  {d.rule ? <Badge label={describeRule(d.rule)} color={p.warning} background={p.warningSoft} icon="repeat" /> : null}
                </View>
                <AppText variant="display" testID="task-sheet-title">
                  {displayTitle(d)}
                </AppText>
                <View style={{ alignItems: 'flex-start', gap: spacing.sm }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                    <Icon name="time-outline" size={16} color={p.textSecondary} />
                    <AppText variant="body" style={{ flex: 1 }}>
                      {whenLabel}
                    </AppText>
                  </View>
                  {d.task.deadlineReminderOffsetMinutes !== null ? (
                    <View style={{ marginLeft: 24 }}>
                      <Badge
                        label={describeOffsets([d.task.deadlineReminderOffsetMinutes], 'deadline')}
                        color={p.textSecondary}
                        background={p.surfaceVariant}
                        icon="notifications-outline"
                      />
                    </View>
                  ) : startReminderOffsets(d.task).length ? (
                    <View style={{ marginLeft: 24 }}>
                      <Badge
                        label={describeOffsets(startReminderOffsets(d.task))}
                        color={p.textSecondary}
                        background={p.surfaceVariant}
                        icon="notifications-outline"
                      />
                    </View>
                  ) : null}
                </View>
                {subCounts.total > 0 ? (
                  <View style={{ gap: spacing.sm }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                      <Icon name="list-outline" size={16} color={p.textSecondary} />
                      <AppText variant="label">
                        Subtasks ({subCounts.completed}/{subCounts.total})
                      </AppText>
                    </View>
                    <AgendaSubtasks nodes={d.subtasks} testID="task-sheet-subs" />
                  </View>
                ) : null}
                {d.occurrence.notesOverride ?? d.task.notes ? (
                  <View style={{ gap: spacing.xs }}>
                    <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
                      <Icon name="document-text-outline" size={16} color={p.textSecondary} />
                      <AppText variant="label" muted>
                        Notes
                      </AppText>
                    </View>
                    <AppText>{d.occurrence.notesOverride ?? d.task.notes}</AppText>
                  </View>
                ) : null}
              </ScrollView>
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
}: {
  label: string;
  icon: 'copy-outline' | 'trash-outline' | 'checkmark-circle-outline' | 'folder-open-outline' | 'create-outline';
  onPress: () => void;
  danger?: boolean;
}) {
  const p = useTheme();
  return (
    <Pressable
      testID={`task-sheet-menu-${label.toLowerCase().replace(/\s+/g, '-')}`}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.menuRow, pressed && { opacity: 0.7 }]}>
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
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    paddingBottom: spacing.lg,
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
