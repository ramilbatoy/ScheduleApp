import { useState } from 'react';
import { View } from 'react-native';

import { formatDateKey, fromDateKey, isoWeekday } from '@/domain/dates';
import type { DateKey, Frequency } from '@/domain/models';
import { presetFor, type RecurrencePreset } from '@/domain/recurrence';
import type { RecurrenceInput } from '@/domain/services/taskService';

import { useTheme } from '../hooks';
import { spacing } from '../theme';
import { DatePickerModal, OptionsModal } from './Pickers';
import { AppText, Chip, Field, Input, SelectButton } from './primitives';

/** Primary Repeat sheet labels (repeat-pop.jpeg). */
const PRESETS: { value: RecurrencePreset | 'none' | 'biweekly'; label: string }[] = [
  { value: 'none', label: 'Does not repeat' },
  { value: 'daily', label: 'Every day' },
  { value: 'weekly', label: 'Every week' },
  { value: 'biweekly', label: 'Every 2 weeks' },
  { value: 'monthly', label: 'Every month' },
  { value: 'yearly', label: 'Every year' },
  { value: 'custom', label: 'Custom…' },
];

const DAY_LABELS = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const UNITS: { value: Frequency; label: string }[] = [
  { value: 'daily', label: 'Days' },
  { value: 'weekly', label: 'Weeks' },
  { value: 'monthly', label: 'Months' },
  { value: 'yearly', label: 'Years' },
];

type EndMode = 'never' | 'on' | 'after';

function endModeOf(value: RecurrenceInput): EndMode {
  if (value.endCount != null) return 'after';
  if (value.endDate) return 'on';
  return 'never';
}

function endLabel(value: RecurrenceInput): string | null {
  if (value.endCount != null) return `After ${value.endCount} time${value.endCount === 1 ? '' : 's'}`;
  if (value.endDate) return `On ${formatDateKey(value.endDate, 'EEE, MMM d, yyyy')}`;
  return null;
}

