import { router, Stack } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';

import { addDaysKey, combineDateTime, deadlineHasClockTime, formatDateKey, formatTime, toDateKey, todayKey } from '@/domain/dates';
import { isNamedPriority, type DateKey, type ItemKind, type SubtaskNode, type TimeOfDay } from '@/domain/models';
import { CATEGORY_PALETTE } from '@/domain/services/categoryService';
import { deadlineReminderOffsets, describeOffset, startReminderOffsets, stripDeadlineModes } from '@/domain/services/reminderService';
import { normalizeStartReminders, type EditScope, type ItemInput } from '@/domain/services/taskService';
import { useAppStore, useServices, useSettings } from '@/state/appStore';

import { alert } from '../components/dialogs';
import { FolderForm } from '../components/FolderForm';
import { FolderSelectDropdown } from '../components/FolderSelectDropdown';
import { DatePickerModal, OptionsModal, TimePickerModal } from '../components/Pickers';
import { PrioritySelectDropdown } from '../components/PrioritySelectDropdown';
import { ReminderAlertModal } from '../components/ReminderAlertModal';
import { AppText, Badge, Button, Card, Chip, ErrorState, Field, Icon, Input, LoadingState, Segmented, SelectButton } from '../components/primitives';
import { ReadyScreen } from '../components/ReadyScreen';
import { RecurrenceEditor } from '../components/RecurrenceEditor';
import { DragGrip, SubtaskEditor, SubtaskWindow } from '../components/SubtaskList';
import { errorMessage, useQuery, useTheme, useToast } from '../hooks';
import { goBackOrDashboard, useSafeAndroidBack } from '../navigation';
import { radius, spacing } from '../theme';

const START_OFFSETS = [0, 5, 10, 15, 30, 60, 120, 1440];
const DEADLINE_OFFSETS = [0, 15, 60, 180, 1440, 2880, 10080];

type DraftSubtask = { key: string; title: string; date: DateKey; time: TimeOfDay | null };

export interface ItemFormParams {
  id?: string;
  scope?: EditScope;
  date?: DateKey;
  kind?: ItemKind;
  title?: string;
  folderId?: string;
}

export function ItemForm(props: {
  params: ItemFormParams;
  /** When true, skip stack chrome and Android-back hook (used inside modals). */
  embedded?: boolean;
  /** Called instead of stack navigation after save/cancel when provided. */
  onDone?: () => void;
}) {
  return (
    <ReadyScreen testID="item-form-boot">
      <ItemFormReady {...props} />
    </ReadyScreen>
  );
}

function ItemFormReady({
  params,
  embedded,
  onDone,
}: {
  params: ItemFormParams;
  embedded?: boolean;
  onDone?: () => void;
}) {
  const services = useServices();
  const today = todayKey(services.clock);
  const editing = !!params.id;
  const scope: EditScope = params.scope ?? 'series';
  const kindLocked = params.kind === 'task' || params.kind === 'event';
  const initial = useQuery(
    async (s): Promise<{ input: ItemInput; recurring: boolean }> => {
      if (params.id) {
        const detail = await s.tasks.getDetail(params.id);
        return { input: await s.tasks.formValues(params.id, scope), recurring: !!detail.rule };
      }
      const settings = await s.settings.get();
      const kind = params.kind ?? 'task';
      return {
        recurring: false,
        input: {
          kind,
          title: params.title ?? '',
          notes: '',
          categoryId: null,
          folderId: params.folderId ?? null,
          priority: 'low',
          priorityExplicit: params.folderId ? false : true,
          date: params.date ?? today,
          allDay: false,
          // event-new.jpeg: new events open at 9:00–10:00 on the assigned day.
          startTime: kind === 'event' ? '09:00' : null,
          endTime: kind === 'event' ? '10:00' : null,
          endDate: null,
          deadlineAt: null,
          reminderOffsetMinutes: kind === 'event' ? settings.defaultReminderOffsetMinutes : null,
          deadlineReminderOffsetMinutes: null,
          reminderOffsets:
            kind === 'event' && settings.defaultReminderOffsetMinutes !== null
              ? [settings.defaultReminderOffsetMinutes]
              : null,
          reminderModes: null,
          location: null,
          attendees: null,
          recurrence: null,
        },
      };
    },
    [params.id, scope, params.folderId, params.kind],
  );

  if (initial.error) return <ErrorState message={initial.error} onRetry={initial.reload} />;
  if (!initial.data) return <LoadingState />;
  return (
    <Form
      key={params.id ?? `new-${params.kind ?? 'task'}`}
      initial={initial.data.input}
      recurring={initial.data.recurring}
      editing={editing}
      scope={scope}
      occurrenceId={params.id}
      kindLocked={kindLocked}
      embedded={embedded}
      onDone={onDone}
    />
  );
}

