import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import type { DateKey } from '@/domain/models';
import { CreateChoiceModal } from '@/ui/components/CreateChoiceModal';

import { useTheme } from '../hooks';

/** Floating quick-add; opens Create New (Task/Event) unless `kind` is locked. */
export function QuickAddButton({ date, kind, folderId }: { date?: DateKey; kind?: 'task' | 'event'; folderId?: string }) {
  const p = useTheme();
  const [choiceOpen, setChoiceOpen] = useState(false);

  function openQuickAdd(nextKind: 'task' | 'event') {
    setChoiceOpen(false);
    // Full New Task / New Event sheets (mockups) — not the compact quick-add composer.
    router.push({
      pathname: '/item/edit',
      params: {
        ...(date ? { date } : {}),
        kind: nextKind,
        ...(folderId ? { folderId } : {}),
      },
    });
  }

  return (
    <>
      <Pressable
        testID="quick-add-fab"
        accessibilityRole="button"
        accessibilityLabel="Create new"
        onPress={() => {
          if (kind === 'task' || kind === 'event') openQuickAdd(kind);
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
        onChoose={openQuickAdd}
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
