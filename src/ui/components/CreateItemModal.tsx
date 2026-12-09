import { Modal, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { DateKey, ItemKind } from '@/domain/models';
import { ItemForm } from '@/ui/screens/ItemForm';

import { useTheme } from '../hooks';
import { radius, spacing } from '../theme';
import { IconButton } from './primitives';

/** Overlay create/edit form so Day/Week/Month stay mounted after save. */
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
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose} testID="create-item-modal">
      <View style={[styles.root, { backgroundColor: p.background, paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <View style={[styles.header, { borderBottomColor: p.border }]}>
          <View style={{ width: 44 }} />
          <View style={{ flex: 1 }} />
          <IconButton icon="close" label="Close" onPress={onClose} testID="create-item-close" />
        </View>
        <ItemForm
          key={`create:${kind}:${date ?? ''}:${folderId ?? ''}`}
          params={{ kind, ...(date ? { date } : {}), ...(folderId ? { folderId } : {}) }}
          embedded
          onDone={onClose}
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
  },
});
