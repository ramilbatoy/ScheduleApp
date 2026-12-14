import { useRef, useState } from 'react';
import { PanResponder, Pressable, StyleSheet, View } from 'react-native';
import { startOfWeek } from 'date-fns';

import { addDaysKey, dateRange, formatDateKey, fromDateKey, toDateKey } from '@/domain/dates';
import type { Agenda, DateKey } from '@/domain/models';
import type { DaySummary } from '@/domain/services/agendaService';
import { AppText } from '@/ui/components/primitives';
import { useTheme } from '@/ui/hooks';
import { radius, spacing } from '@/ui/theme';

/** Days on each side of the selected date (window = 2*radius + 1). Kept for callers that still want a wider range. */
export const DATE_STRIP_RADIUS = 10;

/** Monday-start week, matching the Week dashboard. */
export const STRIP_WEEK_STARTS_ON = 1 as const;

/** Horizontal swipe threshold (px) to step the strip without side arrows. */
const SWIPE_THRESHOLD = 48;

/** Civil-date window centered on `selected` (inclusive). */
export function dateStripWindow(selected: DateKey, radius = DATE_STRIP_RADIUS): DateKey[] {
  return dateRange(addDaysKey(selected, -radius), addDaysKey(selected, radius));
}

/** The Monday–Sunday week that contains `selected`. */
export function visibleWeekDays(selected: DateKey, weekStartsOn: 0 | 1 = STRIP_WEEK_STARTS_ON): DateKey[] {
  const start = toDateKey(startOfWeek(fromDateKey(selected), { weekStartsOn }));
  return Array.from({ length: 7 }, (_, i) => addDaysKey(start, i));
}

export function shiftSelectedDate(selected: DateKey, dir: 1 | -1): DateKey {
  return addDaysKey(selected, dir);
}

/** Progress for the selected civil day (includes overdue projection when that day is system today). */
export function dayProgressFromAgenda(items: Agenda[]): { completed: number; total: number; carried: number } {
  const completed = items.filter((a) => a.occurrence.status === 'completed').length;
  const carried = items.filter((a) => a.occurrence.isCarriedForward && a.occurrence.status === 'pending').length;
  return { completed, total: items.length, carried };
}

type StripProps = {
  days: DateKey[];
  /** Highlighted civil day. Week mode highlights today; Day mode highlights the selected day. */
  selected?: DateKey | null;
  today: DateKey;
  summaries?: Partial<Record<DateKey, DaySummary>>;
  /** When summaries are omitted, draw a dot on today. */
  showTodayDot?: boolean;
  /** Up to three colored dots under a day (weekview.jpeg). */
  markerColors?: Partial<Record<DateKey, string[]>>;
  /** `plain` is the Week tab: no cell chrome, selected number in a primary tile. */
  appearance?: 'cells' | 'plain';
  onSelect: (date: DateKey) => void;
  onPrev: () => void;
  onNext: () => void;
  prevLabel: string;
  nextLabel: string;
  testID?: string;
  prevTestID?: string;
  nextTestID?: string;
  dayTestID?: (date: DateKey) => string;
  dotTestID?: (date: DateKey) => string;
};

/**
 * One week of day cells. NeoPlanner 2.0 removes side arrows; swipe left/right
 * (or tap a cell) navigates. Day and Week dashboards share this layout.
 */
