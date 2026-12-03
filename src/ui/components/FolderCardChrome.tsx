import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { folderChrome } from '@/ui/folderCardPaint';
import { radius, spacing } from '@/ui/theme';
import { useTheme } from '@/ui/hooks';

import { AppText, Icon, type IconName } from './primitives';

export type FolderCardChromeProps = {
  name: string;
  color: string;
  icon: string;
  /** 0–100 progress fill. */
  percent: number;
  /** Counts / range line, e.g. "Today 2/5 completed · 40%". */
  summary: string;
  priorityLabel: string;
  priorityColor: string;
  /** Target / due phrase; omit or empty for “No target”. */
  targetText?: string | null;
  targetUrgent?: boolean;
  statusLabel?: string | null;
  /** Slightly tighter chrome when the card sits in a multi-column grid. */
  compact?: boolean;
  /** Title wraps up to this many lines (default 2 — not aggressive 1-line truncation). */
  titleLines?: number;
  /** Simple: one to-do line under the bar. Advance: full summary and meta. */
  detail?: 'simple' | 'advance';
  /** Incomplete count shown as “4 To-do” in simple view. */
  todoCount?: number;
  /** List view puts the date range on the same row as priority and overdue. */
  metaInline?: boolean;
  dateRangeText?: string | null;
  overdueText?: string | null;
  /** Dark ink for the light-grey folder body so text stays readable in dark theme. */
  ink?: { text: string; muted: string; track: string };
  testID?: string;
  /**
   * Folder icon + title → details (sibling pressables; not nested under expand).
   * When set with onPressHeader, expand stays on the chevron / summary body.
   */
  onOpen?: () => void;
  /** Expand/collapse or navigate when onOpen is absent. Chevron + summary use this when both are set. */
  onPressHeader?: () => void;
  headerAccessibilityLabel?: string;
  headerExpanded?: boolean;
  trailing?: ReactNode;
  /** Upper-right Completed label when every task and subtask in the folder is done. */
  showCompleted?: boolean;
  children?: ReactNode;
};

/**
 * Shared 2-row folder card chrome (icon+title | progress+meta).
 * Used by Day/Week/Month folder groups, Folder page, and Tasks Group-by-Folder.
 * Icon/title open and header toggle stay sibling pressables (no nested web buttons).
 */
