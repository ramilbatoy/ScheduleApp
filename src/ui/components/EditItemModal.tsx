import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppStore } from '@/state/appStore';
import { useSheetLift } from '@/ui/components/sheetLift';
import { ItemForm } from '@/ui/screens/ItemForm';

import { useTheme } from '../hooks';
import { radius, spacing } from '../theme';

/**
 * Edit task / edit event quick-add sheet (edit-task.jpeg / event-edit.jpeg).
 * Replaces the full-page editor when opened from a quick view, and is the only focused modal.
 */
export function EditItemModal() {
  const p = useTheme();
  const insets = useSafeAreaInsets();
  const { lifted, setLifted, panHandlers } = useSheetLift();
  const edit = useAppStore((s) => s.editSheet);
  const close = useAppStore((s) => s.closeEditSheet);
  if (!edit) return null;
  return (
    <Modal visible transparent animationType="slide" onRequestClose={close} testID="edit-item-modal">
      <View style={[styles.backdrop, { backgroundColor: p.overlay }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityRole="button" accessibilityLabel="Dismiss" />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: p.surface,
              paddingBottom: Math.max(insets.bottom, 20) + 12,
              borderColor: p.border,
              maxHeight: lifted ? '98%' : '92%',
            },
          ]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={lifted ? 'Shrink sheet' : 'Drag sheet up'}
            onPress={() => setLifted((v) => !v)}
            hitSlop={8}
            style={{ alignItems: 'center' }}
            {...panHandlers}>
            <View style={[styles.handle, { backgroundColor: p.border }]} />
          </Pressable>
          <ItemForm
            key={`edit:${edit.occurrenceId}:${edit.scope}`}
            params={{ id: edit.occurrenceId, scope: edit.scope }}
            embedded
            onDone={close}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    maxHeight: '92%',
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
