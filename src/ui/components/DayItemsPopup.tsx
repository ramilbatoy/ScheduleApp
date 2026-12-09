import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { formatDateKey } from '@/domain/dates';
import { CreateChoiceModal } from '@/ui/components/CreateChoiceModal';
import { CreateItemModal } from '@/ui/components/CreateItemModal';
import { DayAgendaSections } from '@/ui/components/DayAgendaSections';
import { AppText, Button, IconButton } from '@/ui/components/primitives';
import { useQuery, useTheme } from '@/ui/hooks';
import { useAppStore } from '@/state/appStore';
import { radius, spacing } from '@/ui/theme';
import type { ItemKind } from '@/domain/models';

/**
 * Month/Week/Calendar double-tap popup: lists ALL events and tasks for a civil date
 * (Events → Tasks → Completed), with create overlay (stay on page).
 */
export function DayItemsPopup() {
  const p = useTheme();
  const status = useAppStore((s) => s.status);
  const date = useAppStore((s) => s.dayItemsPopupDate);
  const close = useAppStore((s) => s.closeDayItemsPopup);
  const day = useQuery((s) => (date ? s.agenda.day(date) : Promise.resolve([])), [date]);
  const [choiceOpen, setChoiceOpen] = useState(false);
  const [createKind, setCreateKind] = useState<ItemKind | null>(null);
  const visible = status === 'ready' && !!date;

  if (!visible || !date) return null;

  const items = day.data ?? [];

  return (
    <>
      <Modal visible transparent animationType="fade" onRequestClose={close}>
        <View style={styles.backdrop}>
          <Pressable
            testID="day-items-backdrop"
            style={StyleSheet.absoluteFill}
            onPress={close}
            accessibilityRole="button"
            accessibilityLabel="Dismiss"
          />
          <View testID="day-items-popup" style={[styles.card, { backgroundColor: p.surface, borderColor: p.border }]}>
            <View style={styles.header}>
              <AppText variant="title" style={{ flex: 1 }} testID="day-items-title">
                {formatDateKey(date, 'EEE, MMM d')}
              </AppText>
              <IconButton testID="day-items-close" icon="close" label="Close" onPress={close} />
            </View>
            <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.md }}>
              {day.error ? <AppText color={p.error}>{day.error}</AppText> : null}
              {!day.data && !day.error ? <AppText muted>Loading…</AppText> : null}
              {day.data && items.length === 0 ? (
                <AppText muted testID="day-items-empty">
                  Nothing scheduled this day.
                </AppText>
              ) : null}
              {items.length > 0 ? <DayAgendaSections items={items} layout="list" testID="day-items-sections" /> : null}
            </ScrollView>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <Button
                testID="day-items-add"
                label="Add"
                style={{ flex: 1 }}
                onPress={() => setChoiceOpen(true)}
              />
              <Button testID="day-items-done" label="Done" tone="secondary" style={{ flex: 1 }} onPress={close} />
            </View>
          </View>
        </View>
      </Modal>
      <CreateChoiceModal
        visible={choiceOpen}
        onClose={() => setChoiceOpen(false)}
        onChoose={(kind) => {
          setChoiceOpen(false);
          setCreateKind(kind);
        }}
      />
      <CreateItemModal
        visible={!!createKind}
        kind={createKind ?? 'task'}
        date={date}
        onClose={() => {
          setCreateKind(null);
          // Keep day popup open so the user returns to the same day after create.
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,18,32,0.4)',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  card: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.lg,
    gap: spacing.md,
    maxHeight: '85%',
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
