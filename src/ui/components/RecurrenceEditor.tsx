import { useState } from 'react';
import { View } from 'react-native';

import { format } from 'date-fns';

import { formatDateKey, fromDateKey, isoWeekday } from '@/domain/dates';
import type { DateKey } from '@/domain/models';
import { presetFor, WEEKDAYS, type RecurrencePreset } from '@/domain/recurrence';
import type { RecurrenceInput } from '@/domain/services/taskService';

import { useTheme } from '../hooks';
import { spacing } from '../theme';
import { CustomRecurrenceSheet } from './CustomRecurrenceSheet';
import { DatePickerModal, OptionsModal } from './Pickers';
import { AppText, Chip, Field, Input, SelectButton } from './primitives';

type PresetKey = RecurrencePreset | 'none' | 'weekdays';

const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth'];

/** Primary Repeat sheet labels (repeatevent.jpeg) — contextual to start date. */
function repeatPresets(startDate: DateKey): { value: PresetKey; label: string }[] {
  const d = fromDateKey(startDate);
  const weekday = format(d, 'EEEE');
  const weekOfMonth = Math.ceil(d.getDate() / 7);
  const ordinal = ORDINALS[Math.min(weekOfMonth, 5) - 1];
  return [
    { value: 'none', label: 'Does not repeat' },
    { value: 'daily', label: 'Daily' },
    { value: 'weekly', label: `Weekly on ${weekday}` },
    { value: 'monthly', label: `Monthly on the ${ordinal} ${weekday}` },
    { value: 'yearly', label: `Annually on ${format(d, 'MMM d')}` },
    { value: 'weekdays', label: 'Every weekday (Mon – Fri)' },
    { value: 'custom', label: 'Custom recurrence…' },
  ];
}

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
  compact = false,
}: {
  value: RecurrenceInput | null;
  startDate: DateKey;
  today: DateKey;
  onChange: (v: RecurrenceInput | null) => void;
  disabled?: boolean;
  /** Popup editors match event-edit.jpeg: Repeat dropdown only. Series end stays on the full editor. */
  compact?: boolean;
}) {
  const p = useTheme();
  const [endPicker, setEndPicker] = useState(false);
  const [presetOpen, setPresetOpen] = useState(false);
  const [customSheetOpen, setCustomSheetOpen] = useState(false);
  const presets = repeatPresets(startDate);
  const preset: RecurrencePreset | 'none' = value ? presetFor(value) : 'none';
  const shown: PresetKey = preset === 'weekends' || preset === 'custom' ? 'custom' : preset;
  const presetLabel = presets.find((o) => o.value === shown)?.label ?? (value ? 'Custom recurrence…' : 'Does not repeat');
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

  function choose(next: PresetKey) {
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
      case 'weekdays':
        return onChange({ ...base, frequency: 'weekly', byWeekday: [...WEEKDAYS] });
      case 'monthly':
        return onChange({
          ...base,
          frequency: 'monthly',
          byWeekday: null,
          byMonthday: fromDateKey(startDate).getDate(),
        });
      case 'yearly':
        return onChange({ ...base, frequency: 'yearly', byWeekday: null });
      case 'custom': {
        const custom: RecurrenceInput = {
          ...base,
          frequency: value?.frequency ?? 'weekly',
          interval: value && value.interval > 1 ? value.interval : 1,
          byWeekday: value?.byWeekday ?? [isoWeekday(startDate)],
          byMonthday: value?.byMonthday ?? null,
        };
        onChange(custom);
        setCustomSheetOpen(true);
        return;
      }
      default:
        return;
    }
  }

  function setEndMode(next: EndMode) {
    if (!value) return;
    if (next === 'never') onChange({ ...value, endDate: null, endCount: null });
    else if (next === 'on') {
      onChange({ ...value, endCount: null, endDate: value.endDate ?? startDate });
      setEndPicker(true);
    } else onChange({ ...value, endDate: null, endCount: value.endCount && value.endCount > 0 ? value.endCount : 10 });
  }

  const customDraft: RecurrenceInput = value ?? {
    frequency: 'weekly',
    interval: 1,
    byWeekday: [isoWeekday(startDate)],
    byMonthday: null,
    endDate: null,
    endCount: null,
  };

  return (
    <View style={{ gap: spacing.md, opacity: disabled ? 0.5 : 1 }} pointerEvents={disabled ? 'none' : 'auto'}>
      <SelectButton
        testID="repeat-preset"
        icon="repeat"
        chevron
        placeholder="Does not repeat"
        value={value ? presetLabel : null}
        onPress={() => setPresetOpen(true)}
      />
      {shown === 'custom' && value ? (
        <SelectButton
          testID="custom-recurrence-edit"
          icon="options-outline"
          placeholder="Custom recurrence"
          value="Edit custom recurrence…"
          onPress={() => setCustomSheetOpen(true)}
        />
      ) : null}
      <OptionsModal<PresetKey>
        visible={presetOpen}
        title="Repeat Event"
        value={shown}
        options={presets}
        onChange={choose}
        onClose={() => setPresetOpen(false)}
      />
      <CustomRecurrenceSheet
        visible={customSheetOpen}
        value={customDraft}
        startDate={startDate}
        today={today}
        onChange={onChange}
        onClose={() => setCustomSheetOpen(false)}
      />
      {value && shown !== 'custom' && !compact ? (
        <Field label="Ends">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.sm }}>
            <Chip testID="repeat-end-never" label="Never" selected={mode === 'never'} onPress={() => setEndMode('never')} />
            <Chip testID="repeat-end-on" label="On" selected={mode === 'on'} onPress={() => setEndMode('on')} />
            <Chip testID="repeat-end-after" label="After" selected={mode === 'after'} onPress={() => setEndMode('after')} />
          </View>
          {mode === 'on' ? (
            <SelectButton
              testID="repeat-end"
              icon="calendar-outline"
              placeholder="Pick a date"
              value={endLabel(value)}
              onPress={() => setEndPicker(true)}
              onClear={() => onChange({ ...value, endDate: null, endCount: null })}
            />
          ) : null}
          {mode === 'after' ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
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
