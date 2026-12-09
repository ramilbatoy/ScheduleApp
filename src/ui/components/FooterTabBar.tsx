import { Ionicons } from '@expo/vector-icons';
import { router, usePathname } from 'expo-router';
import type { ComponentProps } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppStore } from '@/state/appStore';
import { useTheme } from '@/ui/hooks';

/** Extra space below tab icons so labels clear Android gesture/nav bars. */
const FOOTER_EXTRA_BOTTOM = Platform.OS === 'android' ? 14 : 8;

type IconName = ComponentProps<typeof Ionicons>['name'];

type FooterItem = {
  name: 'index' | 'calendar' | 'tasks' | 'events';
  title: string;
  icon: IconName;
  iconActive: IconName;
};

/** Day / Calendar / Tasks / Events. Calendar is its own route (`/calendar`). */
const FOOTER: FooterItem[] = [
  { name: 'index', title: 'Day', icon: 'sunny-outline', iconActive: 'sunny' },
  { name: 'calendar', title: 'Calendar', icon: 'calendar-outline', iconActive: 'calendar' },
  { name: 'tasks', title: 'Tasks', icon: 'checkbox-outline', iconActive: 'checkbox' },
  { name: 'events', title: 'Events', icon: 'ticket-outline', iconActive: 'ticket' },
];

/**
 * Shared bottom tab strip. Used by the tabs layout and stack screens (item detail)
 * that should keep the Day / Calendar / Tasks / Events footer visible.
 */
export function FooterTabBar() {
  const p = useTheme();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const requestDayFocus = useAppStore((s) => s.requestDayFocus);
  const path = (pathname.split('?')[0].replace(/\/+$/, '') || '/').replace('/(tabs)', '') || '/';

  return (
    <View
      style={{
        flexDirection: 'row',
        backgroundColor: p.surface,
        borderTopColor: p.border,
        borderTopWidth: 1,
        minHeight: 64,
        paddingTop: 6,
        paddingBottom: Math.max(insets.bottom, 6) + FOOTER_EXTRA_BOTTOM,
      }}
      accessibilityRole="tablist"
      testID="footer-tabs">
      {FOOTER.map((item) => {
        const focused =
          item.name === 'index'
            ? path === '/' || path === '/index'
            : path === `/${item.name}` || path.startsWith(`/${item.name}/`);
        const color = focused ? p.primary : p.textSecondary;
        const icon = focused ? item.iconActive : item.icon;
        const testID = item.name === 'index' ? 'tab-index' : `tab-${item.name}`;

        return (
          <Pressable
            key={item.name}
            testID={testID}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={item.title}
            onPress={() => {
              if (item.name === 'index') {
                requestDayFocus();
                router.navigate('/');
                return;
              }
              router.navigate(`/${item.name}` as '/calendar' | '/tasks' | '/events');
            }}
            style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, paddingVertical: 4 }}>
            <Ionicons name={icon} color={String(color)} size={24} />
            <Text style={{ fontSize: 11, fontWeight: '600', lineHeight: 14, color: String(color) }}>{item.title}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
