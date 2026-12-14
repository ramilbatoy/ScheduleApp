import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import type { EditScope } from '@/domain/services/taskService';
import { useTheme } from '@/ui/hooks';
import { radius, spacing } from '@/ui/theme';

import { AppText, Button, Icon } from './primitives';

type Option = {
  value: EditScope;
  label: string;
  hint?: string;
};

/**
 * Delete recurring radio sheet (delete-event.jpeg): trash icon, title, message,
 * This / This and following / All radios, Cancel | Delete.
 */
export function RecurringDeleteDialog({
  visible,
  title,
  message,
  options,
  initial = 'occurrence',
  onCancel,
  onConfirm,
  testID = 'recurring-delete',
}: {
  visible: boolean;
  title: string;
  message: string;
  options: Option[];
  initial?: EditScope;
  onCancel: () => void;
  onConfirm: (scope: EditScope) => void;
  testID?: string;
}) {
  const p = useTheme();
  const [scope, setScope] = useState<EditScope>(initial);
  useEffect(() => {
    if (visible) setScope(initial);
  }, [visible, initial]);
  if (!visible) return null;
  return (
    <Modal transparent visible animationType="fade" onRequestClose={onCancel}>
      <View style={[styles.backdrop, { backgroundColor: p.overlay }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} accessibilityRole="button" accessibilityLabel="Dismiss" />
        <View style={[styles.card, { backgroundColor: p.surface }]} testID={testID} accessibilityRole="alert">
          <View style={styles.headerRow}>
            <View style={[styles.iconCircle, { backgroundColor: `${p.error}18` }]}>
              <Icon name="trash-outline" size={22} color={p.error} />
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <AppText variant="title">{title}</AppText>
              <AppText muted>{message}</AppText>
            </View>
          </View>

          <View style={{ gap: spacing.xs, width: '100%' }}>
            {options.map((o) => {
              const on = scope === o.value;
              return (
                <Pressable
                  key={o.value}
                  testID={`${testID}-${o.value}`}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  onPress={() => setScope(o.value)}
                  style={[
                    styles.option,
                    {
                      borderColor: on ? p.primary : p.border,
                      backgroundColor: on ? p.primarySoft : p.surface,
                    },
                  ]}>
                  <View style={[styles.radio, { borderColor: on ? p.primary : p.border }]}>
                    {on ? <View style={[styles.radioDot, { backgroundColor: p.primary }]} /> : null}
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <AppText style={{ fontWeight: on ? '600' : '500' }}>{o.label}</AppText>
                    {o.hint ? (
                      <AppText variant="caption" muted>
                        {o.hint}
                      </AppText>
                    ) : null}
                  </View>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.actions}>
            <Button testID={`${testID}-cancel`} label="Cancel" tone="ghost" compact onPress={onCancel} />
            <Button testID={`${testID}-delete`} label="Delete" tone="danger" compact onPress={() => onConfirm(scope)} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', padding: spacing.xl },
  card: {
    borderRadius: radius.xl,
    padding: spacing.xl,
    gap: spacing.lg,
    maxWidth: 400,
    width: '100%',
    alignSelf: 'center',
    zIndex: 2,
  },
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    minHeight: 52,
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm, width: '100%' },
});
