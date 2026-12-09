import { useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import type { Folder } from '@/domain/models';
import { useTheme } from '@/ui/hooks';
import { radius, spacing } from '@/ui/theme';

import { AppText, Button, Icon, Input, type IconName } from './primitives';

type Props = {
  folders: Folder[];
  value: string | null;
  onChange: (folderId: string | null) => void;
  /** Include archived folders that match the current value. */
  includeArchivedId?: string | null;
  /** Optional open-task counts per folder id (day-folder-select.jpeg). */
  taskCounts?: Record<string, number>;
  /** Shown after the list — opens create-folder flow in the parent. */
  onAddNewFolder?: () => void;
  /** Icon-only trigger (Quick Add). Accessibility label still names the folder. */
  iconOnly?: boolean;
  testID?: string;
};

/**
 * Select Folder modal (day-folder-select.jpeg): search under title,
 * ~4 visible scrollable rows, New Folder, Cancel / Apply.
 */
export function FolderSelectDropdown({ folders, value, onChange, includeArchivedId, taskCounts, onAddNewFolder, iconOnly, testID = 'folder-select' }: Props) {
  const p = useTheme();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState<string | null>(value);

  useEffect(() => {
    if (open) {
      setQuery('');
      setDraft(value);
    }
  }, [open, value]);

  const visible = useMemo(() => {
    return folders.filter((f) => f.status !== 'archived' || f.id === includeArchivedId || f.id === value);
  }, [folders, includeArchivedId, value]);

  const selected = visible.find((f) => f.id === value) ?? null;
  const needle = query.trim().toLowerCase();
  const matches = needle ? visible.filter((f) => f.name.toLowerCase().includes(needle) || f.description.toLowerCase().includes(needle)) : visible;

  function apply() {
    onChange(draft);
    setOpen(false);
  }

  return (
    <View testID={testID}>
      <Pressable
        testID={`${testID}-trigger`}
        accessibilityRole="button"
        accessibilityLabel={selected ? `Folder: ${selected.name}` : 'Folder: None'}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(true)}
        style={[
          iconOnly ? styles.iconTrigger : styles.trigger,
          { backgroundColor: p.surface, borderColor: p.border },
        ]}>
        {selected ? (
          <View style={[styles.swatch, { backgroundColor: `${selected.color}22` }]}>
            <Icon name={selected.icon as IconName} size={16} color={selected.color} />
          </View>
        ) : (
          <Icon name="folder-outline" size={18} color={p.textSecondary} />
        )}
        {iconOnly ? null : (
          <>
            <AppText style={{ flex: 1 }} numberOfLines={1} color={selected ? p.text : p.textSecondary}>
              {selected ? (selected.status === 'archived' ? `${selected.name} (archived)` : selected.name) : 'Folder'}
            </AppText>
            <Icon name="chevron-down" size={18} color={p.textSecondary} />
          </>
        )}
      </Pressable>

      <Modal transparent visible={open} animationType="fade" onRequestClose={() => setOpen(false)}>
        <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <Pressable style={[styles.backdrop, { backgroundColor: p.overlay }]} onPress={() => setOpen(false)} accessibilityLabel="Close folder picker" />
          <View style={[styles.sheet, { backgroundColor: p.surface }]} accessibilityViewIsModal testID={`${testID}-sheet`}>
            <View style={styles.sheetHeader}>
              <AppText variant="title" style={{ flex: 1 }}>
                Select Folder
              </AppText>
              <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => setOpen(false)} hitSlop={8}>
                <Icon name="close" size={22} color={p.textSecondary} />
              </Pressable>
            </View>
            <View style={styles.searchWrap}>
              <View style={styles.searchIcon}>
                <Icon name="search" size={18} color={p.textSecondary} />
              </View>
              <Input
                testID={`${testID}-search`}
                value={query}
                onChangeText={setQuery}
                placeholder="Search folders"
                autoFocus
                style={{ paddingLeft: 40 }}
                returnKeyType="search"
                blurOnSubmit={false}
                onSubmitEditing={() => undefined}
              />
            </View>
            <ScrollView
              style={{ maxHeight: 52 * 4 + 8 }}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ gap: spacing.sm, paddingBottom: spacing.sm }}>
              <Pressable
                testID={`${testID}-none`}
                accessibilityRole="button"
                onPress={() => setDraft(null)}
                style={[
                  styles.option,
                  {
                    borderColor: draft === null ? p.primary : p.border,
                    backgroundColor: draft === null ? p.primarySoft : p.surface,
                  },
                ]}>
                <Icon name="folder-outline" size={18} color={draft === null ? p.primary : p.textSecondary} />
                <AppText color={draft === null ? p.primary : p.text} style={{ flex: 1 }}>
                  None
                </AppText>
                {draft === null ? <Icon name="checkmark" size={18} color={p.primary} /> : null}
              </Pressable>
              {matches.map((f) => {
                const selectedRow = f.id === draft;
                const count = taskCounts?.[f.id];
                const name = f.status === 'archived' ? `${f.name} (archived)` : f.name;
                const label = typeof count === 'number' ? `${name} (${count})` : name;
                return (
                  <Pressable
                    key={f.id}
                    testID={`${testID}-option-${f.id}`}
                    accessibilityRole="button"
                    onPress={() => setDraft(f.id)}
                    style={[
                      styles.option,
                      {
                        borderColor: selectedRow ? p.primary : p.border,
                        backgroundColor: selectedRow ? p.primarySoft : p.surface,
                      },
                    ]}>
                    <View style={[styles.swatch, { backgroundColor: `${f.color}22` }]}>
                      <Icon name={f.icon as IconName} size={16} color={selectedRow ? p.primary : f.color} />
                    </View>
                    <AppText color={selectedRow ? p.primary : p.text} numberOfLines={1} style={{ flex: 1 }}>
                      {label}
                    </AppText>
                    {selectedRow ? <Icon name="checkmark" size={18} color={p.primary} /> : null}
                  </Pressable>
                );
              })}
              {!matches.length ? (
                <AppText muted testID={`${testID}-empty`} style={{ padding: spacing.md }}>
                  No folders match “{query.trim()}”.
                </AppText>
              ) : null}
              {onAddNewFolder ? (
                <Pressable
                  testID={`${testID}-add-new`}
                  accessibilityRole="button"
                  accessibilityLabel="New Folder"
                  onPress={() => {
                    setOpen(false);
                    onAddNewFolder();
                  }}
                  style={[styles.newFolder, { borderColor: p.primary, backgroundColor: p.primarySoft }]}>
                  <Icon name="add" size={20} color={p.primary} />
                  <AppText color={p.primary} style={{ fontWeight: '600' }}>
                    New Folder
                  </AppText>
                </Pressable>
              ) : null}
            </ScrollView>
            <View style={styles.footer}>
              <Button label="Cancel" tone="ghost" compact onPress={() => setOpen(false)} />
              <Button testID={`${testID}-apply`} label="Apply" compact onPress={apply} />
            </View>
          </View>
        </KeyboardAvoidingView>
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
  searchWrap: { justifyContent: 'center' },
  searchIcon: { position: 'absolute', left: 12, zIndex: 1 },
  option: {
    minHeight: 52,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  newFolder: {
    minHeight: 52,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  swatch: { width: 28, height: 28, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  footer: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
