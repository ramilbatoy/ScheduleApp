import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Agenda } from '@/domain/models';
import { compareAgenda, sortAgendaItems } from '@/domain/services/agendaService';
import { agendaAppearsCompleted } from '@/domain/services/subtaskService';
import { AgendaRow } from '@/ui/components/AgendaRow';
import { EventDayCard } from '@/ui/components/EventDayCard';
import { type ListLayout } from '@/ui/components/ViewLayoutToggle';
import { AppText, Icon } from '@/ui/components/primitives';
import { useFolderGridColumns } from '@/ui/hooks/useFolderGridColumns';
import { folderGridCellStyle, folderGridListStyle, folderGridWrapStyle } from '@/ui/layout/folderGrid';
import { useTheme } from '@/ui/hooks';
import { radius, spacing } from '@/ui/theme';

/** Split a day slice into Events → Tasks → Completed (mockup order). */
export function splitDayAgendaSections(items: readonly Agenda[]): {
  events: Agenda[];
  tasks: Agenda[];
  completed: Agenda[];
} {
  const events: Agenda[] = [];
  const tasks: Agenda[] = [];
  const completed: Agenda[] = [];
  for (const a of items) {
    if (a.occurrence.status === 'cancelled') continue;
    if (agendaAppearsCompleted(a) || a.occurrence.status === 'completed') {
      completed.push(a);
      continue;
    }
    if (a.task.kind === 'event') events.push(a);
    else tasks.push(a);
  }
  // Events by start time; Tasks by priority (then time); Completed keep time order.
  return {
    events: [...events].sort(compareAgenda),
    tasks: sortAgendaItems(tasks, 'priority'),
    completed: [...completed].sort(compareAgenda),
  };
}

function CollapsibleSection({
  title,
  count,
  defaultOpen,
  testID,
  muted,
  children,
}: {
  title: string;
  count: number;
  defaultOpen: boolean;
  testID: string;
  /** Completed header uses muted grey (completed.jpeg / day-folder.jpeg). */
  muted?: boolean;
  children: ReactNode;
}) {
  const p = useTheme();
  const [open, setOpen] = useState(defaultOpen);
  if (count <= 0) return null;
  return (
    <View style={{ gap: spacing.sm }} testID={testID}>
      <Pressable
        testID={`${testID}-toggle`}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${open ? 'Collapse' : 'Expand'} ${title}`}
        onPress={() => setOpen((v) => !v)}
        style={styles.sectionHeader}>
        <AppText variant="heading" color={muted ? p.textSecondary : p.text} testID={`${testID}-title`}>
          {title} ({count})
        </AppText>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} color={muted ? (p.scheme === 'dark' ? '#A8AEBE' : '#8A91A4') : p.textSecondary} />
      </Pressable>
      {open ? children : null}
    </View>
  );
}

function AgendaGridList({
  items,
  testPrefix,
  layout,
  showDate,
  completedTone,
  eventCards,
}: {
  items: Agenda[];
  testPrefix: string;
  layout: ListLayout;
  showDate?: (a: Agenda) => boolean;
  completedTone?: boolean;
  /** Day Events section: lavender time-block cards (day-ui.jpeg). */
  eventCards?: boolean;
}) {
  const { columns, onGridLayout, compact, showGrid } = useFolderGridColumns(layout);
  return (
    <View
      style={showGrid ? folderGridWrapStyle() : folderGridListStyle()}
      onLayout={onGridLayout}
      testID={showGrid ? `${testPrefix}-grid` : undefined}>
      {items.map((a, i) => (
        <View key={a.occurrence.id} style={showGrid ? folderGridCellStyle(columns) : { minWidth: 0 }}>
          {eventCards && a.task.kind === 'event' && !completedTone ? (
            <EventDayCard a={a} testID={`${testPrefix}-${i}`} />
          ) : (
            <AgendaRow
              a={a}
              compact={compact}
              showDate={showDate?.(a)}
              completedTone={completedTone}
              lineMeta
              testID={`${testPrefix}-${i}`}
            />
          )}
        </View>
      ))}
    </View>
  );
}

/**
 * NeoPlanner 2.0 Day listing: Events → Tasks → Completed.
 * Tasks start collapsed (subtasks behind chevron). Completed starts collapsed.
 */
export function DayAgendaSections({
  items,
  layout = 'list',
  showDate,
  testID = 'day-sections',
}: {
  items: readonly Agenda[];
  layout?: ListLayout;
  showDate?: (a: Agenda) => boolean;
  testID?: string;
}) {
  const { events, tasks, completed } = splitDayAgendaSections(items);
  if (!events.length && !tasks.length && !completed.length) return null;
  return (
    <View style={{ gap: spacing.md }} testID={testID}>
      <CollapsibleSection title="Events" count={events.length} defaultOpen testID={`${testID}-events`}>
        <AgendaGridList items={events} testPrefix={`${testID}-event`} layout={layout} showDate={showDate} eventCards />
      </CollapsibleSection>
      <CollapsibleSection title="Tasks" count={tasks.length} defaultOpen testID={`${testID}-tasks`}>
        <AgendaGridList items={tasks} testPrefix={`${testID}-task`} layout={layout} showDate={showDate} />
      </CollapsibleSection>
      <CollapsibleSection title="Completed" count={completed.length} defaultOpen={false} muted testID={`${testID}-completed`}>
        <AgendaGridList
          items={completed}
          testPrefix={`${testID}-done`}
          layout={layout}
          showDate={showDate}
          completedTone
        />
      </CollapsibleSection>
    </View>
  );
}

const styles = StyleSheet.create({
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs,
    borderRadius: radius.sm,
  },
});
