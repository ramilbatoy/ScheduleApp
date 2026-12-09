import { addMonths, format } from 'date-fns';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { fromDateKey, nowTimeOfDay, toDateKey } from '@/domain/dates';
import type { DateKey, TimeOfDay } from '@/domain/models';
import { jumpAnchorToMonth, parseYearMonth } from '@/domain/monthTable';

import { useTheme } from '../hooks';
import { radius, spacing } from '../theme';
import { MonthGrid } from './MonthGrid';
import { AppText, Button, IconButton } from './primitives';

const MONTH_OPTIONS = [
  { value: 1, label: 'January' },
  { value: 2, label: 'February' },
  { value: 3, label: 'March' },
  { value: 4, label: 'April' },
  { value: 5, label: 'May' },
  { value: 6, label: 'June' },
  { value: 7, label: 'July' },
  { value: 8, label: 'August' },
  { value: 9, label: 'September' },
  { value: 10, label: 'October' },
  { value: 11, label: 'November' },
  { value: 12, label: 'December' },
] as const;

export function Sheet({ visible, onClose, children, title }: { visible: boolean; onClose: () => void; children: React.ReactNode; title: string }) {
  const p = useTheme();
  // Backdrop and sheet are siblings — never nest Pressables (web <button> inside <button>).
  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onClose}>
      <View style={[styles.backdrop, { backgroundColor: p.overlay }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dismiss"
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
        <View style={[styles.sheet, { backgroundColor: p.surface }]}>
          <AppText variant="title">{title}</AppText>
          {children}
        </View>
      </View>
    </Modal>
  );
}

export function DatePickerModal({
  visible,
  value,
  today,
  title = 'Pick a date',
  onChange,
  onClose,
  allDay,
  onAllDayChange,
  timeLabel,
  onTimePress,
}: {
  visible: boolean;
  value: DateKey | null;
  today: DateKey;
  title?: string;
  onChange: (d: DateKey) => void;
  onClose: () => void;
  /** When set with `onAllDayChange`, shows All Day next to Today (quick-add When). */
  allDay?: boolean;
  onAllDayChange?: (next: boolean) => void;
  /** Label for the Time button; omitted from UI when All Day is on. */
  timeLabel?: string;
  onTimePress?: () => void;
}) {
  const p = useTheme();
  const [month, setMonth] = useState(value ?? today);
  const [pick, setPick] = useState<null | 'month' | 'year'>(null);
  const showWhenExtras = typeof allDay === 'boolean' && !!onAllDayChange;
  useEffect(() => {
    if (visible) {
      setMonth(value ?? today);
      setPick(null);
    }
  }, [visible, value, today]);

  const ym = parseYearMonth(month);
  const yearOptions = useMemo(() => {
    const center = ym.year;
    return Array.from({ length: 21 }, (_, i) => {
      const y = center - 10 + i;
      return { value: y, label: String(y) };
    });
  }, [ym.year]);

  function setMonthYear(nextYear: number, nextMonth: number) {
    setMonth(jumpAnchorToMonth(month, nextYear, nextMonth));
  }

  return (
    <>
      <Sheet visible={visible && pick === null} onClose={onClose} title={title}>
        <View style={styles.monthNav}>
          <IconButton
            icon="chevron-back"
            label="Previous month"
            onPress={() => setMonth(toDateKey(addMonths(fromDateKey(month), -1)))}
            testID="goto-prev-month"
          />
          <View style={styles.monthYearPickers}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Month ${MONTH_OPTIONS[ym.month - 1]?.label}`}
              onPress={() => setPick('month')}
              testID="goto-pick-month"
              style={[styles.monthYearChip, { backgroundColor: p.surfaceVariant }]}>
              <AppText variant="heading">{format(fromDateKey(month), 'MMMM')}</AppText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Year ${ym.year}`}
              onPress={() => setPick('year')}
              testID="goto-pick-year"
              style={[styles.monthYearChip, { backgroundColor: p.surfaceVariant }]}>
              <AppText variant="heading">{String(ym.year)}</AppText>
            </Pressable>
          </View>
          <IconButton
            icon="chevron-forward"
            label="Next month"
            onPress={() => setMonth(toDateKey(addMonths(fromDateKey(month), 1)))}
            testID="goto-next-month"
          />
        </View>
        <MonthGrid
          compact
          month={month}
          selected={value}
          today={today}
          onSelect={(d) => {
            onChange(d);
            if (!showWhenExtras) onClose();
          }}
        />
        <View style={styles.whenRow}>
          <Button
            testID="goto-today"
            label="Today"
            tone="secondary"
            compact
            onPress={() => {
              onChange(today);
              if (!showWhenExtras) onClose();
            }}
          />
          {showWhenExtras ? (
            <>
              <Pressable
                testID="goto-all-day"
                accessibilityRole="switch"
                accessibilityState={{ checked: allDay }}
                accessibilityLabel="All Day"
                onPress={() => onAllDayChange(!allDay)}
                style={[
                  styles.allDayChip,
                  {
                    borderColor: allDay ? p.primary : p.border,
                    backgroundColor: allDay ? `${p.primary}22` : p.surface,
                  },
                ]}>
                <AppText variant="label" color={allDay ? p.primary : p.text}>
                  All Day
                </AppText>
              </Pressable>
              {!allDay && onTimePress ? (
                <Button
                  testID="goto-time"
                  label={timeLabel ?? 'Time'}
                  tone="secondary"
                  compact
                  icon="time-outline"
                  onPress={onTimePress}
                />
              ) : null}
            </>
          ) : null}
          <View style={{ flex: 1 }} />
          <Button label={showWhenExtras ? 'Done' : 'Cancel'} tone="ghost" compact onPress={onClose} />
        </View>
      </Sheet>
      <OptionsModal
        visible={pick === 'month'}
        title="Month"
        value={ym.month}
        options={[...MONTH_OPTIONS]}
        onChange={(m) => {
          setMonthYear(ym.year, m);
          setPick(null);
        }}
        onClose={() => setPick(null)}
      />
      <OptionsModal
        visible={pick === 'year'}
        title="Year"
        value={ym.year}
        options={yearOptions}
        onChange={(y) => {
          setMonthYear(y, ym.month);
          setPick(null);
        }}
        onClose={() => setPick(null)}
      />
    </>
  );
}

