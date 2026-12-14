import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { DateKey, ItemKind } from '@/domain/models';
import { ItemForm } from '@/ui/screens/ItemForm';

import { useTheme } from '../hooks';
import { radius, spacing } from '../theme';

/**
 * Quick-add popup (day-create-ui.jpeg / day-eventadd.jpeg / event-new.jpeg).
 * Bottom sheet over the calling page — not a full-screen route.
 */
export function CreateItemModal({
  visible,
  kind,
  date,
  folderId,
  onClose,
}: {
  visible: boolean;
  kind: ItemKind;
  date?: DateKey;
  folderId?: string;
  onClose: () => void;
}) {
  const p = useTheme();
  const insets = useSafeAreaInsets();
  if (!visible) return null;
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose} testID="create-item-modal">
      <View style={[styles.backdrop, { backgroundColor: p.overlay }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel="Dismiss" />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: p.surface,
              paddingBottom: Math.max(insets.bottom, spacing.md),
              borderColor: p.border,
              maxHeight: kind === 'task' ? '88%' : '92%',
            },
          ]}>
          <View style={[styles.handle, { backgroundColor: p.border }]} />
          <ItemForm
            key={`create:${kind}:${date ?? ''}:${folderId ?? ''}`}
            params={{ kind, ...(date ? { date } : {}), ...(folderId ? { folderId } : {}) }}
            embedded
            onDone={onClose}
          />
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
    overflow: 'hidden',
    width: '100%',
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
  },
});
