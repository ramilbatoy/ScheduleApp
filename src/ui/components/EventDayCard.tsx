import { Pressable, StyleSheet, View } from 'react-native';

import { combineDateTime, formatTime } from '@/domain/dates';
import type { Agenda } from '@/domain/models';
import { displayTitle } from '@/domain/services/agendaService';
import { agendaAppearsCompleted } from '@/domain/services/subtaskService';
import { useAppStore } from '@/state/appStore';
import { AppText, Icon } from '@/ui/components/primitives';
import { useTheme } from '@/ui/hooks';
import { radius, spacing } from '@/ui/theme';

/** Time spent: end date/time minus start date/time. Same-day end before start is not a duration. */
export function eventSpentLabel(a: Agenda): string | null {
  if (a.task.allDay || !a.occurrence.startTime || !a.occurrence.endTime) return null;
  const endDate = a.occurrence.endDate ?? a.occurrence.date;
  const start = combineDateTime(a.occurrence.date, a.occurrence.startTime);
  const end = combineDateTime(endDate, a.occurrence.endTime);
  const mins = Math.round((end.getTime() - start.getTime()) / 60000);
  if (mins <= 0) return null;
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  const rem = mins % 60;
  if (hours < 24) return rem ? `${hours}h ${rem}m` : `${hours}h`;
  const days = Math.floor(hours / 24);
  const rh = hours % 24;
  if (!rh && !rem) return `${days}d`;
  if (!rem) return `${days}d ${rh}h`;
  return rh ? `${days}d ${rh}h ${rem}m` : `${days}d ${rem}m`;
}

function TimeStack({ label, color }: { label: string; color: string }) {
  const [clock, suffix] = label.split(' ');
  if (!suffix) {
    return (
      <AppText variant="caption" color={color} style={styles.timeText} numberOfLines={2}>
        {label}
      </AppText>
    );
  }
  return (
    <View style={{ alignItems: 'center' }}>
      <AppText color={color} style={styles.timeHour} numberOfLines={1}>
        {clock}
      </AppText>
      <AppText color={color} style={styles.timeSuffix} numberOfLines={1}>
        {suffix}
      </AppText>
    </View>
  );
}

/**
 * Day/Week/Month event row (eventlist.png): grey card border, time with no
 * fill, and a vertical rule between the time and the rest of the row.
 * Completed events are grey throughout.
 */
export function EventDayCard({ a, testID }: { a: Agenda; testID?: string }) {
  const p = useTheme();
  const title = displayTitle(a);
  const timeBlock = a.task.allDay ? 'All day' : a.occurrence.startTime ? formatTime(a.occurrence.startTime) : '—';
  const dur = eventSpentLabel(a);
  const place = a.task.location?.trim() || null;
  const meta = [place, dur].filter(Boolean).join(' • ');
  const meet = !!place && /https?:|meet\.google|zoom\.us|teams\.microsoft/i.test(place);
  const done = a.occurrence.status === 'completed' || agendaAppearsCompleted(a);
  const grey = p.scheme === 'dark' ? '#A8AEBE' : '#8A91A4';
  const timeColor = done ? grey : p.primary;
  const ink = done ? grey : p.text;
  const metaInk = done ? grey : p.textSecondary;
  const cardBg = done ? (p.scheme === 'dark' ? '#2C3348' : '#E6E8EE') : p.scheme === 'dark' ? '#2A3148' : '#EEF0FF';
  const cardBorder = done ? (p.scheme === 'dark' ? '#3A4158' : '#D0D4DE') : p.border;

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={() => useAppStore.getState().openEventSheet(a.occurrence.id)}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: cardBg,
          borderColor: cardBorder,
          opacity: pressed ? 0.85 : 1,
        },
      ]}>
      <View style={[styles.timeCol, { borderRightColor: cardBorder }]}>
        <TimeStack label={timeBlock} color={timeColor} />
      </View>
      <View style={styles.body}>
        <AppText variant="heading" numberOfLines={2} color={ink} style={{ fontWeight: done ? '400' : '700' }}>
          {title}
        </AppText>
        {meta ? (
          <View style={styles.metaRow}>
            <Icon name={place ? (meet ? 'videocam-outline' : 'location-outline') : 'time-outline'} size={14} color={metaInk} />
            <AppText variant="caption" color={metaInk} numberOfLines={2} style={{ flex: 1 }}>
              {meta}
            </AppText>
          </View>
        ) : a.category ? (
          <View style={styles.metaRow}>
            <View style={[styles.dot, { backgroundColor: done ? grey : a.category.color }]} />
            <AppText variant="caption" color={metaInk}>
              {a.category.name}
            </AppText>
          </View>
        ) : null}
      </View>
      <View
        style={{
          width: 32,
          height: 32,
          borderRadius: 8,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: done ? 'transparent' : p.scheme === 'dark' ? '#343C56' : '#E2E6FF',
        }}>
        <Icon name="calendar-outline" size={20} color={metaInk} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    paddingVertical: spacing.sm,
    paddingRight: spacing.md,
    paddingLeft: spacing.sm,
    minHeight: 64,
  },
  timeCol: {
    width: 58,
    paddingRight: spacing.sm,
    marginRight: spacing.xs,
    borderRightWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'stretch',
  },
  timeText: { fontWeight: '700', textAlign: 'center' },
  timeHour: { fontWeight: '700', fontSize: 18, lineHeight: 22, textAlign: 'center' },
  timeSuffix: { fontWeight: '600', fontSize: 13, lineHeight: 16, textAlign: 'center' },
  body: { flex: 1, minWidth: 0, gap: 2 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
