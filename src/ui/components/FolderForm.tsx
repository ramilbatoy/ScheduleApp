import { useEffect, useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatDateKey, todayKey } from '@/domain/dates';
import { isNamedPriority, PRIORITIES, type DateKey, type Folder, type FolderPriority, type Priority } from '@/domain/models';
import type { FolderInput } from '@/domain/services/folderService';
import { FOLDER_COLORS, FOLDER_ICONS } from '@/domain/services/folderService';
import { useAppStore, useServices } from '@/state/appStore';
import { PRIORITY_LABEL } from '@/ui/components/AgendaRow';
import { DatePickerModal, Sheet } from '@/ui/components/Pickers';
import { AppText, Button, Chip, Field, Icon, Input, type IconName } from '@/ui/components/primitives';
import { errorMessage, useTheme } from '@/ui/hooks';
import { radius, spacing } from '@/ui/theme';

const EMPTY: FolderInput = {
  name: '',
  description: '',
  color: FOLDER_COLORS[6] ?? '#6366F1',
  icon: 'folder-outline',
  targetDate: null,
  priority: 'none',
};

export function FolderForm(props: {
  visible: boolean;
  folder?: Folder | null;
  /** Quick keeps name, color, and icon. Full includes description, priority, and target date. */
  mode?: 'quick' | 'full';
  onClose: () => void;
  onSaved: (folder: Folder) => void;
}) {
  return <FolderFormBody key={`${props.visible ? '1' : '0'}:${props.folder?.id ?? 'new'}:${props.folder?.updatedAt ?? ''}`} {...props} />;
}

