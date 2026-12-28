import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { deadlineHasClockTime, formatDateKey, formatDeadline, formatTime, toDateKey, todayKey } from '@/domain/dates';
import type { Agenda } from '@/domain/models';
import { agendaPriority, displayTitle, formatOverdueLabels, isOverdue, overdueTimeline } from '@/domain/services/agendaService';
import { agendaAppearsCompleted } from '@/domain/services/subtaskService';
import { useAppStore } from '@/state/appStore';

import { useAction, useTheme } from '../hooks';
import { radius, spacing, TOUCH } from '../theme';
import { AppText, Badge } from './primitives';
import { AgendaSubtasks, SubtaskProgressBadge } from './SubtaskList';

function openAgendaItem(a: Agenda) {
  if (a.task.kind === 'event') {
    useAppStore.getState().openEventSheet(a.occurrence.id);
    return;
  }
  useAppStore.getState().openTaskSheet(a.occurrence.id);
}

export const PRIORITY_LABEL = { low: 'Low', medium: 'Medium', high: 'High', urgent: 'Urgent' } as const;

export function ItemBadges({
  a,
  showDate,
  hideFolder,
  /** Compact nested rows: keep urgency/priority; drop lower-priority chrome. */
  compact = false,
  /** Completed look: badge instead of Overdue/Past deadline (parent done or all subtasks done). */
  asCompleted = false,
  /** Completed row that still lists chips: paint them grey, including carry-over. */
  muted = false,
}: {
  a: Agenda;
  showDate?: boolean;
  /** Nested under a folder card — folder chip is redundant and eats width. */
  hideFolder?: boolean;
  compact?: boolean;
  asCompleted?: boolean;
  muted?: boolean;
}) {
  const p = useTheme();
  const grey = p.scheme === 'dark' ? '#C5C8D6' : '#5C6378';
  const greyBg = p.scheme === 'dark' ? '#3A4158' : '#E4E6EE';
  const chip = muted ? grey : null;
  const chipBg = muted ? greyBg : null;
  const services = useAppStore((s) => s.services);
  const today = services ? todayKey(services.clock) : '';
  const now = services ? services.clock.now() : new Date();
  const o = a.occurrence;
  const overdue = isOverdue(a, today, now);
  const priority = agendaPriority(a);
  const inherited = a.task.priorityExplicit === false && !!a.folder;
  const timeline = overdue ? overdueTimeline(a, today, now) : null;
  const overdueLabels = timeline ? formatOverdueLabels(timeline, today) : null;
  const deadlinePassed = !!a.task.deadlineAt && new Date(a.task.deadlineAt) < now && o.status === 'pending';
  if (asCompleted) {
    return (
      <View style={styles.badges}>
        {showDate ? <Badge label={formatDateKey(o.date, 'MMM d')} color={grey} background={greyBg} icon="calendar-outline" /> : null}
        <Badge label="Completed" color={grey} background={greyBg} icon="checkmark-circle" />
      </View>
    );
  }
  return (
    <View style={styles.badges}>
      {showDate ? <Badge label={formatDateKey(o.date, 'MMM d')} color={p.textSecondary} background={p.surfaceVariant} icon="calendar-outline" /> : null}
      {a.task.kind === 'task' && (priority !== 'medium' || inherited) ? (
        <Badge
          label={inherited && !compact ? `${PRIORITY_LABEL[priority]} · folder` : PRIORITY_LABEL[priority]}
          color={chip ?? p.priority[priority]}
          background={chipBg ?? `${p.priority[priority]}22`}
          icon="flag"
        />
      ) : null}
      {a.folder && !hideFolder ? (
        <Pressable
          testID={`folder-chip-${a.folder.id}`}
          accessibilityRole="button"
          accessibilityLabel={`Open folder ${a.folder.name}`}
          onPress={(e) => {
            // Chip is a real <button>. Stop the row press so web does not open the task too.
            e.stopPropagation();
            router.push({ pathname: '/folder/[id]', params: { id: a.folder!.id } });
          }}>
          <Badge label={a.folder.name} color={chip ?? a.folder.color} background={chipBg ?? `${a.folder.color}22`} icon="folder-outline" />
        </Pressable>
      ) : null}
      {!compact && a.category ? <Badge label={a.category.name} color={chip ?? a.category.color} background={chipBg ?? `${a.category.color}22`} /> : null}
      {o.isCarriedForward && (o.status === 'pending' || muted) ? (
        <View style={styles.hug}>
          <Badge
            label={o.carryForwardCount > 1 ? `×${o.carryForwardCount}` : 'Carried'}
            color={chip ?? p.warning}
            background={chipBg ?? p.warningSoft}
            icon="return-down-forward"
          />
        </View>
      ) : null}
      {overdueLabels ? (
        <View testID={`overdue-timeline-${o.id}`} style={styles.overdueStack}>
          {!compact ? <Badge label={overdueLabels.started} color={p.textSecondary} background={p.surfaceVariant} icon="play-outline" /> : null}
          <Badge label={overdueLabels.overdue} color={chip ?? p.overdue} background={chipBg ?? p.errorSoft} icon="alert-circle" />
        </View>
      ) : overdue ? (
        <Badge label={deadlinePassed ? 'Past deadline' : 'Overdue'} color={chip ?? p.overdue} background={chipBg ?? p.errorSoft} icon="alert-circle" />
      ) : null}
      {!compact && a.rule ? <Badge label="Repeats" color={chip ?? p.info} background={chipBg ?? p.infoSoft} icon="repeat" /> : null}
      {!compact && a.task.deadlineAt && !deadlinePassed ? (
        <Badge label={`Due ${formatDeadline(a.task.deadlineAt)}`} color={p.textSecondary} background={p.surfaceVariant} icon="hourglass-outline" />
      ) : null}
    </View>
  );
}