export function WeekDayStrip({
  days,
  selected,
  today,
  summaries,
  showTodayDot = false,
  markerColors,
  appearance = 'cells',
  onSelect,
  onPrev,
  onNext,
  prevLabel,
  nextLabel,
  testID = 'week-day-strip',
  dayTestID,
  dotTestID,
}: StripProps) {
  const p = useTheme();
  const [narrow, setNarrow] = useState(false);
  const swipeLock = useRef(false);
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.2,
      onPanResponderRelease: (_e, g) => {
        if (swipeLock.current) return;
        if (g.dx <= -SWIPE_THRESHOLD) {
          swipeLock.current = true;
          onNext();
          setTimeout(() => {
            swipeLock.current = false;
          }, 250);
        } else if (g.dx >= SWIPE_THRESHOLD) {
          swipeLock.current = true;
          onPrev();
          setTimeout(() => {
            swipeLock.current = false;
          }, 250);
        }
      },
    }),
  ).current;

  return (
    <View
      style={styles.row}
      testID={testID}
      accessibilityLabel={`${prevLabel}. ${nextLabel}. Swipe to change.`}
      onLayout={(e) => {
        const w = e.nativeEvent.layout.width;
        if (w > 0) setNarrow(w < 420);
      }}
      {...pan.panHandlers}>
      <View style={styles.days}>
        {days.map((d) => {
          const isSelected = d === selected;
          const isToday = d === today;
          const hasItems = (summaries?.[d]?.total ?? 0) > 0;
          const colors = (markerColors?.[d] ?? []).slice(0, 3);
          const dot = colors.length === 0 && (hasItems || (showTodayDot && isToday));
          const plain = appearance === 'plain';
          return (
            <Pressable
              key={d}
              testID={dayTestID ? dayTestID(d) : `${testID}-day-${d}`}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={formatDateKey(d, 'EEEE, MMMM d')}
              onPress={() => onSelect(d)}
              style={({ pressed }) => [
                plain ? styles.plainCell : styles.cell,
                !plain && {
                  borderColor: isSelected ? p.primary : p.border,
                  backgroundColor: isSelected ? `${p.primary}22` : pressed ? p.surfaceVariant : p.surface,
                },
              ]}>
              <AppText
                variant="caption"
                color={plain ? (isSelected ? p.primary : p.textSecondary) : isToday ? p.primary : p.textSecondary}
                numberOfLines={1}
                style={styles.weekday}>
                {formatDateKey(d, plain || narrow ? 'EEEEE' : 'EEE')}
              </AppText>
              {plain ? (
                <View style={[styles.plainNum, { backgroundColor: isSelected ? p.primary : 'transparent' }]}>
                  <AppText variant="label" color={isSelected ? p.onPrimary : p.text} numberOfLines={1} style={styles.dayNum}>
                    {formatDateKey(d, 'd')}
                  </AppText>
                </View>
              ) : (
                <AppText variant="label" color={isSelected ? p.primary : p.text} numberOfLines={1} style={styles.dayNum}>
                  {formatDateKey(d, 'd')}
                </AppText>
              )}
              <View style={[styles.dotSlot, colors.length > 1 && styles.dotRow]}>
                {colors.length > 0
                  ? colors.map((c, i) => (
                      <View key={`${d}-${i}`} testID={i === 0 ? dotTestID?.(d) : undefined} style={[styles.dot, { backgroundColor: c }]} />
                    ))
                  : null}
                {dot ? (
                  <View
                    testID={dotTestID?.(d)}
                    style={[styles.dot, { backgroundColor: isSelected || isToday ? p.primary : p.textSecondary }]}
                  />
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

type Props = {
  selected: DateKey;
  today: DateKey;
  /** Optional per-day activity markers (occurrence totals). */
  summaries?: Partial<Record<DateKey, DaySummary>>;
  onSelect: (date: DateKey) => void;
  testID?: string;
};

/**
 * Day strip: the week containing the selected day.
 * Swipe (or tap another day) moves selection; no side arrows.
 */
export function DateStrip({ selected, today, summaries, onSelect, testID = 'date-strip' }: Props) {
  const days = visibleWeekDays(selected);
  return (
    <WeekDayStrip
      days={days}
      selected={selected}
      today={today}
      summaries={summaries}
      onSelect={onSelect}
      onPrev={() => onSelect(shiftSelectedDate(selected, -1))}
      onNext={() => onSelect(shiftSelectedDate(selected, 1))}
      prevLabel="Previous day"
      nextLabel="Next day"
      testID={testID}
    />
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 0, width: '100%', minWidth: 0 },
  days: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'stretch', gap: 4 },
  cell: {
    flex: 1,
    minWidth: 0,
    minHeight: 64,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.sm,
    paddingHorizontal: 1,
    gap: 2,
  },
  weekday: { fontSize: 12, lineHeight: 15, textAlign: 'center', width: '100%' },
  dayNum: { fontSize: 16, lineHeight: 20, textAlign: 'center' },
  plainCell: {
    flex: 1,
    minWidth: 0,
    minHeight: 64,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xs,
    gap: 2,
  },
  plainNum: { minWidth: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  dotSlot: { height: 6, justifyContent: 'center', alignItems: 'center' },
  dotRow: { flexDirection: 'row', gap: 2 },
  dot: { width: 5, height: 5, borderRadius: 2.5 },
});