function dayChipLabel(date: DateKey, today: DateKey): string {
  return date === today ? `Today • ${formatDateKey(date, 'MMM d')}` : formatDateKey(date, 'EEE, MMM d');
}

function Form({
  initial,
  recurring,
  editing,
  scope,
  occurrenceId,
  kindLocked,
  embedded,
  onDone,
}: {
  initial: ItemInput;
  recurring: boolean;
  editing: boolean;
  scope: EditScope;
  occurrenceId?: string;
  kindLocked: boolean;
  embedded?: boolean;
  onDone?: () => void;
}) {
  const p = useTheme();
  const services = useServices();
  const settings = useSettings();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const invalidate = useAppStore((s) => s.invalidate);
  const toast = useToast((s) => s.show);
  useSafeAndroidBack(!embedded);
  const finish = onDone ?? goBackOrDashboard;
  const today = todayKey(services.clock);
  const [v, setV] = useState<ItemInput>(initial);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [picker, setPicker] = useState<
    null | 'date' | 'start' | 'end' | 'endDate' | 'deadlineDate' | 'deadlineTime' | 'category' | 'reminder' | 'deadlineReminder' | 'draftSubDate' | 'draftSubTime'
  >(null);
  const [makingFolder, setMakingFolder] = useState(false);
  const [makingCategory, setMakingCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [draftSubs, setDraftSubs] = useState<DraftSubtask[]>([]);
  const [draftSubKey, setDraftSubKey] = useState<string | null>(null);
  const skipPickerClose = useRef(false);
  const [priorityTouched, setPriorityTouched] = useState(editing ? initial.priorityExplicit !== false : false);
  const categories = useQuery((s) => s.categories.list(), []);
  const folders = useQuery((s) => s.folders.list(), []);
  const folderCards = useQuery((s) => s.folders.cards(), []);
  const folderTaskCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const c of folderCards.data ?? []) map[c.id] = c.taskCount;
    return map;
  }, [folderCards.data]);
  const subtasks = useQuery(
    async (s): Promise<SubtaskNode[]> => (occurrenceId && v.kind === 'task' ? s.subtasks.treeForOccurrence(occurrenceId) : []),
    [occurrenceId, v.kind],
  );
  const detailQ = useQuery(async (s) => (occurrenceId ? s.tasks.getDetail(occurrenceId) : null), [occurrenceId]);
  const carryCount = detailQ.data?.occurrence.isCarriedForward ? detailQ.data.occurrence.carryForwardCount : 0;

  function closePicker() {
    if (skipPickerClose.current) {
      skipPickerClose.current = false;
      return;
    }
    setPicker(null);
  }
  function chainPicker(next: NonNullable<typeof picker>) {
    skipPickerClose.current = true;
    setPicker(next);
  }
  const occurrenceOnly = editing && recurring && scope === 'occurrence';
  const isEvent = v.kind === 'event';
  const set = (patch: Partial<ItemInput>) => setV((cur) => ({ ...cur, ...patch }));

  useEffect(() => setError(null), [v]);
  useEffect(() => {
    if (draftSubs.length >= 5) scrollRef.current?.scrollToEnd({ animated: true });
  }, [draftSubs.length]);

  const deadlineDate = v.deadlineAt ? toDateKey(new Date(v.deadlineAt)) : null;
  const deadlineTime =
    v.deadlineAt && deadlineHasClockTime(v.deadlineAt)
      ? `${String(new Date(v.deadlineAt).getHours()).padStart(2, '0')}:${String(new Date(v.deadlineAt).getMinutes()).padStart(2, '0')}`
      : null;
  const category = categories.data?.find((c) => c.id === v.categoryId) ?? null;
  const folder = folders.data?.find((f) => f.id === v.folderId) ?? null;
  const inheriting = v.priorityExplicit === false && !!v.folderId;
  const title = useMemo(() => {
    if (!editing) return isEvent ? 'New Event' : 'New Task';
    if (occurrenceOnly) return 'Edit this occurrence';
    if (recurring && scope === 'future') return 'Edit this and following';
    if (recurring) return 'Edit series';
    return isEvent ? 'Edit Event' : 'Edit Task';
  }, [editing, isEvent, occurrenceOnly, recurring, scope]);

  async function ensureReminderPermission() {
    if (v.reminderOffsetMinutes === null && v.deadlineReminderOffsetMinutes === null) return;
    if (!(await services.settings.get()).notificationsEnabled) return;
    const state = await services.reminders.permission();
    if (state === 'granted' || state === 'unsupported') return;
    const next = await services.reminders.requestPermission();
    if (next === 'denied') toast('Reminders were saved, but notification permission is blocked.', 'error');
  }

  async function save() {
    if (!isEvent && deadlineDate && !deadlineTime) {
      await alert('Due time required', 'Pick a due time when a due date is set.');
      return;
    }
    setSaving(true);
    try {
      await ensureReminderPermission();
      // Tasks: assigned day stays today/params date; no start-time UI — clear times on save.
      const payload: ItemInput = isEvent
        ? v
        : {
            ...v,
            startTime: null,
            endTime: null,
            allDay: false,
            reminderOffsetMinutes: null,
            reminderOffsets: null,
            // Keep deadline reminder modes; drop start-offset modes for tasks.
            reminderModes: v.reminderModes
              ? Object.fromEntries(
                  Object.entries(v.reminderModes).filter(([k]) => k === 'deadline' || k.startsWith('dl:')),
                )
              : null,
          };
      if (editing && occurrenceId) {
        const updated = await services.tasks.update(occurrenceId, payload, scope);
        invalidate();
        toast('Saved', 'success');
        finish();
        if (!embedded && updated.id !== occurrenceId) setTimeout(() => router.setParams({ id: updated.id }), 0);
      } else {
        const created = await services.tasks.create(payload);
        for (const draft of draftSubs.filter((d) => d.title.trim())) {
          const deadlineAt = draft.time
            ? combineDateTime(draft.date, draft.time).toISOString()
            : combineDateTime(draft.date, null).toISOString();
          await services.subtasks.add(created.id, { title: draft.title.trim(), deadlineAt });
        }
        invalidate();
        toast(isEvent ? 'Event added' : 'Task added', 'success');
        if (embedded) finish();
        else router.replace({ pathname: '/item/[id]', params: { id: created.id } });
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  function addDraftSubtask() {
    setDraftSubs((cur) => [
      ...cur,
      { key: `d-${Date.now()}-${cur.length}`, title: '', date: today, time: null },
    ]);
  }

  const activeDraft = draftSubs.find((d) => d.key === draftSubKey) ?? null;

  return (
    <KeyboardAvoidingView
      style={{ flex: embedded ? undefined : 1, backgroundColor: embedded ? p.surface : p.background }}
      behavior="padding"
      keyboardVerticalOffset={Platform.OS === 'ios' ? 64 : 0}>
      {embedded ? null : <Stack.Screen options={{ title }} />}
      {embedded ? (
        <View style={[styles.sheetHeader, { borderBottomColor: p.border }]}>
          <Button label="Cancel" tone="ghost" compact onPress={finish} testID="cancel-item-top" />
          <AppText variant="title" style={{ flex: 1, textAlign: 'center' }} numberOfLines={1}>
            {title}
          </AppText>
          <Button
            testID="save-item-top"
            label={editing ? 'Save' : 'Create'}
            compact
            onPress={save}
            loading={saving}
            disabled={!v.title.trim()}
          />
        </View>
      ) : null}
      <ScrollView
        ref={scrollRef}
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{
          padding: embedded ? spacing.md : spacing.lg,
          gap: embedded ? spacing.sm : spacing.lg,
          paddingBottom: embedded ? spacing.xl : 160,
        }}
        keyboardShouldPersistTaps="handled">
        {occurrenceOnly ? (
          <Card style={{ backgroundColor: p.infoSoft, borderColor: p.infoSoft }}>
            <AppText color={p.info}>Changes to title, notes, date and time apply to this occurrence only. Other fields belong to the series.</AppText>
          </Card>
        ) : null}

        {!editing && !kindLocked ? (
          <Segmented<ItemKind>
            testID="kind-segmented"
            value={v.kind}
            onChange={(kind) => set({ kind, ...(kind === 'task' ? { allDay: false, startTime: null, endTime: null } : {}) })}
            options={[
              { value: 'task', label: 'Task' },
              { value: 'event', label: 'Event' },
            ]}
          />
        ) : null}

        <View style={{ gap: spacing.xs }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
            <AppText variant="label" muted>
              {editing && !isEvent ? 'TITLE' : 'Title'}
            </AppText>
            {carryCount > 0 ? (
              <Badge
                label={`×${carryCount}`}
                color={p.warning}
                background={p.warningSoft}
                icon="return-down-forward"
              />
            ) : null}
          </View>
          <Input
            testID="input-title"
            value={v.title}
            onChangeText={(title) => set({ title })}
            placeholder={isEvent ? 'Enter event title...' : 'Enter task title...'}
            autoFocus={!editing}
            maxLength={200}
          />
          {error && /title/i.test(error) ? (
            <AppText variant="caption" color={p.error}>
              {error}
            </AppText>
          ) : null}
        </View>

        {isEvent ? (
          <>
            <View style={{ gap: spacing.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <AppText variant="label" muted>
                  Date & Time
                </AppText>
                <View testID="toggle-all-day" style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
                  <AppText variant="label">All-day</AppText>
                  <Switch
                    value={v.allDay}
                    onValueChange={(allDay) => set({ allDay, ...(allDay ? { startTime: null, endTime: null } : {}) })}
                    trackColor={{ true: p.primary, false: p.border }}
                    thumbColor={p.onPrimary}
                  />
                </View>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <AppText variant="caption" muted style={{ width: 44 }}>
                  Starts
                </AppText>
                <Chip testID="input-date" icon="calendar-outline" label={dayChipLabel(v.date, today)} selected onPress={() => setPicker('date')} />
                {!v.allDay ? (
                  <Chip
                    testID="input-start"
                    icon="time-outline"
                    label={v.startTime ? formatTime(v.startTime) : 'Time'}
                    selected={!!v.startTime}
                    onPress={() => setPicker('start')}
                  />
                ) : null}
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <AppText variant="caption" muted style={{ width: 44 }}>
                  Ends
                </AppText>
                <Chip
                  testID="input-end-date"
                  icon="calendar-outline"
                  label={dayChipLabel(v.endDate ?? v.date, today)}
                  selected
                  onPress={() => setPicker('endDate')}
                />
                {!v.allDay ? (
                  <Chip
                    testID="input-end"
                    icon="time-outline"
                    label={v.endTime ? formatTime(v.endTime) : 'Time'}
                    selected={!!v.endTime}
                    onPress={() => setPicker('end')}
                  />
                ) : null}
              </View>
            </View>

            <Field label="Reminder" hint={settings.notificationsEnabled ? undefined : 'Notifications are turned off in Settings.'}>
              <ReminderChips
                selected={startReminderOffsets({
                  reminderOffsetMinutes: v.reminderOffsetMinutes,
                  reminderOffsets: v.reminderOffsets ?? null,
                })}
                kind="start"
                addTestID="input-reminder"
                presetLabel={
                  startReminderOffsets({
                    reminderOffsetMinutes: v.reminderOffsetMinutes,
                    reminderOffsets: v.reminderOffsets ?? null,
                  }).includes(0)
                    ? undefined
                    : 'At start time'
                }
                onOpen={() => setPicker('reminder')}
                onPreset={() => {
                  const cur = startReminderOffsets({
                    reminderOffsetMinutes: v.reminderOffsetMinutes,
                    reminderOffsets: v.reminderOffsets ?? null,
                  });
                  set(normalizeStartReminders([...cur, 0], null));
                }}
                onRemove={(minutes) => {
                  const cur = startReminderOffsets({
                    reminderOffsetMinutes: v.reminderOffsetMinutes,
                    reminderOffsets: v.reminderOffsets ?? null,
                  });
                  set(normalizeStartReminders(cur.filter((m) => m !== minutes), null));
                }}
              />
            </Field>

            <View style={{ flexDirection: 'row', gap: spacing.md }}>
              <View style={{ flex: 1 }}>
                <Field label="Repeat:">
                  <RecurrenceEditor
                    value={v.recurrence}
                    startDate={v.date}
                    today={today}
                    onChange={(recurrence) => set({ recurrence })}
                    disabled={occurrenceOnly}
                    compact={!!embedded}
                  />
                </Field>
              </View>
              <View style={{ flex: 1, opacity: occurrenceOnly ? 0.5 : 1 }} pointerEvents={occurrenceOnly ? 'none' : 'auto'}>
                <Field label="Category:">
                  <SelectButton
                    testID="input-category"
                    icon="pricetag-outline"
                    swatch={category?.color}
                    chevron
                    placeholder="Category"
                    value={category?.name ?? null}
                    onPress={() => setPicker('category')}
                    onClear={embedded ? undefined : () => set({ categoryId: null })}
                  />
                  {embedded ? null : (
                    <Pressable
                      testID="add-category"
                      onPress={() => setMakingCategory(true)}
                      style={{ marginTop: spacing.xs }}>
                      <AppText color={p.primary}>+ New Category</AppText>
                    </Pressable>
                  )}
                </Field>
              </View>
            </View>

            <Field label="Attendees (optional)">
              <View style={[styles.iconField, { borderColor: p.border }]}>
                <Icon name="people-outline" size={18} color={p.textSecondary} />
                <Input
                  testID="input-attendees"
                  value={v.attendees ?? ''}
                  onChangeText={(attendees) => set({ attendees: attendees.length ? attendees : null })}
                  placeholder="Add attendees or email..."
                  style={styles.iconFieldInput}
                />
              </View>
            </Field>

            <Field label="Location (optional)">
              <View style={[styles.iconField, { borderColor: p.border }]}>
                <Icon name="location-outline" size={18} color={p.textSecondary} />
                <Input
                  testID="input-location"
                  value={v.location ?? ''}
                  onChangeText={(location) => set({ location })}
                  placeholder="Add location or meeting link..."
                  style={styles.iconFieldInput}
                />
              </View>
            </Field>
          </>
        ) : (
          <>
            <Field label={editing ? 'DUE DATE & REMINDER' : 'Due Date'}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm }}>
                <Chip
                  testID="input-deadline-date"
                  icon="calendar-outline"
                  label={deadlineDate ? dayChipLabel(deadlineDate, today) : 'Date'}
                  selected={!!deadlineDate}
                  onPress={() => setPicker('deadlineDate')}
                />
                <Chip
                  testID="input-deadline-time"
                  icon={editing ? 'time-outline' : 'notifications-outline'}
                  label={deadlineTime ? formatTime(deadlineTime) : 'Time'}
                  selected={!!deadlineTime}
                  onPress={() => setPicker('deadlineTime')}
                />
                {deadlineDate ? (
                  <Pressable
                    testID="clear-deadline"
                    accessibilityRole="button"
                    accessibilityLabel="Clear due date"
                    onPress={() =>
                      set({
                        deadlineAt: null,
                        deadlineReminderOffsetMinutes: null,
                        reminderModes: stripDeadlineModes(v.reminderModes),
                      })
                    }
                    hitSlop={6}>
                    <AppText color={p.textSecondary}>×</AppText>
                  </Pressable>
                ) : null}
              </View>
              {editing ? null : (
                <AppText variant="label" muted style={{ marginTop: spacing.sm, marginBottom: spacing.xs }}>
                  Reminder
                </AppText>
              )}
              <ReminderChips
                selected={deadlineReminderOffsets({
                  deadlineReminderOffsetMinutes: v.deadlineReminderOffsetMinutes,
                  reminderModes: v.reminderModes ?? null,
                })}
                kind="deadline"
                addTestID="input-deadline-reminder"
                presetLabel={v.deadlineReminderOffsetMinutes === 0 ? undefined : 'At due time'}
                onOpen={() => setPicker('deadlineReminder')}
                onPreset={() =>
                  set({
                    deadlineReminderOffsetMinutes: 0,
                    reminderModes: { ...(stripDeadlineModes(v.reminderModes) ?? {}), 'dl:0': 'push', deadline: 'push' },
                  })
                }
                onRemove={(minutes) => {
                  const left = deadlineReminderOffsets({
                    deadlineReminderOffsetMinutes: v.deadlineReminderOffsetMinutes,
                    reminderModes: v.reminderModes ?? null,
                  }).filter((m) => m !== minutes);
                  const modes = { ...(stripDeadlineModes(v.reminderModes) ?? {}) };
                  for (const m of left) modes[`dl:${m}`] = v.reminderModes?.[`dl:${m}`] ?? 'push';
                  if (left.length) modes.deadline = modes[`dl:${left[0]}`] ?? 'push';
                  set({
                    deadlineReminderOffsetMinutes: left[0] ?? null,
                    reminderModes: Object.keys(modes).length ? modes : null,
                  });
                }}
              />
            </Field>

            <View style={{ flexDirection: 'row', gap: spacing.md, opacity: occurrenceOnly ? 0.5 : 1 }} pointerEvents={occurrenceOnly ? 'none' : 'auto'}>
              <View style={{ flex: 1 }}>
                <Field label={editing ? 'FOLDER' : 'Folder:'}>
                  <FolderSelectDropdown
                    testID="input-folder"
                    folders={folders.data ?? []}
                    value={v.folderId ?? null}
                    includeArchivedId={v.folderId ?? null}
                    taskCounts={folderTaskCounts}
                    onAddNewFolder={() => setMakingFolder(true)}
                    onChange={(folderId) => {
                      if (!folderId) {
                        set({
                          folderId: null,
                          ...(inheriting ? { priorityExplicit: true, priority: 'low' } : {}),
                        });
                        return;
                      }
                      const nextFolder = folders.data?.find((f) => f.id === folderId);
                      if (!priorityTouched || inheriting) {
                        const named = nextFolder && isNamedPriority(nextFolder.priority) ? nextFolder.priority : null;
                        set({
                          folderId,
                          priorityExplicit: named !== null ? false : true,
                          priority: named ?? v.priority,
                        });
                        return;
                      }
                      set({ folderId });
                    }}
                  />
                </Field>
              </View>
              <View style={{ flex: 1 }}>
                <Field label={editing ? 'PRIORITY' : 'Priority:'}>
                  <PrioritySelectDropdown
                    testID="input-priority"
                    value={v.priority}
                    priorityExplicit={v.priorityExplicit !== false}
                    folderId={v.folderId ?? null}
                    folderPriority={folder && isNamedPriority(folder.priority) ? folder.priority : null}
                    compact
                    onChange={(next) => {
                      setPriorityTouched(true);
                      set(next);
                    }}
                  />
                </Field>
              </View>
            </View>

            <View style={{ opacity: occurrenceOnly ? 0.5 : 1 }} pointerEvents={occurrenceOnly ? 'none' : 'auto'}>
              <Field label={editing ? 'REPEAT' : 'Repeat:'}>
                <RecurrenceEditor
                  value={v.recurrence}
                  startDate={v.date}
                  today={today}
                  onChange={(recurrence) => set({ recurrence })}
                  disabled={occurrenceOnly}
                  compact={!!embedded}
                />
              </Field>
            </View>

            {editing && occurrenceId ? (
              <SubtaskEditor occurrenceId={occurrenceId} nodes={subtasks.data ?? []} testID="edit-subtasks" scrollRef={scrollRef} sheet={!!embedded} />
            ) : (
              <Field label="Subtasks">
                <View style={{ borderWidth: StyleSheet.hairlineWidth, borderColor: p.border, borderRadius: radius.lg, padding: spacing.sm, gap: spacing.sm, backgroundColor: p.surface }}>
                  <SubtaskWindow count={draftSubs.length} testID="draft-subtasks-window">
                  <View style={{ gap: spacing.sm }}>
                  {draftSubs.map((d) => {
                    const dayWord =
                      d.date === today ? 'Today' : d.date === addDaysKey(today, 1) ? 'Tomorrow' : formatDateKey(d.date, 'MMM d');
                    const when = d.time ? `${dayWord} • ${formatTime(d.time)}` : dayWord;
                    return (
                    <View
                      key={d.key}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                        minHeight: 44,
                        borderWidth: StyleSheet.hairlineWidth,
                        borderColor: p.border,
                        borderRadius: radius.md,
                        paddingHorizontal: spacing.sm,
                        backgroundColor: p.surface,
                      }}>
                      <DragGrip
                        label={d.title || 'subtask'}
                        onMove={(dir) =>
                          setDraftSubs((cur) => {
                            const i = cur.findIndex((x) => x.key === d.key);
                            const j = i + dir;
                            if (i < 0 || j < 0 || j >= cur.length) return cur;
                            const next = cur.slice();
                            const [row] = next.splice(i, 1);
                            next.splice(j, 0, row);
                            return next;
                          })
                        }
                      />
                      <Icon name="ellipse-outline" size={18} color={p.textSecondary} />
                      <Input
                        testID={`draft-sub-title-${d.key}`}
                        value={d.title}
                        onChangeText={(title) => setDraftSubs((cur) => cur.map((x) => (x.key === d.key ? { ...x, title } : x)))}
                        placeholder="Subtask title"
                        style={{ flex: 1, borderWidth: 0, minHeight: 36, paddingHorizontal: 0, backgroundColor: 'transparent' }}
                      />
                      <Pressable
                        testID={`draft-sub-when-${d.key}`}
                        accessibilityRole="button"
                        onPress={() => {
                          setDraftSubKey(d.key);
                          setPicker('draftSubDate');
                        }}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 4,
                          backgroundColor: p.primarySoft,
                          borderRadius: radius.pill,
                          paddingHorizontal: 8,
                          paddingVertical: 4,
                        }}>
                        <Icon name="calendar-outline" size={12} color={p.primary} />
                        <AppText variant="caption" color={p.primary} numberOfLines={1}>
                          {when}
                        </AppText>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Remove subtask"
                        hitSlop={6}
                        onPress={() => setDraftSubs((cur) => cur.filter((x) => x.key !== d.key))}>
                        <AppText color={p.textSecondary}>×</AppText>
                      </Pressable>
                    </View>
                    );
                  })}
                  </View>
                  </SubtaskWindow>
                  <Pressable
                    testID="add-draft-subtask"
                    accessibilityRole="button"
                    onPress={addDraftSubtask}
                    style={{
                      minHeight: 44,
                      justifyContent: 'center',
                      borderWidth: StyleSheet.hairlineWidth,
                      borderColor: p.border,
                      borderRadius: radius.md,
                      paddingHorizontal: spacing.md,
                      backgroundColor: p.surface,
                    }}>
                    <AppText color={p.text}>+ Add subtask</AppText>
                  </Pressable>
                </View>
              </Field>
            )}
          </>
        )}

        <Field label={editing && !isEvent ? 'NOTES' : 'Notes (optional)'}>
          <Input testID="input-notes" value={v.notes} onChangeText={(notes) => set({ notes })} placeholder="Add notes..." multiline />
        </Field>

        {error ? (
          <Card style={{ backgroundColor: p.errorSoft, borderColor: p.errorSoft }}>
            <AppText color={p.error} testID="form-error">
              {error}
            </AppText>
          </Card>
        ) : null}

        {embedded ? null : (
          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            <Button label="Cancel" tone="secondary" onPress={finish} style={{ flex: 1 }} testID="cancel-item" />
            <Button
              testID="save-item"
              label={editing ? 'Save' : 'Create'}
              onPress={save}
              loading={saving}
              disabled={!v.title.trim()}
              style={{ flex: 2 }}
            />
          </View>
        )}
      </ScrollView>

      <DatePickerModal
        visible={picker === 'date'}
        value={v.date}
        today={today}
        onChange={(date) => {
          const endDate = v.endDate && v.endDate < date ? date : v.endDate;
          set({ date, ...(endDate !== v.endDate ? { endDate } : {}) });
        }}
        onClose={() => setPicker(null)}
      />
      <DatePickerModal
        visible={picker === 'endDate'}
        value={v.endDate ?? v.date}
        today={today}
        title="Ends"
        onChange={(endDate) => set({ endDate: endDate === v.date ? null : endDate })}
        onClose={() => setPicker(null)}
      />
      <TimePickerModal
        visible={picker === 'start'}
        value={v.startTime}
        title="Pick a time"
        onChange={(startTime) =>
          set({
            startTime,
            ...(!v.endDate && v.endTime && v.endTime <= startTime ? { endTime: null } : {}),
            ...(v.reminderOffsetMinutes === null && settings.defaultReminderOffsetMinutes !== null
              ? normalizeStartReminders([settings.defaultReminderOffsetMinutes], settings.defaultReminderOffsetMinutes)
              : {}),
          })
        }
        onClose={() => setPicker(null)}
      />
      <TimePickerModal
        visible={picker === 'end'}
        value={v.endTime ?? v.startTime}
        title="Pick a time"
        onChange={(endTime) => set({ endTime, ...(v.startTime ? {} : { startTime: endTime }) })}
        onClose={() => setPicker(null)}
      />
      <DatePickerModal
        visible={picker === 'deadlineDate'}
        value={deadlineDate}
        today={today}
        title="Pick a date"
        onChange={(d) => set({ deadlineAt: combineDateTime(d, deadlineTime).toISOString() })}
        onClose={() => setPicker(null)}
      />
      <TimePickerModal
        visible={picker === 'deadlineTime'}
        value={deadlineTime}
        title="Pick a time"
        onChange={(t) => set({ deadlineAt: combineDateTime(deadlineDate ?? v.date, t).toISOString() })}
        onClose={() => setPicker(null)}
      />
      <DatePickerModal
        visible={picker === 'draftSubDate'}
        value={activeDraft?.date ?? today}
        today={today}
        title="Pick a date"
        onChange={(date) => {
          if (!draftSubKey) return;
          setDraftSubs((cur) => cur.map((x) => (x.key === draftSubKey ? { ...x, date } : x)));
          chainPicker('draftSubTime');
        }}
        onClose={closePicker}
      />
      <TimePickerModal
        visible={picker === 'draftSubTime'}
        value={activeDraft?.time ?? null}
        title="Pick a time"
        onChange={(time) => {
          if (!draftSubKey) return;
          setDraftSubs((cur) => cur.map((x) => (x.key === draftSubKey ? { ...x, time } : x)));
          setPicker(null);
          setDraftSubKey(null);
        }}
        onClose={() => {
          setPicker(null);
          setDraftSubKey(null);
        }}
      />
      <FolderForm
        visible={makingFolder}
        mode="quick"
        onClose={() => setMakingFolder(false)}
        onSaved={(created) => {
          folders.reload();
          folderCards.reload();
          if (!priorityTouched || inheriting) {
            const named = isNamedPriority(created.priority) ? created.priority : null;
            set({ folderId: created.id, priorityExplicit: named !== null ? false : true, priority: named ?? 'low' });
          } else {
            set({ folderId: created.id });
          }
        }}
      />
      <OptionsModal<string | null>
        visible={picker === 'category'}
        title="Select Category"
        value={v.categoryId}
        options={[{ value: null, label: 'No category' }, ...(categories.data ?? []).map((c) => ({ value: c.id, label: c.name, color: c.color }))]}
        onChange={(categoryId) => set({ categoryId })}
        onClose={() => setPicker(null)}
        confirmLabel="Done"
      />
      <ReminderAlertModal
        visible={picker === 'reminder'}
        title="Set Reminder"
        kind="start"
        multi
        value={v.reminderOffsetMinutes}
        values={startReminderOffsets({
          reminderOffsetMinutes: v.reminderOffsetMinutes,
          reminderOffsets: v.reminderOffsets ?? null,
        })}
        offsets={START_OFFSETS}
        defaultOnOffset={settings.defaultReminderOffsetMinutes ?? 10}
        onChange={(reminderOffsetMinutes) => set({ reminderOffsetMinutes })}
        onChangeValues={(offsets) => set(normalizeStartReminders(offsets, null))}
        modes={v.reminderModes}
        onChangeModes={(reminderModes) => set({ reminderModes })}
        onClose={() => setPicker(null)}
        testID="reminder-alert"
      />
      <ReminderAlertModal
        visible={picker === 'deadlineReminder'}
        title="Set Reminder"
        kind="deadline"
        multi
        value={v.deadlineReminderOffsetMinutes}
        values={deadlineReminderOffsets({
          deadlineReminderOffsetMinutes: v.deadlineReminderOffsetMinutes,
          reminderModes: v.reminderModes ?? null,
        })}
        offsets={DEADLINE_OFFSETS}
        defaultOnOffset={15}
        onChange={(deadlineReminderOffsetMinutes) => set({ deadlineReminderOffsetMinutes })}
        onChangeValues={(offsets) => set({ deadlineReminderOffsetMinutes: offsets[0] ?? null })}
        modes={v.reminderModes}
        onChangeModes={(reminderModes) => set({ reminderModes })}
        onClose={() => setPicker(null)}
        testID="deadline-reminder-alert"
      />
      {makingCategory ? (
        <CategoryQuickCreate
          name={newCategoryName}
          onName={setNewCategoryName}
          onCancel={() => {
            setMakingCategory(false);
            setNewCategoryName('');
          }}
          onCreate={async (color) => {
            const name = newCategoryName.trim();
            if (!name) return;
            try {
              const created = await services.categories.create(name, color);
              categories.reload();
              set({ categoryId: created.id });
              setMakingCategory(false);
              setNewCategoryName('');
              toast('Category added', 'success');
            } catch (e) {
              setError(errorMessage(e));
            }
          }}
        />
      ) : null}
    </KeyboardAvoidingView>
  );
}