/** Due line for Day / Week / Month task cards: time when it is this row's day, otherwise date and time. */
function plannerDueLabel(a: Agenda, today: string, showDate?: boolean): string | null {
  if (a.task.deadlineAt) {
    const d = new Date(a.task.deadlineAt);
    const key = toDateKey(d);
    const hasTime = deadlineHasClockTime(a.task.deadlineAt);
    const time = hasTime
      ? formatTime(`${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`)
      : null;
    const sameDay = key === a.occurrence.date && !showDate;
    if (sameDay) return time ?? formatDateKey(key, 'MMM d');
    const day = key === today ? 'Today' : formatDateKey(key, 'MMM d');
    return time ? `${day} · ${time}` : day;
  }
  if (showDate) return formatDateKey(a.occurrence.date, 'MMM d');
  if (a.occurrence.startTime) return formatTime(a.occurrence.startTime);
  return null;
}

/** One line under a Day / Week / Month task title: folder, due, subtask expand, carry. No priority label. */
function PlannerTaskMeta({
  a,
  showDate,
  subsOpen,
  onToggleSubs,
  testID,
  muted = false,
}: {
  a: Agenda;
  showDate?: boolean;
  subsOpen: boolean;
  onToggleSubs: () => void;
  testID?: string;
  /** Completed section: carry badge and the subtask dropdown are grey. */
  muted?: boolean;
}) {
  const p = useTheme();
  const services = useAppStore((s) => s.services);
  const today = services ? todayKey(services.clock) : '';
  const due = plannerDueLabel(a, today, showDate);
  const carried = a.occurrence.isCarriedForward && (muted || a.occurrence.status === 'pending');
  const grey = p.scheme === 'dark' ? '#A8AEBE' : '#8A91A4';
  const greyBg = p.scheme === 'dark' ? '#3A4158' : '#E4E6EE';
  const ink = muted ? grey : p.scheme === 'dark' ? '#C5C8D6' : '#3E465C';
  return (
    <View style={styles.metaLine}>
      {a.folder ? (
        <Pressable
          testID={testID ? `${testID}-folder` : undefined}
          accessibilityRole="button"
          accessibilityLabel={`Open folder ${a.folder.name}`}
          onPress={() => router.push({ pathname: '/folder/[id]', params: { id: a.folder!.id } })}
          style={styles.metaBit}>
          <Ionicons name="folder-outline" size={14} color={ink} />
          <AppText variant="caption" color={ink} numberOfLines={1} style={{ flexShrink: 1 }}>
            {a.folder.name}
          </AppText>
        </Pressable>
      ) : null}
      {due ? (
        <View style={styles.metaBit}>
          <Ionicons name="time-outline" size={14} color={ink} />
          <AppText variant="caption" color={ink} numberOfLines={1}>
            {due}
          </AppText>
        </View>
      ) : null}
      {carried ? (
        <View style={styles.hug}>
          <Badge
            label={a.occurrence.carryForwardCount > 1 ? `×${a.occurrence.carryForwardCount}` : 'Carried'}
            color={muted ? grey : p.warning}
            background={muted ? greyBg : p.warningSoft}
            icon="return-down-forward"
          />
        </View>
      ) : null}
      {a.task.kind === 'task' && a.subtasks.length > 0 ? (
        <View style={styles.metaExpand}>
          <SubtaskProgressBadge
            nodes={a.subtasks}
            expanded={subsOpen}
            muted={muted}
            onPress={onToggleSubs}
            testID={testID ? `${testID}-subs-toggle` : 'subtask-progress-pill'}
          />
        </View>
      ) : null}
    </View>
  );
}

