import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSheetMenu } from '@/ui/hooks/useSheetMenu';

import { combineDateTime, formatAssignedOrDate, formatDateKey, formatTime, todayKey } from '@/domain/dates';
import { describeRule } from '@/domain/recurrence';
import { displayTitle } from '@/domain/services/agendaService';
import { describeOffsets, startReminderOffsets } from '@/domain/services/reminderService';
import type { EditScope } from '@/domain/services/taskService';
import { useAppStore } from '@/state/appStore';
import { choose } from '@/ui/components/dialogs';
import { DeleteConfirmDialog } from '@/ui/components/DeleteConfirmDialog';
import { RecurringDeleteDialog } from '@/ui/components/RecurringDeleteDialog';
import { AppText, Badge, Icon, IconButton } from '@/ui/components/primitives';
import { shareViaEmail } from '@/ui/components/TaskViewSheet';
import { useAction, useQuery, useTheme } from '@/ui/hooks';
import { radius, spacing } from '@/ui/theme';

/**
 * NeoPlanner 2.0 event detail bottom sheet (event-viewpop.jpeg):
 * close, edit, overflow Duplicate / Share / Delete.
 */
export function EventViewSheet() {
  const p = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const status = useAppStore((s) => s.status);
  const occurrenceId = useAppStore((s) => s.eventSheetOccurrenceId);
  const close = useAppStore((s) => s.closeEventSheet);
  const openEventSheet = useAppStore((s) => s.openEventSheet);
  const run = useAction();
  const { menuOpen, toggleMenu, closeMenu } = useSheetMenu();
  const visible = status === 'ready' && !!occurrenceId;
  useEffect(() => {
    if (!visible && menuOpen) closeMenu();
  }, [visible, menuOpen, closeMenu]);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const detail = useQuery((s) => (occurrenceId ? s.tasks.getDetail(occurrenceId) : Promise.resolve(null)), [occurrenceId]);
  const services = useAppStore((s) => s.services);
  const today = services ? todayKey(services.clock) : '';

  const d = detail.data;
  const loading = !!occurrenceId && !detail.data && !detail.error;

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
      'Edit recurring event',
      'Which occurrences do you want to change?',
      [
        { label: 'This event only', value: 'occurrence', tone: 'secondary' },
        { label: 'This and following events', value: 'future', tone: 'secondary' },
        { label: 'All events in series', value: 'series', tone: 'primary' },
      ],
    );
    if (scope) useAppStore.getState().openEditSheet(id, scope);
  }

  async function onDeleteConfirm(scope: EditScope = 'series') {
    if (!d) return;
    setDeleteOpen(false);
    const ok = await run((s) => s.tasks.delete(d.occurrence.id, scope).then(() => true), 'Deleted');
    if (ok) close();
  }

  async function onDuplicate() {
    if (!d) return;
    closeMenu();
    const copy = await run((s) => s.tasks.duplicate(d.occurrence.id), 'Duplicated');
    if (copy) {
      close();
      openEventSheet(copy.id);
    }
  }

  async function onShare() {
    if (!d) return;
    closeMenu();
    const notes = d.occurrence.notesOverride ?? d.task.notes;
    const when = formatAssignedOrDate(d.occurrence.date, d.occurrence.startTime, d.task.allDay);
    const bits = [displayTitle(d), when];
    if (d.task.location) bits.push(d.task.location);
    if (d.task.attendees) bits.push(`Attendees: ${d.task.attendees}`);
    if (notes) bits.push(notes);
    await shareViaEmail(displayTitle(d), bits.join('\n'));
  }

  if (!visible) return null;

  const timeLabel = (() => {
    if (!d) return '';
    const day = formatDateKey(d.occurrence.date, 'EEEE, MMM d');
    if (d.task.allDay) return `${day} • All day`;
    if (!d.occurrence.startTime) return day;
    const start = formatTime(d.occurrence.startTime);
    if (!d.occurrence.endTime) return `${day} • ${start}`;
    const end = formatTime(d.occurrence.endTime);
    const [sh, sm] = d.occurrence.startTime.split(':').map(Number);
    const [eh, em] = d.occurrence.endTime.split(':').map(Number);
    const mins = eh * 60 + em - (sh * 60 + sm);
    const dur =
      mins > 0 ? (mins < 60 ? `${mins} min` : mins % 60 === 0 ? `${mins / 60} hour${mins === 60 ? '' : 's'}` : `${Math.floor(mins / 60)} hour ${mins % 60} min`) : null;
    return `${day} • ${start} – ${end}${dur ? ` (${dur})` : ''}`;
  })();

  const startsInLabel = (() => {
    if (!d || d.task.allDay || !d.occurrence.startTime || d.occurrence.date !== today) return null;
    const start = combineDateTime(d.occurrence.date, d.occurrence.startTime);
    const mins = Math.round((start.getTime() - Date.now()) / 60000);
    if (mins < 0 || mins > 24 * 60) return null;
    if (mins === 0) return 'Starting now';
    if (mins === 1) return 'Starts in 1 min';
    if (mins < 60) return `Starts in ${mins} mins`;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (m === 0) return `Starts in ${h} hour${h === 1 ? '' : 's'}`;
    return `Starts in ${h}h ${m}m`;
  })();

  const attendeeList = d?.task.attendees
    ? d.task.attendees
        .split(/[,;\n]+/)
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  return (
    <>
    <Modal visible transparent animationType="slide" onRequestClose={() => (menuOpen ? closeMenu() : close())}>
      <View style={styles.backdrop}>
        <Pressable
          testID="event-sheet-backdrop"
          style={StyleSheet.absoluteFill}
          onPress={() => (menuOpen ? closeMenu() : close())}
          accessibilityRole="button"
          accessibilityLabel="Dismiss"
        />
        <View
          testID="event-sheet"
          style={[
            styles.sheet,
            {
              backgroundColor: p.surface,
              borderColor: p.border,
              marginBottom: Math.max(insets.bottom, 48),
              paddingBottom: spacing.md,
              maxHeight: Math.max(320, height - Math.max(insets.bottom, 48) - 16),
            },
          ]}>
          <View style={[styles.handle, { backgroundColor: p.border }]} />
          <View style={[styles.header, { zIndex: 40 }]}>
            <IconButton testID="event-sheet-close" icon="close" label="Close" onPress={close} />
            <View style={{ flex: 1 }} />
            <IconButton testID="event-sheet-edit" icon="pencil-outline" label="Edit" onPress={() => void onEdit()} />
            <IconButton
              testID="event-sheet-more"
              icon="ellipsis-vertical"
              label="More"
              onPress={toggleMenu}
            />
            {menuOpen ? (
              <View style={[styles.menu, styles.menuAnchor, { backgroundColor: p.surface, borderColor: p.border, zIndex: 50 }]} testID="event-sheet-menu">
                <MenuRow label="Duplicate" icon="copy-outline" onPress={onDuplicate} />
                <MenuRow label="Share" icon="share-outline" onPress={onShare} />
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
            <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.xl, gap: spacing.md }}>
              {d.category ? (
                <View
                  testID="event-sheet-category"
                  style={{
                    alignSelf: 'flex-start',
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                    backgroundColor: `${d.category.color}22`,
                    borderRadius: radius.pill,
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                  }}>
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: d.category.color }} />
                  <AppText variant="caption" color={d.category.color} style={{ fontWeight: '600' }}>
                    {d.category.name}
                  </AppText>
                </View>
              ) : null}
              <AppText variant="display" testID="event-sheet-title">
                {displayTitle(d)}
              </AppText>
              <View style={{ alignItems: 'flex-start', gap: spacing.sm }}>
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}>
                  <Icon name="time-outline" size={16} color={p.textSecondary} />
                  <AppText variant="body" style={{ flex: 1 }}>
                    {timeLabel}
                  </AppText>
                </View>
                <View style={{ marginLeft: 24, alignItems: 'flex-start', gap: spacing.sm }}>
                  {startsInLabel ? <Badge label={startsInLabel} color={p.success} background={p.successSoft} /> : null}
                  {d.rule ? <OutlineChip label={describeRule(d.rule)} icon="repeat" /> : null}
                  {startReminderOffsets(d.task).length ? (
                    <OutlineChip label={describeOffsets(startReminderOffsets(d.task))} icon="notifications-outline" />
                  ) : null}
                </View>
              </View>
              {d.task.location ? (
                <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' }}>
                  <Icon name="location-outline" size={16} color={p.textSecondary} />
                  <AppText style={{ flex: 1 }}>{d.task.location}</AppText>
                </View>
              ) : null}
              {attendeeList.length ? (
                <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' }}>
                  <Icon name="people-outline" size={16} color={p.textSecondary} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <AppText>
                      {attendeeList.length} Attendee{attendeeList.length === 1 ? '' : 's'}
                    </AppText>
                    <AppText variant="caption" muted>
                      {attendeeList.join(', ')}
                    </AppText>
                  </View>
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
          {menuOpen ? (
            <Pressable
              testID="event-sheet-menu-dismiss"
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
        title="Delete Recurring Event?"
        message={`Choose which occurrences of '${displayTitle(d)}' you want to delete.`}
        options={[
          { value: 'occurrence', label: 'This event only', hint: formatDateKey(d.occurrence.date, 'EEEE, MMM d') },
          { value: 'future', label: 'This and following events' },
          { value: 'series', label: 'All events in series' },
        ]}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={(scope) => void onDeleteConfirm(scope)}
        testID="event-delete-confirm"
      />
    ) : (
      <DeleteConfirmDialog
        visible={deleteOpen && !!d}
        title="Delete Event?"
        message={d ? `Are you sure you want to delete '${displayTitle(d)}'? This action cannot be undone.` : ''}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={() => void onDeleteConfirm('series')}
        testID="event-delete-confirm"
      />
    )}
    </>
  );
}

function OutlineChip({ label, icon }: { label: string; icon: 'repeat' | 'notifications-outline' }) {
  const p = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        alignSelf: 'flex-start',
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: p.border,
        backgroundColor: p.surface,
        borderRadius: radius.pill,
        paddingHorizontal: 10,
        paddingVertical: 4,
      }}>
      <Icon name={icon} size={14} color={p.textSecondary} />
      <AppText variant="caption">{label}</AppText>
    </View>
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
  icon: 'copy-outline' | 'share-outline' | 'trash-outline' | 'create-outline';
  onPress: () => void;
  danger?: boolean;
  divided?: boolean;
}) {
  const p = useTheme();
  return (
    <Pressable
      testID={`event-sheet-menu-${label.toLowerCase()}`}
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
    minWidth: 180,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: spacing.xs,
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    minHeight: 44,
  },
});