function CategoryQuickCreate({
  name,
  onName,
  onCancel,
  onCreate,
}: {
  name: string;
  onName: (v: string) => void;
  onCancel: () => void;
  onCreate: (color: string) => void;
}) {
  const p = useTheme();
  const [color, setColor] = useState(CATEGORY_PALETTE[0] ?? '#5C59D4');
  return (
    <Modal transparent visible animationType="fade" onRequestClose={onCancel}>
      <View style={{ flex: 1, justifyContent: 'center', padding: spacing.xl, backgroundColor: p.overlay }}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} accessibilityRole="button" accessibilityLabel="Dismiss" />
        <View
          style={{
            backgroundColor: p.surface,
            borderRadius: radius.xl,
            padding: spacing.xl,
            gap: spacing.md,
            maxWidth: 400,
            width: '100%',
            alignSelf: 'center',
            zIndex: 2,
          }}
          testID="category-quick-create">
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <AppText variant="title">New Category</AppText>
            <Pressable onPress={onCancel} hitSlop={8} accessibilityRole="button" accessibilityLabel="Close">
              <Icon name="close" size={22} color={p.textSecondary} />
            </Pressable>
          </View>
          <Field label="Category name">
            <Input testID="new-category-name" value={name} onChangeText={onName} placeholder="e.g., Fitness, Study..." autoFocus />
          </Field>
          <Field label="Color">
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              {CATEGORY_PALETTE.slice(0, 6).map((c) => (
                <Pressable
                  key={c}
                  testID={`new-category-color-${c}`}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: color === c }}
                  onPress={() => setColor(c)}
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 18,
                    backgroundColor: c,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderWidth: color === c ? 2 : 0,
                    borderColor: p.text,
                  }}>
                  {color === c ? <Icon name="checkmark" size={18} color="#fff" /> : null}
                </Pressable>
              ))}
            </View>
          </Field>
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm }}>
            <Button label="Cancel" tone="ghost" compact onPress={onCancel} />
            <Button label="Create" compact onPress={() => onCreate(color)} testID="new-category-save" />
          </View>
        </View>
      </View>
    </Modal>
  );
}

function ReminderChips({
  selected,
  kind,
  onOpen,
  onRemove,
  onPreset,
  presetLabel,
  addTestID,
}: {
  selected: number[];
  kind: 'start' | 'deadline';
  onOpen: () => void;
  onRemove: (minutes: number) => void;
  onPreset?: () => void;
  presetLabel?: string;
  addTestID: string;
}) {
  const p = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'center' }}>
      {selected.map((m) => (
        <View key={`${kind}-${m}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
          <Chip label={describeOffset(m, kind)} selected icon="notifications-outline" onPress={onOpen} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Remove ${describeOffset(m, kind)}`}
            onPress={() => onRemove(m)}
            hitSlop={6}
            testID={`clear-reminder-${m}`}>
            <AppText color={p.textSecondary}>×</AppText>
          </Pressable>
        </View>
      ))}
      {presetLabel && onPreset ? <Chip label={presetLabel} onPress={onPreset} /> : null}
      <Chip testID={addTestID} label="+ Add reminder" onPress={onOpen} />
    </View>
  );
}

const styles = StyleSheet.create({
  iconField: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    paddingLeft: spacing.md,
  },
  iconFieldInput: { flex: 1, borderWidth: 0, paddingHorizontal: 0 },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
