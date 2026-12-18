import { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DEADLINE_MODE_KEY, DEADLINE_OFFSET_PREFIX, describeOffset } from '@/domain/services/reminderService';
import type { ReminderDeliveryMode } from '@/domain/ports';
import { useTheme } from '@/ui/hooks';
import { radius, spacing } from '@/ui/theme';

import { AppText, Button, Icon, Input } from './primitives';

/** Primary rows (reminder-new.jpeg). Other offsets stay under Custom. */
const PRIMARY_START = [0, 5, 15, 30, 60, 1440];
const PRIMARY_DEADLINE = [0, 15, 30, 60, 1440];
const CUSTOM_UNITS: { value: number; label: string }[] = [
  { value: 1, label: 'minutes before' },
  { value: 60, label: 'hours before' },
  { value: 1440, label: 'days before' },
];

function alertLabel(minutes: number, kind: 'start' | 'deadline'): string {
  return describeOffset(minutes, kind);
}

type Props = {
  visible: boolean;
  title?: string;
  value: number | null;
  values?: number[];
  multi?: boolean;
  offsets: number[];
  kind?: 'start' | 'deadline';
  defaultOnOffset?: number;
  onChange: (v: number | null) => void;
  onChangeValues?: (v: number[]) => void;
  /** Per-offset (or deadline) delivery mode; persisted on the task. */
  modes?: Record<string, ReminderDeliveryMode> | null;
  onChangeModes?: (modes: Record<string, ReminderDeliveryMode> | null) => void;
  onClose: () => void;
  testID?: string;
};

/**
 * Reminder sheet (reminder-new.jpeg / reminder-custom.jpeg):
 * bottom sheet; multi = checkboxes + Done; Custom reminder… opens minutes stepper.
 */
