import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatDateKey, formatTime, fromDateKey, isoWeekday, todayKey } from '@/domain/dates';
import { isNamedPriority, type DateKey, type ItemKind, type Priority, type TimeOfDay } from '@/domain/models';
import { parseQuickAdd } from '@/domain/quickParse';
import { presetFor, WEEKDAYS, WEEKEND, type RecurrencePreset } from '@/domain/recurrence';
import type { RecurrenceInput } from '@/domain/services/taskService';
import { useAppStore, useServices, useSettings } from '@/state/appStore';
import { FolderForm } from '@/ui/components/FolderForm';
import { DatePickerModal, OptionsModal, TimePickerModal } from '@/ui/components/Pickers';
import { FolderSelectDropdown } from '@/ui/components/FolderSelectDropdown';
import { PrioritySelectDropdown } from '@/ui/components/PrioritySelectDropdown';
import { AppText, Badge, Button, Chip, Icon, Input, Segmented } from '@/ui/components/primitives';
import { errorMessage, useQuery, useTheme, useToast } from '@/ui/hooks';
import { goBackOrDashboard, useSafeAndroidBack } from '@/ui/navigation';
import { radius, spacing } from '@/ui/theme';

const REPEAT_PRESETS: { value: RecurrencePreset | 'none'; label: string }[] = [
  { value: 'none', label: 'Never' },
  { value: 'daily', label: 'Daily' },
  { value: 'weekdays', label: 'Weekdays' },
  { value: 'weekends', label: 'Weekends' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'yearly', label: 'Yearly' },
];

function recurrenceFromPreset(next: RecurrencePreset | 'none', startDate: DateKey, endDate: string | null): RecurrenceInput | null {
  const base = { interval: 1, byMonthday: null as number | null, endDate, endCount: null as number | null };
  switch (next) {
    case 'none':
      return null;
    case 'daily':
      return { ...base, frequency: 'daily', byWeekday: null };
    case 'weekdays':
      return { ...base, frequency: 'weekly', byWeekday: WEEKDAYS };
    case 'weekends':
      return { ...base, frequency: 'weekly', byWeekday: WEEKEND };
    case 'weekly':
      return { ...base, frequency: 'weekly', byWeekday: [isoWeekday(startDate)] };
    case 'monthly':
      return { ...base, frequency: 'monthly', byWeekday: null, byMonthday: fromDateKey(startDate).getDate() };
    case 'yearly':
      return { ...base, frequency: 'yearly', byWeekday: null };
    case 'custom':
      return { ...base, frequency: 'daily', interval: 2, byWeekday: null };
  }
}

