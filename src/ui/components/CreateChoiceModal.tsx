import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, Icon } from '@/ui/components/primitives';
import { useTheme } from '@/ui/hooks';
import { radius, spacing } from '@/ui/theme';

export type CreateChoice = 'task' | 'event';

/**
 * FAB "Create New" sheet: New Task vs New Event (NeoPlanner 2.0 mockup createchoice.jpeg).
 */
export function CreateChoiceModal({
  visible,
  onClose,
  onChoose,
  testID = 'create-choice',
}: {
  visible: boolean;
  onClose: () => void;
  onChoose: (choice: CreateChoice) => void;
  testID?: string;
}) {
  const p = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={[styles.backdrop, { backgroundColor: 'rgba(15,18,32,0.35)' }]}>
        <Pressable
          testID={`${testID}-backdrop`}
          accessibilityRole="button"
          accessibilityLabel="Dismiss"
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
        <View
          testID={testID}
          style={[styles.sheet, { backgroundColor: p.surface, borderColor: p.border, paddingBottom: Math.max(insets.bottom, 20) + 16 }]}>
          <View style={[styles.handle, { backgroundColor: p.border }]} />
          <View style={styles.header}>
            <AppText variant="title" style={{ flex: 1, textAlign: 'center' }}>
              Create New
            </AppText>
            <Pressable
              testID={`${testID}-close`}
              accessibilityRole="button"
              accessibilityLabel="Close"
              onPress={onClose}
              hitSlop={8}
              style={styles.close}>
              <Icon name="close" color={p.textSecondary} />
            </Pressable>
          </View>

          <ChoiceRow
            testID={`${testID}-task`}
            highlighted
            icon="checkbox-outline"
            title="New Task"
            subtitle="Add a to-do, subtasks, due date, priority"
            onPress={() => onChoose('task')}
          />
          <ChoiceRow
            testID={`${testID}-event`}
            icon="calendar-outline"
            title="New Event"
            subtitle="Schedule a meeting, date, or time block"
            onPress={() => onChoose('event')}
          />
        </View>
      </View>
    </Modal>
  );
}

function ChoiceRow({
  testID,
  highlighted,
  icon,
  title,
  subtitle,
  onPress,
}: {
  testID: string;
  highlighted?: boolean;
  icon: 'checkbox-outline' | 'calendar-outline';
  title: string;
  subtitle: string;
  onPress: () => void;
}) {
  const p = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: highlighted ? `${p.primary}14` : p.surface,
          borderColor: highlighted ? `${p.primary}44` : p.border,
          opacity: pressed ? 0.85 : 1,
        },
      ]}>
      <View style={[styles.iconWrap, { backgroundColor: `${p.primary}22` }]}>
        <Icon name={icon} color={p.primary} size={22} />
      </View>
      <View style={{ flex: 1, gap: 2, minWidth: 0 }}>
        <AppText variant="heading">{title}</AppText>
        <AppText variant="caption" muted numberOfLines={2}>
          {subtitle}
        </AppText>
      </View>
      <Icon name="chevron-forward" color={p.textSecondary} size={18} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
    gap: spacing.sm,
  },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, marginTop: spacing.sm, marginBottom: spacing.xs },
  header: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.sm, minHeight: 44 },
  close: { position: 'absolute', right: 0, padding: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
