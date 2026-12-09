import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { PRIORITY_SELECT_ORDER, type Priority } from '@/domain/models';
import { PRIORITY_LABEL } from '@/ui/components/AgendaRow';
import { useTheme } from '@/ui/hooks';
import { radius, spacing } from '@/ui/theme';

import { AppText, Button, Icon } from './primitives';

type Props = {
  value: Priority;
  /** When false and a folder is set, priority is inherited from the folder. */
  priorityExplicit: boolean;
  folderId: string | null;
  folderPriority?: Priority | null;
  onChange: (next: { priority: Priority; priorityExplicit: boolean }) => void;
  /** Hide the helper caption under the trigger (Quick Add compact row). */
  compact?: boolean;
  /** Icon-only trigger (Quick Add). Accessibility label still names the priority. */
  iconOnly?: boolean;
  testID?: string;
};

/**
 * Select Priority modal (day-new-prio.jpeg): flag rows + Cancel / Apply.
 * Applied app-wide wherever PrioritySelectDropdown is used.
 */
export function PrioritySelectDropdown({
  value,
  priorityExplicit,
  folderId,
  folderPriority,
  onChange,
  compact,
  iconOnly,
  testID = 'priority-select',
}: Props) {
  const p = useTheme();
  const [open, setOpen] = useState(false);
  const inheriting = !priorityExplicit && !!folderId;
  const effective = inheriting && folderPriority ? folderPriority : value;
  const [draft, setDraft] = useState<Priority>(effective);
  const triggerLabel = inheriting
    ? `${PRIORITY_LABEL[effective]} (Auto)`
    : PRIORITY_LABEL[effective];

  useEffect(() => {
    if (open) setDraft(effective);
  }, [open, effective]);

  function apply() {
    onChange({ priority: draft, priorityExplicit: true });
    setOpen(false);
  }

  return (
    <View testID={testID}>
      <Pressable
        testID={`${testID}-trigger`}
        accessibilityRole="button"
        accessibilityLabel={inheriting ? `Priority: ${PRIORITY_LABEL[effective]} Auto` : `Priority: ${PRIORITY_LABEL[effective]}`}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(true)}
        style={[
          iconOnly ? styles.iconTrigger : styles.trigger,
          { backgroundColor: p.surface, borderColor: p.border },
        ]}>
        <Icon name="flag" size={18} color={p.priority[effective]} />
        {iconOnly ? null : (
          <>
            <AppText style={{ flex: 1 }} numberOfLines={1} color={p.text}>
              {triggerLabel}
            </AppText>
            <Icon name="chevron-down" size={18} color={p.textSecondary} />
          </>
        )}
      </Pressable>
      {!compact ? (
        inheriting ? (
          <AppText variant="caption" muted testID={`${testID}-inherited`}>
            Auto from folder. Pick a level to set it on this item.
          </AppText>
        ) : null
      ) : null}

      <Modal transparent visible={open} animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={styles.fill}>
          <Pressable style={[styles.backdrop, { backgroundColor: p.overlay }]} onPress={() => setOpen(false)} accessibilityLabel="Close priority picker" />
          <View style={[styles.sheet, { backgroundColor: p.surface }]} accessibilityViewIsModal testID={`${testID}-sheet`}>
            <View style={styles.sheetHeader}>
              <AppText variant="title" style={{ flex: 1 }}>
                Select Priority
              </AppText>
              <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => setOpen(false)} hitSlop={8}>
                <Icon name="close" size={22} color={p.textSecondary} />
              </Pressable>
            </View>
            {inheriting ? (
              <AppText variant="caption" muted>
                Currently {PRIORITY_LABEL[effective]} (Auto) from the folder.
              </AppText>
            ) : null}
            <ScrollView style={{ maxHeight: 360 }} contentContainerStyle={{ gap: spacing.sm }}>
              {PRIORITY_SELECT_ORDER.map((pr) => {
                const selected = draft === pr;
                const color = p.priority[pr];
                return (
                  <Pressable
                    key={pr}
                    testID={`${testID}-${pr}`}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => setDraft(pr)}
                    style={[
                      styles.option,
                      {
                        borderColor: selected ? color : p.border,
                        backgroundColor: selected ? `${color}14` : p.surface,
                      },
                    ]}>
                    <Icon name="flag" size={20} color={color} />
                    <AppText color={selected ? color : p.text} style={{ flex: 1, fontWeight: selected ? '600' : '400' }}>
                      {PRIORITY_LABEL[pr]}
                    </AppText>
                    {selected ? <Icon name="checkmark" size={20} color={color} /> : null}
                  </Pressable>
                );
              })}
            </ScrollView>
            <View style={styles.footer}>
              <Button label="Cancel" tone="ghost" compact onPress={() => setOpen(false)} />
              <Button testID={`${testID}-apply`} label="Apply" compact onPress={apply} />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'center', padding: spacing.lg },
  backdrop: { ...StyleSheet.absoluteFill },
  sheet: {
    borderRadius: radius.xl,
    padding: spacing.lg,
    gap: spacing.md,
    maxWidth: 440,
    width: '100%',
    alignSelf: 'center',
    zIndex: 1,
  },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  trigger: {
    minHeight: 48,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  iconTrigger: {
    width: 48,
    height: 48,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  option: {
    minHeight: 52,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  footer: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
