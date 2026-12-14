import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppStore, type EventsDetailChrome } from '@/state/appStore';
import { AppText, Icon, IconButton } from '@/ui/components/primitives';
import { useTheme } from '@/ui/hooks';
import { APP_HEADER_ROW } from '@/ui/components/AppHeader';
import { radius, spacing } from '@/ui/theme';

/** Replaces the NeoPlanner bar while an Events drill-down is open. */
export function EventsDetailHeader({ detail }: { detail: EventsDetailChrome }) {
  const p = useTheme();
  const insets = useSafeAreaInsets();
  const requestBack = useAppStore((s) => s.requestEventsBack);
  const requestSearch = useAppStore((s) => s.requestEventsSearch);

  return (
    <View
      testID="events-detail-header"
      accessibilityRole="header"
      style={{ backgroundColor: p.surface, borderBottomColor: p.border, borderBottomWidth: 1 }}>
      <View style={{ height: insets.top }} />
      <View style={{ height: APP_HEADER_ROW, flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.xs, gap: spacing.xs }}>
        <IconButton icon="chevron-back" label="Back" color={p.text} onPress={requestBack} testID="events-back" />
        {detail.dot ? (
          <View
            testID="events-header-dot"
            style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: detail.dot, marginRight: 2 }}
          />
        ) : (
          <View
            style={{
              width: 36,
              height: 36,
              borderRadius: radius.md,
              backgroundColor: detail.bubble,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <Icon name={detail.icon} size={18} color={detail.iconColor} />
          </View>
        )}
        <AppText variant="title" numberOfLines={1} testID="events-view-title" style={{ fontWeight: '700', flexShrink: 1 }}>
          {detail.title}
        </AppText>
        <View
          style={{
            minWidth: 28,
            height: 28,
            paddingHorizontal: 8,
            borderRadius: radius.pill,
            backgroundColor: p.surfaceVariant,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <AppText variant="caption" testID="events-view-count" style={{ fontWeight: '700' }}>
            {detail.count}
          </AppText>
        </View>
        <View style={{ flex: 1 }} />
        {detail.showSearch ? (
          <IconButton icon="search" label="Search" onPress={requestSearch} testID="events-header-search" />
        ) : null}
      </View>
    </View>
  );
}