export function ReminderAlertModal({
  visible,
  title = 'Set Reminder',
  value,
  values,
  multi = false,
  offsets,
  kind = 'start',
  defaultOnOffset = 10,
  onChange,
  onChangeValues,
  modes,
  onChangeModes,
  onClose,
  testID = 'reminder-alert',
}: Props) {
  const p = useTheme();
  const insets = useSafeAreaInsets();
  const selected = multi ? (values ?? []) : value !== null ? [value] : [];
  const enabled = selected.length > 0;
  const [customOpen, setCustomOpen] = useState(false);
  const [customAmount, setCustomAmount] = useState('45');
  const [customUnit, setCustomUnit] = useState(1);
  const [notifyType, setNotifyType] = useState<ReminderDeliveryMode>('push');

  function modeKey(minutes: number): string {
    return kind === 'deadline' ? `${DEADLINE_OFFSET_PREFIX}${minutes}` : String(minutes);
  }

  const primary = kind === 'deadline' ? PRIMARY_DEADLINE : PRIMARY_START;
  const primaryRows = useMemo(() => primary.filter((m) => offsets.includes(m) || PRIMARY_START.includes(m)), [offsets, primary]);
  const customRows = useMemo(
    () =>
      [...new Set([...offsets, ...selected])]
        .filter((m) => !primary.includes(m))
        .sort((a, b) => a - b),
    [offsets, primary, selected],
  );

  function commit(next: number[], applyMode?: { minutes: number; mode: ReminderDeliveryMode }) {
    const uniq = [...new Set(next)].sort((a, b) => a - b);
    if (onChangeModes) {
      const nextModes: Record<string, ReminderDeliveryMode> = { ...(modes ?? {}) };
      if (applyMode) nextModes[modeKey(applyMode.minutes)] = applyMode.mode;
      if (kind === 'deadline') {
        const keep = new Set(uniq.map((m) => `${DEADLINE_OFFSET_PREFIX}${m}`));
        for (const k of Object.keys(nextModes)) {
          if (k.startsWith(DEADLINE_OFFSET_PREFIX) && !keep.has(k)) delete nextModes[k];
        }
        for (const m of uniq) {
          const key = `${DEADLINE_OFFSET_PREFIX}${m}`;
          if (!nextModes[key]) nextModes[key] = notifyType;
        }
        if (!uniq.length) delete nextModes[DEADLINE_MODE_KEY];
        else nextModes[DEADLINE_MODE_KEY] = nextModes[`${DEADLINE_OFFSET_PREFIX}${uniq[0]}`] ?? notifyType;
      } else {
        const keep = new Set(uniq.map(String));
        for (const k of Object.keys(nextModes)) {
          if (k !== DEADLINE_MODE_KEY && !k.startsWith(DEADLINE_OFFSET_PREFIX) && !keep.has(k)) delete nextModes[k];
        }
        for (const m of uniq) {
          if (!nextModes[String(m)]) nextModes[String(m)] = notifyType;
        }
      }
      onChangeModes(Object.keys(nextModes).length ? nextModes : null);
    }
    if (multi && onChangeValues) {
      onChangeValues(uniq);
      onChange(uniq.length ? uniq[0] : null);
      return;
    }
    onChange(uniq[0] ?? null);
  }

  function turnOn(next: boolean) {
    if (!next) {
      commit([]);
      return;
    }
    if (selected.length) return;
    const fallback = offsets.includes(defaultOnOffset)
      ? defaultOnOffset
      : offsets.includes(15)
        ? 15
        : offsets.includes(10)
          ? 10
          : (offsets[0] ?? 0);
    commit([fallback]);
  }

  function pick(minutes: number) {
    if (multi) {
      const set = new Set(selected);
      if (set.has(minutes)) set.delete(minutes);
      else set.add(minutes);
      commit([...set]);
    } else {
      commit([minutes]);
    }
  }

  function removeCustom(minutes: number) {
    commit(selected.filter((m) => m !== minutes));
  }

  function saveCustom() {
    const n = Math.max(1, Number(customAmount.replace(/\D/g, '')) || 1);
    const minutes = n * customUnit;
    const next = multi ? [...selected.filter((m) => m !== minutes), minutes] : [minutes];
    commit(next, { minutes, mode: notifyType });
    setCustomOpen(false);
  }

  if (!visible) return null;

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
              paddingBottom: Math.max(insets.bottom, spacing.md),
            },
          ]}
          testID={testID}>
          <View style={[styles.handle, { backgroundColor: p.border }]} />
          <View style={styles.header}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close"
              testID={`${testID}-back`}
              onPress={customOpen ? () => setCustomOpen(false) : onClose}
              style={styles.backBtn}
              hitSlop={8}>
              <Icon name={customOpen ? 'chevron-back' : 'close'} size={customOpen ? 26 : 22} color={p.text} />
            </Pressable>
            <AppText variant="title" style={{ flex: 1, textAlign: 'center' }}>
              {customOpen ? 'Custom Reminder' : title}
            </AppText>
            {customOpen ? (
              <Button testID={`${testID}-custom-save`} label="Save" compact onPress={saveCustom} />
            ) : multi ? (
              <Button testID={`${testID}-done`} label="Done" compact onPress={onClose} />
            ) : (
              <View style={{ width: 64 }} />
            )}
          </View>

          {customOpen ? (
            <View style={{ paddingHorizontal: spacing.lg, gap: spacing.lg, paddingBottom: spacing.lg }}>
              <View style={{ gap: spacing.sm }}>
                <AppText variant="label">Remind me</AppText>
                <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
                  <Input
                    testID={`${testID}-custom-amount`}
                    keyboardType="number-pad"
                    value={customAmount}
                    onChangeText={setCustomAmount}
                    style={{ width: 72, textAlign: 'center' }}
                  />
                  <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                    {CUSTOM_UNITS.map((u) => (
                      <Pressable
                        key={u.value}
                        testID={`${testID}-unit-${u.value}`}
                        onPress={() => setCustomUnit(u.value)}
                        style={[
                          styles.unitChip,
                          {
                            borderColor: customUnit === u.value ? p.primary : p.border,
                            backgroundColor: customUnit === u.value ? p.primarySoft : p.surface,
                          },
                        ]}>
                        <AppText color={customUnit === u.value ? p.primary : p.text} variant="caption">
                          {u.label}
                        </AppText>
                      </Pressable>
                    ))}
                  </View>
                </View>
              </View>
              <View style={{ gap: spacing.sm }}>
                <AppText variant="label">Notification type</AppText>
                <Pressable
                  testID={`${testID}-type-push`}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: notifyType === 'push' }}
                  onPress={() => setNotifyType('push')}
                  style={[
                    styles.typeCard,
                    {
                      borderColor: notifyType === 'push' ? p.primary : p.border,
                      backgroundColor: notifyType === 'push' ? p.primarySoft : p.surface,
                    },
                  ]}>
                  <View style={[styles.radio, { borderColor: notifyType === 'push' ? p.primary : p.border }]}>
                    {notifyType === 'push' ? <View style={[styles.radioDot, { backgroundColor: p.primary }]} /> : null}
                  </View>
                  <Icon name="notifications-outline" size={20} color={p.primary} />
                  <AppText style={{ flex: 1 }}>Push notification</AppText>
                </Pressable>
                <Pressable
                  testID={`${testID}-type-alarm`}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: notifyType === 'alarm' }}
                  onPress={() => setNotifyType('alarm')}
                  style={[
                    styles.typeCard,
                    {
                      borderColor: notifyType === 'alarm' ? p.primary : p.border,
                      backgroundColor: notifyType === 'alarm' ? p.primarySoft : p.surface,
                    },
                  ]}>
                  <View style={[styles.radio, { borderColor: notifyType === 'alarm' ? p.primary : p.border }]}>
                    {notifyType === 'alarm' ? <View style={[styles.radioDot, { backgroundColor: p.primary }]} /> : null}
                  </View>
                  <Icon name="alarm-outline" size={20} color={p.textSecondary} />
                  <AppText style={{ flex: 1 }}>Alarm alert (sound & vibration)</AppText>
                </Pressable>
              </View>
              {multi && selected.length ? (
                <View style={{ gap: spacing.sm }}>
                  <AppText variant="label">Active Reminders</AppText>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                    {selected.map((m) => (
                      <View
                        key={m}
                        style={[styles.activeChip, { backgroundColor: p.surfaceVariant, borderColor: p.border }]}>
                        <Icon name="notifications-outline" size={14} color={p.textSecondary} />
                        <AppText variant="caption">{alertLabel(m, kind)}</AppText>
                        <Pressable onPress={() => removeCustom(m)} hitSlop={6} accessibilityLabel={`Remove ${alertLabel(m, kind)}`}>
                          <Icon name="close" size={14} color={p.textSecondary} />
                        </Pressable>
                      </View>
                    ))}
                  </View>
                </View>
              ) : null}
            </View>
          ) : (
            <>
              {!multi ? (
                <View style={[styles.toggleCard, { backgroundColor: p.surfaceVariant }]}>
                  <AppText color={enabled ? p.primary : p.textSecondary} style={{ fontWeight: '600' }}>
                    {enabled ? 'On' : 'Off'}
                  </AppText>
                  <Switch
                    testID={`${testID}-toggle`}
                    value={enabled}
                    onValueChange={turnOn}
                    trackColor={{ false: p.border, true: p.primary }}
                    thumbColor="#fff"
                  />
                </View>
              ) : null}

              {multi || enabled ? (
                <ScrollView style={{ maxHeight: 420 }} bounces={false} contentContainerStyle={{ paddingBottom: spacing.md }}>
                  {primaryRows.map((m, i) => {
                    const isOn = selected.includes(m);
                    return (
                      <Pressable
                        key={m}
                        testID={`${testID}-option-${m}`}
                        accessibilityRole={multi ? 'checkbox' : 'radio'}
                        accessibilityState={{ checked: isOn, selected: isOn }}
                        onPress={() => pick(m)}
                        style={[
                          styles.row,
                          i < primaryRows.length - 1 || customRows.length ? styles.rowBorder : null,
                          { borderBottomColor: p.border, backgroundColor: isOn && multi ? p.primarySoft : undefined },
                        ]}>
                        <View
                          style={[
                            multi ? styles.check : styles.radio,
                            {
                              borderColor: isOn ? p.primary : p.border,
                              backgroundColor: isOn ? p.primary : 'transparent',
                            },
                          ]}>
                          {isOn ? <Icon name="checkmark" size={14} color="#fff" /> : null}
                        </View>
                        <AppText color={p.text} style={{ flex: 1 }}>
                          {alertLabel(m, kind)}
                        </AppText>
                      </Pressable>
                    );
                  })}

                  {customRows.map((m) => {
                    const isOn = selected.includes(m);
                    return (
                      <Pressable
                        key={m}
                        testID={`${testID}-custom-${m}`}
                        accessibilityRole={multi ? 'checkbox' : 'radio'}
                        accessibilityState={{ checked: isOn, selected: isOn }}
                        onPress={() => pick(m)}
                        style={[
                          styles.row,
                          styles.rowBorder,
                          { borderBottomColor: p.border, backgroundColor: isOn ? p.primarySoft : undefined },
                        ]}>
                        <View
                          style={[
                            multi ? styles.check : styles.radio,
                            {
                              borderColor: isOn ? p.primary : p.border,
                              backgroundColor: isOn ? p.primary : 'transparent',
                            },
                          ]}>
                          {isOn ? <Icon name="checkmark" size={14} color="#fff" /> : null}
                        </View>
                        <AppText color={p.text} style={{ flex: 1 }}>
                          {alertLabel(m, kind)} (Custom)
                        </AppText>
                        {multi ? (
                          <Pressable
                            onPress={(e) => {
                              e.stopPropagation?.();
                              removeCustom(m);
                            }}
                            hitSlop={8}
                            accessibilityLabel="Remove custom reminder">
                            <Icon name="trash-outline" size={18} color={p.textSecondary} />
                          </Pressable>
                        ) : null}
                      </Pressable>
                    );
                  })}

                  <Pressable
                    testID={`${testID}-custom`}
                    accessibilityRole="button"
                    onPress={() => setCustomOpen(true)}
                    style={styles.row}>
                    <Icon name="notifications-outline" size={22} color={p.primary} />
                    <AppText color={p.primary} style={{ flex: 1, fontWeight: '600' }}>
                      Custom reminder…
                    </AppText>
                    <Icon name="chevron-forward" size={18} color={p.textSecondary} />
                  </Pressable>
                </ScrollView>
              ) : (
                <AppText muted style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.lg }}>
                  Turn on to choose when you are notified.
                </AppText>
              )}
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderTopWidth: StyleSheet.hairlineWidth,
    maxHeight: '90%',
    overflow: 'hidden',
  },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, marginTop: spacing.sm },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    gap: spacing.xs,
    minHeight: 48,
  },
  backBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  toggleCard: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  row: {
    minHeight: 52,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  rowBorder: { borderBottomWidth: StyleSheet.hairlineWidth },
  radio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  check: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unitChip: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  typeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    minHeight: 56,
  },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  activeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
});