export function FolderCardChrome({
  name,
  icon,
  percent,
  summary,
  priorityLabel,
  priorityColor,
  targetText,
  targetUrgent = false,
  statusLabel,
  compact = false,
  titleLines = 2,
  detail = 'advance',
  todoCount = 0,
  metaInline = false,
  dateRangeText,
  overdueText,
  testID,
  onOpen,
  onPressHeader,
  headerAccessibilityLabel,
  headerExpanded,
  trailing,
  showCompleted = false,
  children,
}: FolderCardChromeProps) {
  const p = useTheme();
  const chrome = folderChrome(p.scheme);
  const completedBadge = showCompleted ? (
    <AppText
      variant="caption"
      color={p.success}
      testID={testID ? `${testID}-completed` : undefined}
      style={{ flexShrink: 0, fontWeight: '600' }}>
      Completed
    </AppText>
  ) : null;
  const iconBox = compact ? 32 : 40;
  const barH = compact ? 4 : 6;
  const gap = compact ? spacing.xs : spacing.sm;
  const rowGap = compact ? spacing.sm : spacing.md;

  const showPriority = priorityLabel.trim().length > 0 && priorityLabel.toLowerCase() !== 'none';
  const advance = detail === 'advance';
  const metaParts: { text: string; color: string; pill?: boolean }[] = [];
  if (!metaInline && showPriority) metaParts.push({ text: priorityLabel, color: priorityColor, pill: advance });
  // Omit target when unset — never show a "No target" label in folder listings.
  if (!metaInline && targetText && targetText.length && !/no target/i.test(targetText)) {
    metaParts.push({ text: targetText, color: targetUrgent ? p.overdue : chrome.muted });
  }
  if (!metaInline && statusLabel) metaParts.push({ text: statusLabel, color: chrome.muted });
  const inlineParts: { text: string; color: string; pill?: boolean }[] = [];
  if (metaInline) {
    if (dateRangeText) inlineParts.push({ text: dateRangeText, color: chrome.muted });
    if (showPriority) inlineParts.push({ text: priorityLabel, color: priorityColor, pill: advance });
    if (overdueText) inlineParts.push({ text: overdueText, color: targetUrgent ? p.overdue : chrome.muted });
    if (statusLabel) inlineParts.push({ text: statusLabel, color: chrome.muted });
  }
  const lavenderBg = p.scheme === 'dark' ? 'rgba(165, 166, 255, 0.2)' : '#E4E2FF';
  const lavenderFg = p.scheme === 'dark' ? '#C9CAFF' : '#5B56C4';
  const metaLine = (m: { text: string; color: string; pill?: boolean }, key: string) => {
    const long = m.text.length > 18 || /overdue|target/i.test(m.text);
    return m.pill ? (
      <View
        key={key}
        testID={testID && m.text === priorityLabel ? `${testID}-priority` : undefined}
        style={[styles.metaPill, { backgroundColor: lavenderBg }, long ? styles.metaBlock : null]}>
        <AppText variant="caption" color={lavenderFg} numberOfLines={3} style={styles.metaText}>
          {m.text}
        </AppText>
      </View>
    ) : (
      <AppText key={key} variant="caption" color={m.color} numberOfLines={3} style={[styles.metaText, long ? styles.metaBlock : null]}>
        {m.text}
      </AppText>
    );
  };
  const textColor = chrome.title;
  const mutedColor = chrome.muted;

  const iconEl = (
    <View
      style={{
        width: iconBox,
        height: iconBox,
        borderRadius: radius.md,
        backgroundColor: chrome.iconSoft,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}>
      <Icon name={icon as IconName} color={chrome.icon} size={compact ? 18 : 20} />
    </View>
  );

  const titleBlock = (
    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
      <AppText variant={compact ? 'label' : 'title'} numberOfLines={titleLines} color={textColor}>
        {name}
      </AppText>
    </View>
  );

  const bar = (
    <View style={{ height: barH, borderRadius: radius.sm, backgroundColor: chrome.progressTrack, overflow: 'hidden' }}>
      <View style={{ width: `${Math.max(0, Math.min(100, percent))}%`, height: barH, backgroundColor: chrome.progress, borderRadius: radius.sm }} />
    </View>
  );
  const summaryBlock = (
    <View style={{ gap: spacing.xs, minWidth: 0, width: '100%' }} testID={testID ? `${testID}-summary` : undefined}>
      {bar}
      {detail === 'simple' ? (
        <View style={styles.metaRow}>
          <AppText variant="caption" numberOfLines={3} color={mutedColor} style={styles.metaText} testID={testID ? `${testID}-todo` : undefined}>
            {todoCount} To-do
          </AppText>
          {showPriority ? (
            <AppText variant="caption" color={priorityColor} numberOfLines={3} style={styles.metaText} testID={testID ? `${testID}-priority` : undefined}>
              {priorityLabel}
            </AppText>
          ) : null}
        </View>
      ) : (
        <>
          <AppText variant="caption" numberOfLines={3} color={mutedColor} style={styles.metaText} testID={testID ? `${testID}-range` : undefined}>
            {summary}
          </AppText>
          {metaInline ? (
            <View style={styles.metaRow} testID={testID ? `${testID}-meta` : undefined}>
              {inlineParts.map((m) => metaLine(m, `${m.text}-${m.color}`))}
            </View>
          ) : (
            <View style={styles.metaRow}>
              {metaParts.map((m) => metaLine(m, `${m.text}-${m.color}`))}
            </View>
          )}
        </>
      )}
    </View>
  );

  const expandState = headerExpanded === undefined ? undefined : { expanded: headerExpanded };
  /** Icon + name open details; chevron/summary keep expand when both handlers exist. */
  const splitOpenAndExpand = !!(onOpen && onPressHeader);
  const titleOpens = !!onOpen;
  const titleExpands = !onOpen && !!onPressHeader;

  return (
    <View style={{ gap, minWidth: 0 }} testID={testID ? `${testID}-chrome` : undefined}>
      {/* Row 1: icon · title · trailing — siblings, not nested buttons */}
      <View style={{ flexDirection: 'row', gap: rowGap, alignItems: 'center' }}>
        {onOpen ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Open folder details for ${name}`}
            onPress={onOpen}
            testID={testID ? `${testID}-open` : undefined}
            hitSlop={4}>
            {iconEl}
          </Pressable>
        ) : (
          iconEl
        )}
        {titleOpens ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Open folder details for ${name}`}
            onPress={onOpen}
            testID={testID ? `${testID}-title` : undefined}
            style={{ flex: 1, minWidth: 0 }}
            hitSlop={4}>
            {titleBlock}
          </Pressable>
        ) : titleExpands ? (
          <Pressable
            accessibilityRole="button"
            accessibilityState={expandState}
            accessibilityLabel={headerAccessibilityLabel ?? name}
            onPress={onPressHeader}
            testID={testID ? `${testID}-toggle` : undefined}
            style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            {titleBlock}
            {completedBadge}
            {trailing}
          </Pressable>
        ) : (
          <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            {titleBlock}
            {!splitOpenAndExpand ? completedBadge : null}
            {!splitOpenAndExpand ? trailing : null}
          </View>
        )}
        {splitOpenAndExpand && (completedBadge || trailing) ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexShrink: 0 }}>
            {completedBadge}
            {trailing ? (
              <Pressable
                accessibilityRole="button"
                accessibilityState={expandState}
                accessibilityLabel={headerAccessibilityLabel ?? `${name} expand`}
                onPress={onPressHeader}
                testID={testID ? `${testID}-toggle` : undefined}
                hitSlop={4}
                style={{ flexShrink: 0 }}>
                {trailing}
              </Pressable>
            ) : null}
          </View>
        ) : titleOpens && (completedBadge || trailing) ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexShrink: 0 }}>
            {completedBadge}
            {trailing}
          </View>
        ) : null}
      </View>
      {/* Row 2: progress + meta — expand when split; open-only leaves summary static */}
      {onPressHeader ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={expandState}
          accessibilityLabel={headerAccessibilityLabel ?? `${name} summary`}
          onPress={onPressHeader}
          testID={testID ? `${testID}-summary-press` : undefined}
          style={styles.summaryPress}>
          {summaryBlock}
        </Pressable>
      ) : (
        summaryBlock
      )}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  summaryPress: { minWidth: 0, width: '100%' },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: spacing.xs, width: '100%', minWidth: 0 },
  metaText: { flexShrink: 1, maxWidth: '100%', minWidth: 0 },
  metaBlock: { flexBasis: '100%', width: '100%', maxWidth: '100%' },
  metaPill: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, maxWidth: '100%', minWidth: 0, flexShrink: 1 },
});