export function RecurrenceEditor({
  value,
  startDate,
  today,
  onChange,
  disabled,
}: {
  value: RecurrenceInput | null;
  startDate: DateKey;
  today: DateKey;
  onChange: (v: RecurrenceInput | null) => void;
  disabled?: boolean;
}) {
  const p = useTheme();
  const [endPicker, setEndPicker] = useState(false);
  const [presetOpen, setPresetOpen] = useState(false);
  const preset: RecurrencePreset | 'none' = value ? presetFor(value) : 'none';
  const biweekly = !!value && value.frequency === 'weekly' && value.interval === 2;
  const [customOpen, setCustomOpen] = useState(preset === 'custom' && !biweekly);
  const shown: RecurrencePreset | 'none' | 'biweekly' = customOpen && value
    ? 'custom'
    : biweekly
      ? 'biweekly'
      : preset === 'weekdays' || preset === 'weekends'
        ? 'custom'
        : preset;
  const presetLabel = PRESETS.find((o) => o.value === shown)?.label ?? (value ? 'Custom…' : 'Does not repeat');
  const mode = value ? endModeOf(value) : 'never';

  function withEnds(partial: Partial<RecurrenceInput>): RecurrenceInput {
    const base = value ?? {
      frequency: 'daily' as const,
      interval: 1,
      byWeekday: null,
      byMonthday: null,
      endDate: null,
      endCount: null,
    };
    return { ...base, ...partial };
  }

  function choose(next: RecurrencePreset | 'none' | 'biweekly') {
    setCustomOpen(next === 'custom');
    const endDate = value?.endDate ?? null;
    const endCount = value?.endCount ?? null;
    const base = { interval: 1, byMonthday: null as number | null, endDate, endCount };
    switch (next) {
      case 'none':
        return onChange(null);
      case 'daily':
        return onChange({ ...base, frequency: 'daily', byWeekday: null });
      case 'weekly':
        return onChange({ ...base, frequency: 'weekly', byWeekday: [isoWeekday(startDate)] });
      case 'biweekly':
        return onChange({ ...base, frequency: 'weekly', interval: 2, byWeekday: [isoWeekday(startDate)] });
      case 'monthly':
        return onChange({ ...base, frequency: 'monthly', byWeekday: null, byMonthday: fromDateKey(startDate).getDate() });
      case 'yearly':
        return onChange({ ...base, frequency: 'yearly', byWeekday: null });
      case 'custom':
        return onChange({
          ...base,
          frequency: value?.frequency ?? 'weekly',
          interval: value && value.interval > 1 ? value.interval : 1,
          byWeekday: value?.byWeekday ?? [isoWeekday(startDate)],
          byMonthday: value?.byMonthday ?? null,
        });
      default:
        return;
    }
  }

  function toggleDay(d: number) {
    if (!value) return;
    const days = new Set(value.byWeekday ?? [isoWeekday(startDate)]);
    if (days.has(d)) days.delete(d);
    else days.add(d);
    onChange({ ...value, byWeekday: [...days].sort() });
  }

  function setEndMode(next: EndMode) {
    if (!value) return;
    if (next === 'never') onChange({ ...value, endDate: null, endCount: null });
    else if (next === 'on') {
      onChange({ ...value, endCount: null, endDate: value.endDate ?? startDate });
      setEndPicker(true);
    } else onChange({ ...value, endDate: null, endCount: value.endCount && value.endCount > 0 ? value.endCount : 10 });
  }

  return (
    <View style={{ gap: spacing.md, opacity: disabled ? 0.5 : 1 }} pointerEvents={disabled ? 'none' : 'auto'}>
      <SelectButton
        testID="repeat-preset"
        icon="repeat"
        placeholder="Never"
        value={presetLabel}
        onPress={() => setPresetOpen(true)}
      />
      <OptionsModal<RecurrencePreset | 'none' | 'biweekly'>
        visible={presetOpen}
        title="Repeat"
        value={shown}
        options={PRESETS}
        onChange={choose}
        onClose={() => setPresetOpen(false)}
        confirmLabel="Done"
      />
      {value && shown === 'custom' ? (
        <View style={{ gap: spacing.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <AppText>Every</AppText>
            <Input
              testID="repeat-interval"
              keyboardType="number-pad"
              value={String(value.interval)}
              onChangeText={(t) => {
                const n = Number(t.replace(/\D/g, ''));
                onChange({ ...value, interval: Number.isFinite(n) && n > 0 ? Math.min(n, 365) : 1 });
              }}
              style={{ width: 64, textAlign: 'center' }}
            />
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {UNITS.map((u) => (
              <Chip
                key={u.value}
                label={u.label}
                selected={value.frequency === u.value}
                onPress={() =>
                  onChange({
                    ...value,
                    frequency: u.value,
                    byWeekday: u.value === 'weekly' ? (value.byWeekday ?? [isoWeekday(startDate)]) : null,
                    byMonthday: u.value === 'monthly' ? fromDateKey(startDate).getDate() : null,
                  })
                }
              />
            ))}
          </View>
        </View>
      ) : null}
      {value && value.frequency === 'weekly' && (shown === 'weekly' || shown === 'custom') ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {[1, 2, 3, 4, 5, 6, 7].map((d) => (
            <Chip key={d} testID={`weekday-${d}`} label={DAY_LABELS[d]} selected={(value.byWeekday ?? [isoWeekday(startDate)]).includes(d)} onPress={() => toggleDay(d)} />
          ))}
        </View>
      ) : null}
      {value ? (
        <Field label="Ends" hint="Never, on a date, or after a fixed number of occurrences.">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.sm }}>
            <Chip testID="repeat-end-never" label="Never" selected={mode === 'never'} onPress={() => setEndMode('never')} />
            <Chip testID="repeat-end-on" label="On date" selected={mode === 'on'} onPress={() => setEndMode('on')} />
            <Chip testID="repeat-end-after" label="After N" selected={mode === 'after'} onPress={() => setEndMode('after')} />
          </View>
          {mode === 'on' ? (
            <SelectButton
              testID="repeat-end"
              icon="flag-outline"
              placeholder="Pick a date"
              value={endLabel(value)}
              onPress={() => setEndPicker(true)}
              onClear={() => onChange({ ...value, endDate: null, endCount: null })}
            />
          ) : null}
          {mode === 'after' ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <AppText>After</AppText>
              <Input
                testID="repeat-end-count"
                keyboardType="number-pad"
                value={String(value.endCount ?? 10)}
                onChangeText={(t) => {
                  const n = Number(t.replace(/\D/g, ''));
                  onChange(withEnds({ endDate: null, endCount: Number.isFinite(n) && n > 0 ? Math.min(n, 999) : 1 }));
                }}
                style={{ width: 72, textAlign: 'center' }}
              />
              <AppText color={p.textSecondary}>occurrences</AppText>
            </View>
          ) : null}
        </Field>
      ) : null}
      <DatePickerModal
        visible={endPicker}
        value={value?.endDate ?? null}
        today={startDate > today ? startDate : today}
        title="Repeat until"
        onChange={(d) => value && onChange({ ...value, endDate: d, endCount: null })}
        onClose={() => setEndPicker(false)}
      />
      {disabled ? (
        <AppText variant="caption" color={p.textSecondary}>
          Repeat settings apply to the whole series.
        </AppText>
      ) : null}
    </View>
  );
}
