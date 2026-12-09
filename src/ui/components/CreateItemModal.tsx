import { Modal, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { DateKey, ItemKind } from '@/domain/models';
import { ItemForm } from '@/ui/screens/ItemForm';

import { useTheme } from '../hooks';
import { radius, spacing } from '../theme';

/**
 * Overlay create sheet (day-create-ui.jpeg / day-eventadd.jpeg).
 * Stays on the calling Day/Week/Month/Calendar page after save/cancel.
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
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: p.background,
              paddingBottom: Math.max(insets.bottom, spacing.md),
              borderColor: p.border,
              maxHeight: '92%',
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
    flexGrow: 1,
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
