import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatDateKey, fromDateKey, isoWeekday } from '@/domain/dates';
import type { DateKey, Frequency } from '@/domain/models';
import { describeRule } from '@/domain/recurrence';
import type { RecurrenceInput } from '@/domain/services/taskService';
import { DatePickerModal } from '@/ui/components/Pickers';
import { useSheetLift } from '@/ui/components/sheetLift';
import { AppText, Button, Icon, Input } from '@/ui/components/primitives';
import { useTheme } from '@/ui/hooks';
import { radius, spacing } from '@/ui/theme';

const DAY_LETTERS = [
  { d: 7, label: 'S' },
  { d: 1, label: 'M' },
  { d: 2, label: 'T' },
  { d: 3, label: 'W' },
  { d: 4, label: 'T' },
  { d: 5, label: 'F' },
  { d: 6, label: 'S' },
];

const UNITS: { value: Frequency; label: string }[] = [
  { value: 'daily', label: 'day' },
  { value: 'weekly', label: 'week' },
  { value: 'monthly', label: 'month' },
  { value: 'yearly', label: 'year' },
];

type EndMode = 'never' | 'on' | 'after';

function endModeOf(v: RecurrenceInput): EndMode {
  if (v.endCount != null) return 'after';
  if (v.endDate) return 'on';
  return 'never';
}

/**
 * Custom Recurrence sheet (custom_recurrence.jpeg): Cancel ← / Done header,
 * interval stepper + unit, circular day chips, Ends radios, summary banner.
 */
