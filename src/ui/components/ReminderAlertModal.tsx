import { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';

import { describeOffset } from '@/domain/services/reminderService';
import { useTheme } from '@/ui/hooks';
import { radius, spacing } from '@/ui/theme';

import { AppText, Button, Icon } from './primitives';

/** Primary rows (reminder-new.jpeg / day-new-reminder.jpeg). Other offsets stay under Custom. */
const PRIMARY_START = [0, 5, 15, 30, 60, 1440];
const PRIMARY_DEADLINE = [0, 15, 30, 60, 1440];

function alertLabel(minutes: number, kind: 'start' | 'deadline'): string {
  return describeOffset(minutes, kind);
}

type Props = {
  visible: boolean;
  title?: string;
  /** Single-select value (deadline alerts, or start when `multi` is false). */
  value: number | null;
  /** Multi-select values for start alerts when `multi` is true. */
  values?: number[];
  /** Allow selecting several start offsets (reminder-new.jpeg). */
  multi?: boolean;
  /** Full option set to preserve (including values not in the primary list). */
  offsets: number[];
  kind?: 'start' | 'deadline';
  /** Default offset when turning the master switch on with no prior value. */
  defaultOnOffset?: number;
  onChange: (v: number | null) => void;
  onChangeValues?: (v: number[]) => void;
  onClose: () => void;
  testID?: string;
};

/**
 * Reminder / alert sheet:
 * - multi (events): Set Reminder checkboxes + Done (reminder-new.jpeg)
 * - single (tasks/deadline): On/Off + radio rows + Custom
 */
export function ReminderAlertModal({
  visible,
  title = 'Alert',
  value,
  values,
  multi = false,
  offsets,
  kind = 'start',
  defaultOnOffset = 10,
  onChange,
  onChangeValues,
  onClose,
  testID = 'reminder-alert',
}: Props) {
  const p = useTheme();
  const selected = multi ? (values ?? []) : value !== null ? [value] : [];
  const enabled = selected.length > 0;
  /** User expanded Custom; null means derive from whether the current value is a custom offset. */
  const [customForced, setCustomForced] = useState<boolean | null>(null);

  const primary = kind === 'deadline' ? PRIMARY_DEADLINE : PRIMARY_START;
  const primaryRows = useMemo(() => primary.filter((m) => offsets.includes(m)), [offsets, primary]);
  const customRows = useMemo(
    () => offsets.filter((m) => !primary.includes(m)).sort((a, b) => a - b),
    [offsets, primary],
  );
  const valueInCustom = selected.some((m) => customRows.includes(m));
  const customOpen = customForced ?? valueInCustom;

  function commit(next: number[]) {
    const uniq = [...new Set(next)].sort((a, b) => a - b);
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
      setCustomForced(null);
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
    if (!primary.includes(minutes)) setCustomForced(true);
  }

  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onClose}>
      <View style={[styles.fill, { backgroundColor: p.background }]} testID={testID}>
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close alert"
            testID={`${testID}-back`}
            onPress={onClose}
            style={styles.backBtn}
            hitSlop={8}>
            <Icon name={multi ? 'close' : 'chevron-back'} size={multi ? 22 : 28} color={p.text} />
          </Pressable>
          <AppText variant="display" style={{ flex: 1 }}>
            {title}
          </AppText>
          {multi ? (
            <Button testID={`${testID}-done`} label="Done" compact onPress={onClose} />
          ) : null}
        </View>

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
          <View style={[styles.listCard, { backgroundColor: p.surface, borderColor: p.border }]}>
            <ScrollView style={{ maxHeight: 420 }} bounces={false}>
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
                    <AppText color={p.text}>{alertLabel(m, kind)}</AppText>
                  </Pressable>
                );
              })}

              {customRows.length ? (
                <>
                  <Pressable
                    testID={`${testID}-custom`}
                    accessibilityRole="button"
                    onPress={() => setCustomForced((o) => !(o ?? valueInCustom))}
                    style={[styles.row, customOpen ? styles.rowBorder : null, { borderBottomColor: p.border }]}>
                    <Icon name="notifications-outline" size={22} color={p.primary} />
                    <AppText color={p.text} style={{ flex: 1 }}>
                      Custom reminder…
                    </AppText>
                    <Icon name="chevron-forward" size={18} color={p.textSecondary} />
                    {valueInCustom ? (
                      <AppText variant="caption" muted>
                        {selected.filter((m) => customRows.includes(m)).map((m) => describeOffset(m, kind)).join(', ')}
                      </AppText>
                    ) : null}
                  </Pressable>
                  {customOpen
                    ? customRows.map((m, i) => {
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
                              styles.customRow,
                              i < customRows.length - 1 ? styles.rowBorder : null,
                              { borderBottomColor: p.border, backgroundColor: p.surfaceVariant },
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
                            <AppText color={p.text}>{alertLabel(m, kind)} (Custom)</AppText>
                          </Pressable>
                        );
                      })
                    : null}
                </>
              ) : null}
            </ScrollView>
          </View>
        ) : (
          <AppText muted style={{ paddingHorizontal: spacing.lg }}>
            Turn on to choose when you are notified. Only one alert is scheduled per reminder.
          </AppText>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, paddingTop: spacing.lg, gap: spacing.md },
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
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  listCard: {
    marginHorizontal: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  row: {
    minHeight: 52,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  customRow: { paddingLeft: spacing.xl },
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
});