function FolderFormBody({
  visible,
  folder,
  mode = 'full',
  onClose,
  onSaved,
}: {
  visible: boolean;
  folder?: Folder | null;
  mode?: 'quick' | 'full';
  onClose: () => void;
  onSaved: (folder: Folder) => void;
}) {
  const p = useTheme();
  const insets = useSafeAreaInsets();
  const services = useServices();
  const showPriority = useAppStore((s) => s.settings?.showFolderPriority === true);
  const showTarget = useAppStore((s) => s.settings?.showFolderTargetDate === true);
  const today = todayKey(services.clock);
  const scrollRef = useRef<{ scrollTo: (opts: { y?: number; animated?: boolean }) => void } | null>(null);
  const descriptionY = useRef(0);
  const descriptionFocused = useRef(false);
  const [keyboardInset, setKeyboardInset] = useState(0);
  const [value, setValue] = useState<FolderInput>(() =>
    folder
      ? { name: folder.name, description: folder.description, color: folder.color, icon: folder.icon, targetDate: folder.targetDate, priority: folder.priority }
      : EMPTY,
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [pickingDate, setPickingDate] = useState(false);
  const [picker, setPicker] = useState<null | 'color' | 'icon' | 'priority'>(null);

  function scrollDescriptionIntoView() {
    requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({ y: Math.max(0, descriptionY.current - spacing.md), animated: true });
    });
  }

  useEffect(() => {
    if (!visible) return undefined;
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvent, (e) => {
      const height = e.endCoordinates?.height ?? 0;
      // Modals on Android do not resize with adjustResize, so pad the sheet by the keyboard inset.
      setKeyboardInset(Platform.OS === 'android' ? height : 0);
      if (descriptionFocused.current) scrollDescriptionIntoView();
    });
    const hide = Keyboard.addListener(hideEvent, () => setKeyboardInset(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, [visible]);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const priority: FolderPriority = showPriority ? value.priority : folder ? folder.priority : 'none';
      const payload = { ...value, priority };
      const saved = folder ? await services.folders.update(folder.id, payload) : await services.folders.create(payload);
      onSaved(saved);
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  const priorityNamed = isNamedPriority(value.priority);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined} enabled={Platform.OS === 'ios'}>
        <Pressable style={[styles.backdrop, { backgroundColor: p.overlay }]} onPress={onClose} accessibilityLabel="Close folder editor" />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: p.surface,
              paddingBottom: insets.bottom + spacing.lg + keyboardInset,
              maxHeight: keyboardInset > 0 ? '100%' : '92%',
            },
          ]}>
          <AppText variant="title">
            {folder ? (mode === 'quick' ? 'Quick edit' : 'Full edit') : 'New Folder'}
          </AppText>
          <ScrollView
            ref={scrollRef as never}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.sm }}>
            <Field label={mode === 'quick' && !folder ? 'Folder Name' : 'Name'}>
              <Input testID="folder-name" value={value.name} onChangeText={(name) => setValue((v) => ({ ...v, name }))} placeholder="e.g. Website launch" maxLength={60} />
            </Field>
            {mode === 'full' ? (
            <View
              onLayout={(e) => {
                descriptionY.current = e.nativeEvent.layout.y;
              }}>
              <Field label="Description">
                <Input
                  testID="folder-description"
                  value={value.description ?? ''}
                  onChangeText={(description) => {
                    setValue((v) => ({ ...v, description }));
                    scrollDescriptionIntoView();
                  }}
                  onFocus={() => {
                    descriptionFocused.current = true;
                    scrollDescriptionIntoView();
                  }}
                  onBlur={() => {
                    descriptionFocused.current = false;
                  }}
                  placeholder="Optional"
                  multiline
                  scrollEnabled={false}
                  maxLength={500}
                />
              </Field>
            </View>
            ) : null}
            {mode === 'quick' ? (
              <>
                <Field label="Color">
                  <View style={styles.wrap} testID="folder-color-inline">
                    {FOLDER_COLORS.map((color) => (
                      <Pressable
                        key={color}
                        accessibilityRole="button"
                        accessibilityLabel={`Color ${color}`}
                        accessibilityState={{ selected: value.color === color }}
                        onPress={() => setValue((v) => ({ ...v, color }))}
                        style={[styles.swatch, { backgroundColor: color }, value.color === color && { borderColor: p.text, borderWidth: 2 }]}
                      />
                    ))}
                  </View>
                </Field>
                <Field label="Icon">
                  <View style={styles.wrap} testID="folder-icon-inline">
                    {FOLDER_ICONS.map((icon) => (
                      <Pressable
                        key={icon}
                        accessibilityRole="button"
                        accessibilityLabel={icon}
                        accessibilityState={{ selected: value.icon === icon }}
                        onPress={() => setValue((v) => ({ ...v, icon }))}
                        style={[styles.iconPick, { backgroundColor: value.icon === icon ? p.primarySoft : p.surfaceVariant }]}>
                        <Icon name={icon as IconName} color={value.icon === icon ? p.primary : p.textSecondary} />
                      </Pressable>
                    ))}
                  </View>
                </Field>
              </>
            ) : (
            <View style={styles.options} testID="folder-options-row">
              <Pressable
                testID="folder-color"
                accessibilityRole="button"
                accessibilityLabel="Choose color"
                onPress={() => setPicker('color')}
                style={[styles.option, { borderColor: p.border, backgroundColor: p.surface }]}>
                <Icon name="color-palette-outline" color={value.color} />
                <AppText numberOfLines={1}>Color</AppText>
              </Pressable>
              <Pressable
                testID="folder-icon"
                accessibilityRole="button"
                accessibilityLabel="Choose icon"
                onPress={() => setPicker('icon')}
                style={[styles.option, { borderColor: p.border, backgroundColor: p.surface }]}>
                <Icon name="image-outline" color={p.textSecondary} />
                <AppText numberOfLines={1}>Icon</AppText>
              </Pressable>
              {showPriority ? (
                <Pressable
                  testID="folder-priority"
                  accessibilityRole="button"
                  accessibilityLabel={priorityNamed ? `Priority ${PRIORITY_LABEL[value.priority as Priority]}` : 'Set priority'}
                  onPress={() => setPicker('priority')}
                  style={[styles.option, { borderColor: p.border, backgroundColor: p.surface }]}>
                  <Icon name={priorityNamed ? 'flag' : 'flag-outline'} color={priorityNamed ? p.priority[value.priority as Priority] : p.textSecondary} />
                </Pressable>
              ) : null}
              {showTarget ? (
                <Chip
                  testID="folder-target"
                  icon="flag-outline"
                  label={value.targetDate ? formatDateKey(value.targetDate, 'MMM d, yyyy') : 'Target'}
                  selected={!!value.targetDate}
                  onPress={() => setPickingDate(true)}
                  flexible
                />
              ) : null}
              {showTarget && value.targetDate ? <Chip label="Clear" onPress={() => setValue((v) => ({ ...v, targetDate: null }))} /> : null}
            </View>
            )}
            {error ? <AppText color={p.error}>{error}</AppText> : null}
          </ScrollView>
          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            <Button label="Cancel" tone="secondary" onPress={onClose} style={{ flex: 1 }} />
            <Button testID="folder-save" label={folder ? 'Save' : 'Create'} onPress={save} loading={saving} disabled={!value.name.trim()} style={{ flex: 1 }} />
          </View>
        </View>
      </KeyboardAvoidingView>
      <Sheet visible={picker === 'color'} title="Color" onClose={() => setPicker(null)}>
        <View style={styles.wrap} testID="folder-color-choices">
          {FOLDER_COLORS.map((color) => (
            <Pressable
              key={color}
              accessibilityRole="button"
              accessibilityLabel={`Color ${color}`}
              onPress={() => setValue((v) => ({ ...v, color }))}
              style={[styles.swatch, { backgroundColor: color }, value.color === color && { borderColor: p.text, borderWidth: 2 }]}
            />
          ))}
        </View>
      </Sheet>
      <Sheet visible={picker === 'icon'} title="Icon" onClose={() => setPicker(null)}>
        <View style={styles.wrap} testID="folder-icon-choices">
          {FOLDER_ICONS.map((icon) => (
            <Pressable
              key={icon}
              accessibilityRole="button"
              accessibilityLabel={icon}
              onPress={() => setValue((v) => ({ ...v, icon }))}
              style={[styles.iconPick, { backgroundColor: value.icon === icon ? p.primarySoft : p.surfaceVariant }]}>
              <Icon name={icon as IconName} color={value.icon === icon ? p.primary : p.textSecondary} />
            </Pressable>
          ))}
        </View>
      </Sheet>
      <Sheet visible={picker === 'priority'} title="Priority" onClose={() => setPicker(null)}>
        <View style={styles.wrap}>
          <Chip label="None" selected={value.priority === 'none'} onPress={() => setValue((v) => ({ ...v, priority: 'none' }))} />
          {PRIORITIES.map((pr) => (
            <Chip
              key={pr}
              label={PRIORITY_LABEL[pr]}
              color={p.priority[pr]}
              selected={value.priority === pr}
              onPress={() => setValue((v) => ({ ...v, priority: pr as Priority }))}
            />
          ))}
        </View>
      </Sheet>
      <DatePickerModal
        visible={pickingDate}
        value={value.targetDate ?? null}
        today={today}
        title="Target date"
        onChange={(targetDate: DateKey) => setValue((v) => ({ ...v, targetDate }))}
        onClose={() => setPickingDate(false)}
      />
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFill },
  sheet: { borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: spacing.lg, gap: spacing.md, width: '100%', maxWidth: 560, alignSelf: 'center' },
  options: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm, minWidth: 0 },
  option: { minHeight: 44, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, paddingHorizontal: spacing.sm, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  swatch: { width: 28, height: 28, borderRadius: 14 },
  iconPick: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});
