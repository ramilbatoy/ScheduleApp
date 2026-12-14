import { Pressable, StyleSheet, View } from 'react-native';

import { formatTime } from '@/domain/dates';
import type { Agenda } from '@/domain/models';
import { displayTitle } from '@/domain/services/agendaService';
import { useAppStore } from '@/state/appStore';
import { AppText, Icon } from '@/ui/components/primitives';
import { useTheme } from '@/ui/hooks';
import { radius, spacing } from '@/ui/theme';

function durationLabel(a: Agenda): string | null {
  if (a.task.allDay || !a.occurrence.startTime || !a.occurrence.endTime) return null;
  const [sh, sm] = a.occurrence.startTime.split(':').map(Number);
  const [eh, em] = a.occurrence.endTime.split(':').map(Number);
  const mins = eh * 60 + em - (sh * 60 + sm);
  if (mins <= 0) return null;
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

/**
 * Day/Week event row (day-ui.jpeg / completed.jpeg): lavender card with
 * time block on the left, title + location/duration meta, calendar icon.
 */
export function EventDayCard({ a, testID }: { a: Agenda; testID?: string }) {
  const p = useTheme();
  const title = displayTitle(a);
  const timeBlock = a.task.allDay ? 'All day' : a.occurrence.startTime ? formatTime(a.occurrence.startTime) : '—';
  const dur = durationLabel(a);
  const metaBits = [a.task.location, dur].filter(Boolean);
  const meta = metaBits.join(' • ');
  const tint = a.category?.color ?? p.primary;

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={() => useAppStore.getState().openEventSheet(a.occurrence.id)}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: `${tint}14`,
          borderColor: `${tint}40`,
          opacity: pressed ? 0.85 : 1,
        },
      ]}>
      <View style={[styles.timeBlock, { backgroundColor: `${tint}22` }]}>
        <AppText variant="caption" color={tint} style={styles.timeText} numberOfLines={2}>
          {timeBlock}
        </AppText>
      </View>
      <View style={styles.body}>
        <AppText variant="heading" numberOfLines={2} style={{ fontWeight: '700' }}>
          {title}
        </AppText>
        {meta ? (
          <View style={styles.metaRow}>
            <Icon name={a.task.location ? 'location-outline' : 'videocam-outline'} size={14} color={p.textSecondary} />
            <AppText variant="caption" muted numberOfLines={2} style={{ flex: 1 }}>
              {meta}
            </AppText>
          </View>
        ) : a.category ? (
          <View style={styles.metaRow}>
            <View style={[styles.dot, { backgroundColor: a.category.color }]} />
            <AppText variant="caption" muted>
              {a.category.name}
            </AppText>
          </View>
        ) : null}
      </View>
      <Icon name="calendar-outline" size={18} color={tint} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: spacing.sm,
    paddingRight: spacing.md,
    paddingLeft: spacing.xs,
    minHeight: 64,
  },
  timeBlock: {
    minWidth: 72,
    maxWidth: 84,
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'stretch',
  },
  timeText: { fontWeight: '700', textAlign: 'center' },
  body: { flex: 1, minWidth: 0, gap: 2 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