const HOURS_12 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const MINUTES_5 = Array.from({ length: 12 }, (_, i) => i * 5);
const WHEEL_LOOPS = 24;
const WHEEL_ITEM = 40;

function padLoop<T>(items: T[]): T[] {
  const out: T[] = [];
  for (let i = 0; i < WHEEL_LOOPS; i++) out.push(...items);
  return out;
}

function WheelColumn<T extends string | number>({
  items,
  value,
  testID,
  format = String,
  onChange,
}: {
  items: T[];
  value: T;
  testID: string;
  format?: (v: T) => string;
  onChange: (v: T) => void;
}) {
  const p = useTheme();
  const data = useMemo(() => padLoop(items), [items]);
  const midBase = Math.floor(WHEEL_LOOPS / 2) * items.length;
  const startIndex = midBase + Math.max(0, items.indexOf(value));
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    const t = setTimeout(() => {
      ref.current?.scrollTo({ y: startIndex * WHEEL_ITEM, animated: false });
    }, 16);
    return () => clearTimeout(t);
  }, [startIndex]);

  return (
    <View style={{ flex: 1, height: WHEEL_ITEM * 5, overflow: 'hidden' }}>
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: 4,
          right: 4,
          top: WHEEL_ITEM * 2,
          height: WHEEL_ITEM,
          borderRadius: radius.md,
          backgroundColor: p.primarySoft,
          zIndex: 1,
        }}
      />
      <ScrollView
        ref={ref}
        testID={testID}
        showsVerticalScrollIndicator={false}
        snapToInterval={WHEEL_ITEM}
        decelerationRate="fast"
        contentContainerStyle={{ paddingVertical: WHEEL_ITEM * 2 }}
        onMomentumScrollEnd={(e) => {
          const idx = Math.round(e.nativeEvent.contentOffset.y / WHEEL_ITEM);
          const item = data[((idx % data.length) + data.length) % data.length];
          if (item !== undefined) onChange(item);
        }}>
        {data.map((item, i) => {
          const selected = item === value;
          return (
            <Pressable
              key={`${String(item)}-${i}`}
              onPress={() => onChange(item)}
              style={{ height: WHEEL_ITEM, alignItems: 'center', justifyContent: 'center' }}>
              <AppText
                color={selected ? p.primary : p.textSecondary}
                style={{ fontWeight: selected ? '700' : '400', fontSize: selected ? 20 : 16 }}>
                {format(item)}
              </AppText>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

/** Infinite-feel hour/minute/AM-PM wheel (ptime.jpeg). Hours wrap 12↔1; minutes wrap. */
export function TimePickerModal({
  visible,
  value,
  title = 'Pick a time',
  onChange,
  onClose,
}: {
  visible: boolean;
  value: TimeOfDay | null;
  title?: string;
  onChange: (t: TimeOfDay) => void;
  onClose: () => void;
}) {
  const p = useTheme();
  const [hour12, setHour12] = useState(9);
  const [m, setM] = useState(0);
  const [pm, setPm] = useState(false);
  useEffect(() => {
    if (!visible) return;
    const seed = value ?? nowTimeOfDay();
    const [hh, mm] = seed.split(':').map(Number);
    const h24 = hh ?? 9;
    setPm(h24 >= 12);
    setHour12(((h24 + 11) % 12) + 1);
    const snapped = MINUTES_5.includes(mm) ? mm : Math.round(mm / 5) * 5 % 60;
    setM(snapped);
  }, [visible, value]);

  function to24(h12: number, isPm: boolean): number {
    if (h12 === 12) return isPm ? 12 : 0;
    return isPm ? h12 + 12 : h12;
  }

  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm }}>
        <WheelColumn testID="hour-wheel" items={HOURS_12} value={hour12} onChange={setHour12} />
        <AppText variant="display" color={p.primary}>
          :
        </AppText>
        <WheelColumn
          testID="minute-wheel"
          items={MINUTES_5}
          value={m}
          format={(x) => String(x).padStart(2, '0')}
          onChange={setM}
        />
        <WheelColumn
          testID="ampm-wheel"
          items={['AM', 'PM']}
          value={pm ? 'PM' : 'AM'}
          onChange={(v) => setPm(v === 'PM')}
        />
      </View>
      <View style={styles.row}>
        <Button label="Cancel" tone="ghost" compact onPress={onClose} />
        <Button
          testID="time-done"
          label="Set time"
          compact
          onPress={() => {
            const h24 = to24(hour12, pm);
            onChange(`${String(h24).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
            onClose();
          }}
        />
      </View>
    </Sheet>
  );
}

export function OptionsModal<T extends string | number | null>({
  visible,
  title,
  options,
  value,
  onChange,
  onClose,
  /** When set, selection drafts until this footer button commits (Cancel / Done). */
  confirmLabel,
}: {
  visible: boolean;
  title: string;
  options: { value: T; label: string; color?: string }[];
  value: T;
  onChange: (v: T) => void;
  onClose: () => void;
  confirmLabel?: string;
}) {
  const p = useTheme();
  const [draft, setDraft] = useState(value);
  useEffect(() => {
    if (visible) setDraft(value);
  }, [visible, value]);
  const selected = confirmLabel ? draft : value;
  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      <ScrollView style={{ maxHeight: 380 }} contentContainerStyle={{ gap: 4 }}>
        {options.map((o) => (
          <Pressable
            key={String(o.value)}
            testID={`option-${o.label}`}
            accessibilityRole="button"
            onPress={() => {
              if (confirmLabel) setDraft(o.value);
              else {
                onChange(o.value);
                onClose();
              }
            }}
            style={[styles.option, { flexDirection: 'row', gap: spacing.md }, o.value === selected && { backgroundColor: p.primarySoft }]}>
            {o.color ? <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: o.color }} /> : null}
            <AppText color={o.value === selected ? p.primary : p.text}>{o.label}</AppText>
          </Pressable>
        ))}
      </ScrollView>
      {confirmLabel ? (
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm }}>
          <Button label="Cancel" tone="ghost" compact onPress={onClose} />
          <Button
            label={confirmLabel}
            compact
            onPress={() => {
              onChange(draft);
              onClose();
            }}
          />
        </View>
      ) : (
        <Button label="Cancel" tone="ghost" compact onPress={onClose} />
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', padding: spacing.lg },
  sheet: { borderRadius: radius.xl, padding: spacing.lg, gap: spacing.md, maxWidth: 440, width: '100%', alignSelf: 'center' },
  monthNav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.xs },
  monthYearPickers: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.xs },
  monthYearChip: {
    minHeight: 36,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  row: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm },
  whenRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  allDayChip: {
    minHeight: 36,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  option: { minHeight: 44, paddingHorizontal: spacing.md, borderRadius: radius.md, justifyContent: 'center', alignItems: 'center' },
});