export function CustomRecurrenceSheet({
  visible,
  value,
  startDate,
  today,
  onChange,
  onClose,
}: {
  visible: boolean;
  value: RecurrenceInput;
  startDate: DateKey;
  today: DateKey;
  onChange: (v: RecurrenceInput) => void;
  onClose: () => void;
}) {
  const p = useTheme();
  const insets = useSafeAreaInsets();
  const { lifted, setLifted, panHandlers } = useSheetLift();
  const [draft, setDraft] = useState(value);
  const [unitOpen, setUnitOpen] = useState(false);
  const [endPicker, setEndPicker] = useState(false);

  useEffect(() => {
    if (visible) setDraft(value);
  }, [visible, value]);

  if (!visible) return null;

  const mode = endModeOf(draft);
  const days = draft.byWeekday ?? (draft.frequency === 'weekly' ? [isoWeekday(startDate)] : []);
  const unitLabel = UNITS.find((u) => u.value === draft.frequency)?.label ?? 'week';
  const summaryRule = {
    ...draft,
    startDate,
    byWeekday: draft.frequency === 'weekly' ? days : draft.byWeekday,
  };

  function toggleDay(d: number) {
    const set = new Set(days);
    if (set.has(d)) set.delete(d);
    else set.add(d);
    setDraft({ ...draft, byWeekday: [...set].sort() });
  }

  function setEnd(next: EndMode) {
    if (next === 'never') setDraft({ ...draft, endDate: null, endCount: null });
    else if (next === 'on') {
      setDraft({ ...draft, endCount: null, endDate: draft.endDate ?? startDate });
      setEndPicker(true);
    } else setDraft({ ...draft, endDate: null, endCount: draft.endCount && draft.endCount > 0 ? draft.endCount : 12 });
  }

  function commit() {
    onChange({
      ...draft,
      byWeekday: draft.frequency === 'weekly' ? (days.length ? days : [isoWeekday(startDate)]) : null,
      byMonthday: draft.frequency === 'monthly' ? (draft.byMonthday ?? fromDateKey(startDate).getDate()) : null,
    });
    onClose();
  }

  return (
    <Modal transparent visible animationType="slide" onRequestClose={onClose}>
      <View style={[styles.backdrop, { backgroundColor: p.overlay }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel="Dismiss" />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: p.surface,
              borderColor: p.border,
              paddingBottom: Math.max(insets.bottom, 20) + 12,
              maxHeight: lifted ? '98%' : '92%',
            },
          ]}
          testID="custom-recurrence-sheet">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={lifted ? 'Shrink sheet' : 'Drag sheet up'}
            onPress={() => setLifted((v) => !v)}
            hitSlop={8}
            style={{ alignItems: 'center' }}
            {...panHandlers}>
            <View style={[styles.handle, { backgroundColor: p.border }]} />
          </Pressable>
          <View style={styles.header}>
            <Pressable
              testID="custom-recurrence-cancel"
              accessibilityRole="button"
              onPress={onClose}
              style={styles.cancelBtn}
              hitSlop={6}>
              <Icon name="chevron-back" size={22} color={p.text} />
              <AppText>Cancel</AppText>
            </Pressable>
            <AppText variant="title" style={{ flex: 1, textAlign: 'center' }}>
              Custom Recurrence
            </AppText>
            <Button testID="custom-recurrence-done" label="Done" compact onPress={commit} />
          </View>

          <View style={styles.body}>
            <AppText variant="caption" muted>
              Repeat every
            </AppText>
            <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
              <View style={[styles.stepper, { borderColor: p.border }]}>
                <Input
                  testID="custom-recurrence-interval"
                  keyboardType="number-pad"
                  value={String(draft.interval)}
                  onChangeText={(t) => {
                    const n = Number(t.replace(/\D/g, ''));
                    setDraft({ ...draft, interval: Number.isFinite(n) && n > 0 ? Math.min(n, 365) : 1 });
                  }}
                  style={{ width: 48, textAlign: 'center', borderWidth: 0 }}
                />
                <View>
                  <Pressable
                    accessibilityLabel="Increase"
                    onPress={() => setDraft({ ...draft, interval: Math.min(365, draft.interval + 1) })}
                    hitSlop={4}>
                    <Icon name="chevron-up" size={16} color={p.textSecondary} />
                  </Pressable>
                  <Pressable
                    accessibilityLabel="Decrease"
                    onPress={() => setDraft({ ...draft, interval: Math.max(1, draft.interval - 1) })}
                    hitSlop={4}>
                    <Icon name="chevron-down" size={16} color={p.textSecondary} />
                  </Pressable>
                </View>
              </View>
              <Pressable
                testID="custom-recurrence-unit"
                accessibilityRole="button"
                onPress={() => setUnitOpen((v) => !v)}
                style={[styles.unitBtn, { borderColor: p.border, backgroundColor: p.surface }]}>
                <AppText style={{ flex: 1 }}>{unitLabel}</AppText>
                <Icon name="chevron-down" size={16} color={p.textSecondary} />
              </Pressable>
            </View>
            {unitOpen ? (
              <View style={[styles.unitMenu, { backgroundColor: p.surface, borderColor: p.border }]}>
                {UNITS.map((u) => (
                  <Pressable
                    key={u.value}
                    testID={`custom-recurrence-unit-${u.value}`}
                    onPress={() => {
                      setDraft({
                        ...draft,
                        frequency: u.value,
                        byWeekday: u.value === 'weekly' ? (draft.byWeekday ?? [isoWeekday(startDate)]) : null,
                        byMonthday: u.value === 'monthly' ? fromDateKey(startDate).getDate() : null,
                      });
                      setUnitOpen(false);
                    }}
                    style={[styles.unitRow, draft.frequency === u.value && { backgroundColor: p.primarySoft }]}>
                    <AppText color={draft.frequency === u.value ? p.primary : p.text}>{u.label}</AppText>
                  </Pressable>
                ))}
              </View>
            ) : null}

            {draft.frequency === 'weekly' ? (
              <>
                <AppText variant="caption" muted style={{ marginTop: spacing.md }}>
                  Repeat on
                </AppText>
                <View style={styles.dayRow}>
                  {DAY_LETTERS.map((x, i) => {
                    const on = days.includes(x.d);
                    return (
                      <Pressable
                        key={`${x.d}-${i}`}
                        testID={`custom-recurrence-day-${x.d}`}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: on }}
                        onPress={() => toggleDay(x.d)}
                        style={[
                          styles.dayCircle,
                          {
                            borderColor: on ? p.primary : p.border,
                            backgroundColor: on ? p.primary : p.surface,
                          },
                        ]}>
                        <AppText color={on ? '#fff' : p.text} style={{ fontWeight: '600' }}>
                          {x.label}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            ) : null}

            <AppText variant="caption" muted style={{ marginTop: spacing.md }}>
              Ends
            </AppText>
            <View style={[styles.endsCard, { borderColor: p.border }]}>
              {(['never', 'on', 'after'] as EndMode[]).map((m, i) => (
                <Pressable
                  key={m}
                  testID={`custom-recurrence-end-${m}`}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: mode === m }}
                  onPress={() => setEnd(m)}
                  style={[
                    styles.endRow,
                    i < 2 ? { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: p.border } : null,
                  ]}>
                  <View style={[styles.radio, { borderColor: mode === m ? p.primary : p.border }]}>
                    {mode === m ? <View style={[styles.radioDot, { backgroundColor: p.primary }]} /> : null}
                  </View>
                  <AppText style={{ width: 56 }}>{m === 'never' ? 'Never' : m === 'on' ? 'On' : 'After'}</AppText>
                  {m === 'on' ? (
                    <Pressable
                      testID="custom-recurrence-end-date"
                      onPress={() => {
                        setEnd('on');
                        setEndPicker(true);
                      }}
                      style={[styles.dateChip, { backgroundColor: p.surfaceVariant }]}>
                      <Icon name="calendar-outline" size={14} color={p.textSecondary} />
                      <AppText variant="caption">
                        {draft.endDate ? formatDateKey(draft.endDate, 'MMM d, yyyy') : 'Pick date'}
                      </AppText>
                    </Pressable>
                  ) : null}
                  {m === 'after' ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flex: 1 }}>
                      <Input
                        testID="custom-recurrence-end-count"
                        keyboardType="number-pad"
                        value={String(draft.endCount ?? 12)}
                        onChangeText={(t) => {
                          const n = Number(t.replace(/\D/g, ''));
                          setDraft({
                            ...draft,
                            endDate: null,
                            endCount: Number.isFinite(n) && n > 0 ? Math.min(n, 999) : 1,
                          });
                        }}
                        style={{ width: 56, textAlign: 'center' }}
                      />
                      <AppText muted variant="caption">
                        occurrences
                      </AppText>
                    </View>
                  ) : null}
                </Pressable>
              ))}
            </View>

            <View style={[styles.summary, { backgroundColor: p.primarySoft }]}>
              <Icon name="repeat" size={16} color={p.primary} />
              <AppText variant="caption" color={p.primary} style={{ flex: 1 }}>
                {describeRule(summaryRule as Parameters<typeof describeRule>[0])}
              </AppText>
            </View>
          </View>
        </View>
      </View>
      <DatePickerModal
        visible={endPicker}
        value={draft.endDate ?? null}
        today={startDate > today ? startDate : today}
        title="Repeat until"
        onChange={(d) => {
          setDraft({ ...draft, endDate: d, endCount: null });
          setEndPicker(false);
        }}
        onClose={() => setEndPicker(false)}
      />
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderTopWidth: StyleSheet.hairlineWidth,
    maxHeight: '92%',
  },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, marginTop: spacing.sm },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.sm, minHeight: 48, gap: spacing.xs },
  cancelBtn: { flexDirection: 'row', alignItems: 'center', gap: 2, minWidth: 88 },
  body: { paddingHorizontal: spacing.lg, paddingBottom: spacing.lg, gap: spacing.sm },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    paddingHorizontal: spacing.xs,
    minHeight: 44,
  },
  unitBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    minHeight: 44,
  },
  unitMenu: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  unitRow: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  dayRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 4 },
  dayCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  endsCard: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.lg, overflow: 'hidden' },
  endRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 52, paddingHorizontal: spacing.md },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  dateChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginTop: spacing.sm,
  },
});
