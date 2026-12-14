import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/ui/hooks';
import { radius, spacing } from '@/ui/theme';

import { AppText, Button, Icon } from './primitives';

/**
 * Centered delete confirm (delete-task.jpeg / event delete): pink trash circle,
 * title, message, Cancel | Delete.
 */
export function DeleteConfirmDialog({
  visible,
  title,
  message,
  onCancel,
  onConfirm,
  testID = 'delete-confirm',
}: {
  visible: boolean;
  title: string;
  message: string;
  onCancel: () => void;
  onConfirm: () => void;
  testID?: string;
}) {
  const p = useTheme();
  if (!visible) return null;
  return (
    <Modal transparent visible animationType="fade" onRequestClose={onCancel}>
      <View style={[styles.backdrop, { backgroundColor: p.overlay }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} accessibilityRole="button" accessibilityLabel="Dismiss" />
        <View style={[styles.card, { backgroundColor: p.surface }]} testID={testID} accessibilityRole="alert">
          <View style={[styles.iconCircle, { backgroundColor: `${p.error}18` }]}>
            <Icon name="trash-outline" size={28} color={p.error} />
          </View>
          <AppText variant="title" style={{ textAlign: 'center' }}>
            {title}
          </AppText>
          <AppText muted style={{ textAlign: 'center' }}>
            {message}
          </AppText>
          <View style={styles.actions}>
            <Button testID={`${testID}-cancel`} label="Cancel" tone="secondary" style={{ flex: 1 }} onPress={onCancel} />
            <Button testID={`${testID}-delete`} label="Delete" tone="danger" style={{ flex: 1 }} onPress={onConfirm} />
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
    gap: spacing.md,
    maxWidth: 400,
    width: '100%',
    alignSelf: 'center',
    alignItems: 'center',
    zIndex: 2,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  actions: { flexDirection: 'row', gap: spacing.sm, width: '100%', marginTop: spacing.sm },
});
