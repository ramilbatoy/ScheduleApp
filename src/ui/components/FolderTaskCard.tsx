import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { isNamedPriority, type DateKey, type FolderPriority } from '@/domain/models';
import { folderTargetStatus } from '@/domain/folderProgress';
import { folderFocusId, type TaskFolderGroup } from '@/domain/taskListFolders';
import { PRIORITY_LABEL } from '@/ui/components/AgendaRow';
import { FolderCardChrome } from '@/ui/components/FolderCardChrome';
import { folderCardPaint } from '@/ui/folderCardPaint';
import { useSettings } from '@/state/appStore';
import { spacing } from '@/ui/theme';
import { useTheme } from '@/ui/hooks';

import { AppText, Card } from './primitives';

function openFolder(folderId: string, focus?: string | null) {
  router.push({
    pathname: '/folder/[id]',
    params: focus ? { id: folderId, focus } : { id: folderId },
  });
}

function targetLine(group: TaskFolderGroup, today: DateKey): { text: string; urgent: boolean } | null {
  const target = folderTargetStatus(group.folder.targetDate, today);
  if (!target.date || target.remainingDays === null) return null;
  if (target.overdue && group.percent < 100) {
    const n = Math.abs(target.remainingDays);
    return { text: `Target ${n} day${n === 1 ? '' : 's'} overdue`, urgent: true };
  }
  if (target.remainingDays === 0) return { text: 'Target today', urgent: true };
  if (target.approaching) return { text: `Target in ${target.remainingDays} day${target.remainingDays === 1 ? '' : 's'}`, urgent: false };
  return { text: `Target ${target.date}`, urgent: false };
}

/** One folder on the Tasks list. Counts are the filtered tasks inside the card, not the folder's stored progress. */
export function FolderTaskCard({
  group,
  today,
  testID,
  compact = false,
  effectivePriority,
}: {
  group: TaskFolderGroup;
  today: DateKey;
  testID?: string;
  compact?: boolean;
  effectivePriority?: FolderPriority;
}) {
  const p = useTheme();
  const detail = useSettings().folderDetailView;
  const due = targetLine(group, today);
  const focus = folderFocusId(group);
  const title = (a: (typeof group.matches)[number]) => a.occurrence.titleOverride ?? a.task.title;
  const summary = `${group.completed} completed · ${group.pending} pending · ${group.total} total`;
  const shown = effectivePriority ?? group.folder.priority;
  const named = isNamedPriority(shown);
  const paint = folderCardPaint(group.folder.status === 'completed');
  return (
    <Card
      testID={testID}
      style={{
        gap: compact ? spacing.xs : spacing.sm,
        minWidth: 0,
        overflow: 'hidden',
        backgroundColor: paint.backgroundColor,
        borderColor: paint.borderColor,
        padding: compact ? spacing.sm : spacing.lg,
      }}>
      <View
        style={{
          height: 8,
          marginTop: -(compact ? spacing.sm : spacing.lg),
          marginHorizontal: -(compact ? spacing.sm : spacing.lg),
          backgroundColor: paint.tab,
        }}
      />
      <FolderCardChrome
        name={group.folder.name}
        color={group.folder.color}
        icon={group.folder.icon}
        percent={group.percent}
        summary={summary}
        detail={detail}
        todoCount={group.pending}
        priorityLabel={named ? PRIORITY_LABEL[shown] : ''}
        priorityColor={named ? p.priority[shown] : p.textSecondary}
        ink={paint.ink}
        targetText={due?.text}
        targetUrgent={!!due?.urgent}
        compact={compact}
        titleLines={2}
        testID={testID}
        onOpen={() => openFolder(group.folder.id, focus)}
        trailing={
          <AppText variant="label" color={group.folder.color} style={{ flexShrink: 0 }}>
            {group.percent}%
          </AppText>
        }
      />
      {group.matches.length > 0
        ? group.matches.map((a) => (
            <Pressable
              key={a.occurrence.id}
              accessibilityRole="button"
              accessibilityLabel={`Open ${title(a)} in ${group.folder.name}`}
              onPress={() => openFolder(group.folder.id, a.occurrence.id)}
              style={{ minHeight: compact ? 28 : 36, justifyContent: 'center', minWidth: 0 }}>
              <AppText color={p.primary} variant={compact ? 'caption' : undefined} numberOfLines={2}>
                {title(a)}
              </AppText>
            </Pressable>
          ))
        : null}
    </Card>
  );
}