/** One occurrence: tap the circle to complete/reopen, tap the row to open details. */
export function AgendaRow({
  a,
  showDate,
  testID,
  /** Narrow folder grid cells (~400px / 2-col): tighter chrome, hide folder chip. */
  compact = false,
  /** Inside a folder card or folder detail — do not repeat the folder name. */
  hideFolder = false,
  /**
   * Prefer grey Completed styling when the occurrence is done.
   * All-subtasks-complete also forces Completed (and clears Overdue) everywhere.
   */
  completedTone = false,
  /** Day / Week / Month task cards: one meta line, no priority chip. */
  lineMeta = false,
}: {
  a: Agenda;
  showDate?: boolean;
  testID?: string;
  compact?: boolean;
  collapseSubtasksByDefault?: boolean;
  hideFolder?: boolean;
  completedTone?: boolean;
  lineMeta?: boolean;
}) {
  const p = useTheme();
  const run = useAction();
  const o = a.occurrence;
  const done = o.status === 'completed';
  const appearCompleted = agendaAppearsCompleted(a);
  /** Completed section keeps a checked parent grey even when subtasks are still open. */
  const lookDone = appearCompleted || (completedTone && done);
  const title = displayTitle(a);
  const time = o.startTime ? `${formatTime(o.startTime)}${o.endTime ? ` – ${formatTime(o.endTime)}` : ''}` : a.task.allDay ? 'All day' : null;
  const accent = a.task.kind === 'event' ? (a.category?.color ?? p.primary) : p.priority[agendaPriority(a)];
  const hasSubtasks = a.task.kind === 'task' && a.subtasks.length > 0;
  const [subsOpen, setSubsOpen] = useState(false);
  const [addingSub, setAddingSub] = useState(false);
  const [subDraft, setSubDraft] = useState('');
  const invalidate = useAppStore((s) => s.invalidate);
  const checkW = compact ? 28 : 36;
  const plannerTask = lineMeta && a.task.kind === 'task';

  async function addSubtask() {
    const title = subDraft.trim();
    if (!title) return;
    const ok = await run((s) => s.subtasks.add(o.id, { title }).then(() => true), 'Subtask added');
    if (ok) {
      setSubDraft('');
      setAddingSub(false);
      invalidate();
    }
  }
  /** completed.jpeg: grey card, text, border, and checkbox. */
  const completedGrey = p.scheme === 'dark' ? '#2C3348' : '#E6E8EE';
  const completedInk = p.scheme === 'dark' ? '#A8AEBE' : '#8A91A4';
  const completedBorder = p.scheme === 'dark' ? '#3A4158' : '#D0D4DE';
  const rowAccent = lookDone ? completedInk : accent;
  const rowBorder = lookDone ? completedBorder : p.border;

  return (
    <View
      style={[
        styles.row,
        styles.mainTask,
        {
          backgroundColor: lookDone ? completedGrey : p.surface,
          borderColor: rowBorder,
          borderLeftColor: rowAccent,
          minWidth: 0,
        },
      ]}
      testID={testID ? `${testID}-main` : undefined}
      accessibilityHint={hasSubtasks ? 'Main task with nested subtasks' : undefined}>
      <View style={[styles.accent, { backgroundColor: rowAccent, width: compact ? 3 : 4 }]} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'stretch' }}>
          <Pressable
            testID={testID ? `${testID}-toggle` : undefined}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: lookDone }}
            accessibilityLabel={lookDone ? `Mark ${title} not completed` : `Mark ${title} completed`}
            hitSlop={8}
            onPress={() => run((s) => s.tasks.toggleComplete(o.id), done ? 'Marked as not completed' : 'Completed')}
            style={{ width: checkW, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons
              name={lookDone ? 'checkmark-circle' : a.task.kind === 'event' ? 'ellipse-outline' : 'radio-button-off'}
              size={compact ? 20 : 22}
              color={
                lookDone
                  ? p.scheme === 'dark'
                    ? '#8E95A8'
                    : '#C5CAD6'
                  : a.task.kind === 'task'
                    ? rowAccent
                    : p.textSecondary
              }
            />
          </Pressable>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Pressable
              testID={testID}
              onPress={() => openAgendaItem(a)}
              // Never use accessibilityRole="button" here: ItemBadges may nest a folder <button>.
              accessibilityRole={undefined}
              accessibilityLabel={`${title}${lookDone ? ', completed' : ''}`}
              style={({ pressed }) => [
                {
                  minWidth: 0,
                  gap: compact ? 2 : 4,
                  paddingVertical: compact || plannerTask ? spacing.xs : spacing.md,
                  paddingRight: compact ? spacing.xs : spacing.md,
                },
                pressed && { opacity: 0.7 },
              ]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: compact ? spacing.xs : spacing.sm, minWidth: 0 }}>
                {a.task.kind === 'event' ? <Ionicons name="calendar" size={14} color={p.textSecondary} /> : null}
                <AppText
                  variant={compact ? 'label' : 'heading'}
                  numberOfLines={2}
                  style={[
                    { flex: 1, minWidth: 0, fontWeight: lookDone ? '400' : '700' },
                    lookDone && { textDecorationLine: 'line-through' },
                  ]}
                  color={lookDone ? completedInk : p.text}>
                  {title}
                </AppText>
              </View>
              {plannerTask ? null : time ? (
                <AppText variant="caption" muted numberOfLines={3}>
                  {time}
                </AppText>
              ) : null}
              {plannerTask ? null : (
                <ItemBadges
                  a={a}
                  showDate={showDate}
                  hideFolder={hideFolder || compact}
                  compact={compact}
                  asCompleted={appearCompleted}
                  muted={lookDone && !appearCompleted}
                />
              )}
            </Pressable>
            {plannerTask ? (
              <PlannerTaskMeta
                a={a}
                showDate={showDate}
                subsOpen={subsOpen}
                muted={lookDone}
                onToggleSubs={() => setSubsOpen((v) => !v)}
                testID={testID}
              />
            ) : null}
            {/* Expand/collapse only via n/m pill (sibling of row pressable — no nested web buttons). */}
            {!plannerTask && !compact && hasSubtasks ? (
              <View style={styles.pillRow}>
                <SubtaskProgressBadge
                  nodes={a.subtasks}
                  expanded={subsOpen}
                  muted={lookDone}
                  onPress={() => setSubsOpen((v) => !v)}
                  testID={testID ? `${testID}-subs-toggle` : 'subtask-progress-pill'}
                />
              </View>
            ) : null}
          </View>
        </View>
        {hasSubtasks && subsOpen ? (
          <View
            style={[
              styles.subtaskRail,
              {
                marginLeft: checkW,
                marginRight: compact ? spacing.sm : spacing.md,
                overflow: 'hidden',
                borderTopWidth: StyleSheet.hairlineWidth,
                borderTopColor: lookDone ? completedBorder : p.border,
                marginTop: spacing.xs,
                paddingTop: spacing.sm,
              },
            ]}>
            <AgendaSubtasks
              nodes={a.subtasks}
              muted={lookDone}
              testID={testID ? `${testID}-subs` : undefined}
            />
            {addingSub ? (
              <View style={styles.addSubRow}>
                <TextInput
                  testID={testID ? `${testID}-add-sub-input` : 'agenda-add-sub-input'}
                  value={subDraft}
                  onChangeText={setSubDraft}
                  placeholder="Subtask title"
                  placeholderTextColor={p.textSecondary}
                  onSubmitEditing={() => void addSubtask()}
                  autoFocus
                  style={[
                    styles.addSubInput,
                    { color: p.text, borderColor: p.border, backgroundColor: p.surface },
                  ]}
                />
                <Pressable
                  testID={testID ? `${testID}-add-sub-save` : 'agenda-add-sub-save'}
                  accessibilityRole="button"
                  onPress={() => void addSubtask()}
                  style={{ paddingHorizontal: spacing.sm, paddingVertical: spacing.xs }}>
                <AppText color={lookDone ? completedInk : p.primary} style={{ fontWeight: '600' }}>
                  Add
                </AppText>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Cancel"
                  onPress={() => {
                    setAddingSub(false);
                    setSubDraft('');
                  }}
                  style={{ paddingHorizontal: spacing.xs }}>
                  <AppText muted>✕</AppText>
                </Pressable>
              </View>
            ) : (
              <Pressable
                testID={testID ? `${testID}-add-sub` : 'agenda-add-sub'}
                accessibilityRole="button"
                accessibilityLabel="Add subtask"
                onPress={() => setAddingSub(true)}
                style={styles.addSubBtn}>
                <AppText color={lookDone ? completedInk : p.primary} style={{ fontWeight: '600' }}>
                  + Add subtask
                </AppText>
              </Pressable>
            )}
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'stretch', borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  /** Main tasks: thicker left edge so hierarchy reads before nested subtasks. */
  mainTask: { borderLeftWidth: 3 },
  accent: { width: 4 },
  hug: { alignSelf: 'flex-start', flexGrow: 0, flexShrink: 0 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: 4, width: '100%', minWidth: 0 },
  /** Full-width basis so overdue lines wrap below other chips instead of clipping beside them. */
  overdueStack: { flexBasis: '100%', width: '100%', maxWidth: '100%', minWidth: 0, gap: 4, alignItems: 'stretch' },
  metaLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minWidth: 0,
    paddingRight: spacing.sm,
    paddingBottom: spacing.xs,
    flexWrap: 'wrap',
  },
  metaBit: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1, minWidth: 0 },
  metaExpand: { marginLeft: 'auto', flexShrink: 0 },
  pillRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingRight: spacing.md,
    paddingBottom: spacing.sm,
    marginTop: -spacing.xs,
  },
  subtaskRail: {
    marginLeft: 36,
    marginRight: spacing.md,
    marginBottom: spacing.xs,
    paddingTop: 2,
    borderRadius: radius.sm,
    gap: 2,
  },
  addSubBtn: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xs,
  },
  addSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.xs,
  },
  addSubInput: {
    flex: 1,
    minHeight: 36,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm,
    fontSize: 14,
  },
});