export default function QuickAddScreen() {
  const params = useLocalSearchParams<{ date?: DateKey; kind?: ItemKind; folderId?: string }>();
  const p = useTheme();
  const insets = useSafeAreaInsets();
  const services = useServices();
  const settings = useSettings();
  const invalidate = useAppStore((s) => s.invalidate);
  const toast = useToast((s) => s.show);
  useSafeAndroidBack();
  const today = todayKey(services.clock);
  const categories = useQuery((s) => s.categories.list(), []);
  const folders = useQuery((s) => s.folders.list(), []);

  /** When opened from Tasks / Events / folder FAB, kind is locked and the Task/Event tab is hidden. */
  const lockedKind = params.kind === 'task' || params.kind === 'event' ? params.kind : null;
  const [kind, setKind] = useState<ItemKind>(lockedKind ?? 'task');
  const [text, setText] = useState('');
  const [date, setDate] = useState<DateKey | null>(null);
  const [time, setTime] = useState<TimeOfDay | null>(null);
  const [allDay, setAllDay] = useState(false);
  /** Explicit priority from the dropdown; null means inherit folder (or default medium). */
  const [priority, setPriority] = useState<Priority | null>(null);
  const [folderId, setFolderId] = useState<string | null>(typeof params.folderId === 'string' ? params.folderId : null);
  const [recurrence, setRecurrence] = useState<RecurrenceInput | null>(null);
  const [picker, setPicker] = useState<null | 'date' | 'time' | 'repeat'>(null);
  const [makingFolder, setMakingFolder] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parsed = useMemo(() => parseQuickAdd(text, today), [text, today]);
  const effectiveDate = date ?? parsed.date ?? params.date ?? today;
  const effectiveTime = allDay ? null : (time ?? parsed.time);
  const nlPriority = parsed.priority;
  const chosenPriority = priority ?? nlPriority;
  const selectedFolder = folders.data?.find((f) => f.id === folderId) ?? null;
  const namedFolderPriority = selectedFolder && isNamedPriority(selectedFolder.priority) ? selectedFolder.priority : null;
  const inheriting = namedFolderPriority !== null && chosenPriority == null;
  const effectivePriority: Priority = chosenPriority ?? namedFolderPriority ?? 'medium';
  const category = parsed.categoryName
    ? (categories.data?.find((c) => c.name.toLowerCase() === parsed.categoryName!.toLowerCase()) ?? null)
    : null;
  const title = parsed.title || text.trim();
  const repeatPreset: RecurrencePreset | 'none' = recurrence ? presetFor(recurrence) : 'none';
  const repeatLabel = REPEAT_PRESETS.find((o) => o.value === repeatPreset)?.label ?? 'Never';

  const whenLabel = (() => {
    const parts: string[] = [];
    if (effectiveDate === today) parts.push('Today');
    else parts.push(formatDateKey(effectiveDate, 'EEE, MMM d'));
    if (allDay) parts.push('All day');
    else if (effectiveTime) parts.push(formatTime(effectiveTime));
    return parts.join(' · ');
  })();

  async function add() {
    if (!title) return;
    setSaving(true);
    setError(null);
    try {
      const reminderOffsetMinutes = effectiveTime ? settings.defaultReminderOffsetMinutes : null;
      if (reminderOffsetMinutes !== null && settings.notificationsEnabled) {
        const perm = await services.reminders.permission();
        if (perm !== 'granted' && perm !== 'unsupported') {
          const next = await services.reminders.requestPermission();
          if (next === 'denied') toast('Item saved, but notification permission is blocked.', 'error');
        }
      }
      await services.tasks.create({
        kind,
        title,
        notes: '',
        categoryId: category?.id ?? null,
        folderId,
        priority: effectivePriority,
        priorityExplicit: !inheriting,
        date: effectiveDate,
        allDay,
        startTime: effectiveTime,
        endTime: null,
        deadlineAt: null,
        // Timed items (task or event) get the Settings default reminder offset so alarms schedule immediately.
        reminderOffsetMinutes,
        deadlineReminderOffsetMinutes: null,
        reminderOffsets: reminderOffsetMinutes !== null ? [reminderOffsetMinutes] : null,
        location: null,
        attendees: null,
        recurrence,
      });
      invalidate();
      toast(`${kind === 'event' ? 'Event' : 'Task'} added for ${effectiveDate === today ? 'today' : formatDateKey(effectiveDate, 'EEE, MMM d')}`, 'success');
      goBackOrDashboard();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  function moreOptions() {
    router.replace({ pathname: '/item/edit', params: { kind, date: effectiveDate, title, ...(folderId ? { folderId } : {}) } });
  }

  function onFolderChange(nextId: string | null) {
    setFolderId(nextId);
  }

  function onAllDayChange(next: boolean) {
    setAllDay(next);
    if (next) setTime(null);
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <Pressable style={[styles.backdrop, { backgroundColor: p.overlay }]} onPress={goBackOrDashboard} accessibilityLabel="Close quick add" />
      <View style={[styles.sheet, { backgroundColor: p.surface, paddingBottom: insets.bottom + spacing.lg }]}>
        <View style={[styles.grabber, { backgroundColor: p.border }]} />
        {lockedKind ? null : (
          <Segmented<ItemKind>
            value={kind}
            onChange={setKind}
            options={[
              { value: 'task', label: 'Task' },
              { value: 'event', label: 'Event' },
            ]}
          />
        )}
        <Input
          testID="quick-title"
          autoFocus
          value={text}
          onChangeText={setText}
          placeholder={kind === 'event' ? 'Add Event here' : 'Add task here'}
          returnKeyType="done"
          onSubmitEditing={add}
        />
        {parsed.matched.length ? (
          <View style={styles.wrap}>
            {parsed.matched.map((m) => (
              <Badge key={m} label={m} color={p.primary} background={p.primarySoft} icon="sparkles" />
            ))}
            {parsed.categoryName && !category ? <Badge label={`No category "${parsed.categoryName}"`} color={p.warning} background={p.warningSoft} /> : null}
          </View>
        ) : null}
        <View style={styles.wrap}>
          <Chip
            testID="quick-when"
            label={whenLabel}
            icon="calendar-outline"
            selected
            onPress={() => setPicker('date')}
          />
          {category ? <Chip label={category.name} color={category.color} selected /> : null}
        </View>

        <View style={styles.iconRow} testID="quick-folder-priority">
          <FolderSelectDropdown
            testID="quick-folder"
            iconOnly
            folders={folders.data ?? []}
            value={folderId}
            onChange={onFolderChange}
            onAddNewFolder={() => setMakingFolder(true)}
          />
          {kind === 'task' ? (
            <PrioritySelectDropdown
              testID="quick-priority"
              iconOnly
              compact
              value={effectivePriority}
              priorityExplicit={!inheriting}
              folderId={folderId}
              folderPriority={namedFolderPriority}
              onChange={({ priority: next }) => setPriority(next)}
            />
          ) : null}
          <Pressable
            testID="quick-repeat"
            accessibilityRole="button"
            accessibilityLabel={recurrence ? `Repeat: ${repeatLabel}` : 'Repeat: Never'}
            onPress={() => setPicker('repeat')}
            style={[styles.iconBtn, { backgroundColor: p.surface, borderColor: p.border }]}>
            <Icon name="repeat" size={18} color={recurrence ? p.primary : p.textSecondary} />
          </Pressable>
        </View>

        {error ? <AppText color={p.error}>{error}</AppText> : null}
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <Button label="More options" tone="secondary" icon="options-outline" onPress={moreOptions} style={{ flex: 1 }} />
          <Button testID="quick-save" label="Add" icon="add" onPress={add} loading={saving} disabled={!title} style={{ flex: 1 }} />
        </View>
      </View>
      <FolderForm
        visible={makingFolder}
        onClose={() => setMakingFolder(false)}
        onSaved={(created) => {
          folders.reload();
          setFolderId(created.id);
          setPriority(null);
        }}
      />
      <DatePickerModal
        visible={picker === 'date'}
        value={effectiveDate}
        today={today}
        title="When"
        allDay={allDay}
        onAllDayChange={onAllDayChange}
        timeLabel={effectiveTime ? formatTime(effectiveTime) : 'Time'}
        onTimePress={() => setPicker('time')}
        onChange={(d) => setDate(d)}
        onClose={() => setPicker(null)}
      />
      <TimePickerModal
        visible={picker === 'time'}
        value={effectiveTime}
        onChange={(t) => {
          setAllDay(false);
          setTime(t);
          setPicker('date');
        }}
        onClose={() => setPicker('date')}
      />
      <OptionsModal<RecurrencePreset | 'none'>
        visible={picker === 'repeat'}
        title="Repeat"
        value={repeatPreset === 'custom' ? 'daily' : repeatPreset}
        options={REPEAT_PRESETS}
        onChange={(next) => setRecurrence(recurrenceFromPreset(next, effectiveDate, recurrence?.endDate ?? null))}
        onClose={() => setPicker(null)}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1 },
  sheet: { borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: spacing.lg, gap: spacing.md, width: '100%', maxWidth: 640, alignSelf: 'center' },
  grabber: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  iconRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  iconBtn: {
    width: 48,
    height: 48,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
