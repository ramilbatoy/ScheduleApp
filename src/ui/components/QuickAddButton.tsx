import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import type { DateKey, ItemKind } from '@/domain/models';
import { CreateChoiceModal } from '@/ui/components/CreateChoiceModal';
import { CreateItemModal } from '@/ui/components/CreateItemModal';

import { useTheme } from '../hooks';

/** Floating quick-add; opens Create New as an overlay (does not navigate away). */
export function QuickAddButton({ date, kind, folderId }: { date?: DateKey; kind?: 'task' | 'event'; folderId?: string }) {
  const p = useTheme();
  const [choiceOpen, setChoiceOpen] = useState(false);
  const [createKind, setCreateKind] = useState<ItemKind | null>(null);

  function openCreate(nextKind: ItemKind) {
    setChoiceOpen(false);
    setCreateKind(nextKind);
  }

  return (
    <>
      <Pressable
        testID="quick-add-fab"
        accessibilityRole="button"
        accessibilityLabel="Create new"
        onPress={() => {
          if (kind === 'task' || kind === 'event') openCreate(kind);
          else setChoiceOpen(true);
        }}
        style={({ pressed }) => [
          styles.fab,
          {
            backgroundColor: p.primary,
            opacity: pressed ? 0.85 : 1,
            shadowColor: p.scheme === 'dark' ? '#000000' : p.text,
          },
        ]}>
        <Ionicons name="add" size={30} color={p.onPrimary} />
      </Pressable>
      <CreateChoiceModal
        visible={choiceOpen}
        onClose={() => setChoiceOpen(false)}
        onChoose={openCreate}
      />
      <CreateItemModal
        visible={!!createKind}
        kind={createKind ?? 'task'}
        date={date}
        folderId={folderId}
        onClose={() => setCreateKind(null)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 20,
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
});
