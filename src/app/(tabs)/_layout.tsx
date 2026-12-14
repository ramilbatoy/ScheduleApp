import { usePathname } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { Pressable } from 'react-native';

import { useAppStore } from '@/state/appStore';
import { AppHeader } from '@/ui/components/AppHeader';
import { EventsDetailHeader } from '@/ui/components/EventsDetailHeader';
import { FooterTabBar } from '@/ui/components/FooterTabBar';
import { AppText } from '@/ui/components/primitives';
import { useTheme } from '@/ui/hooks';

/** Reachable from the drawer. Kept in the tabs navigator so the bar stays, but not shown as tabs. */
const HIDDEN_TABS: { name: string; title: string }[] = [
  { name: 'stats', title: 'Statistics' },
  { name: 'settings', title: 'Settings' },
  { name: 'projects', title: 'Folders' },
  { name: 'folder/[id]', title: 'Folder' },
];

function TabsHeader() {
  const pathname = usePathname();
  const p = useTheme();
  const calendarMonthLabel = useAppStore((s) => s.calendarMonthLabel);
  const requestCalendarGoToDate = useAppStore((s) => s.requestCalendarGoToDate);
  const eventsDetail = useAppStore((s) => s.eventsDetail);
  // Match FooterTabBar path normalization (strip group segments).
  const path = (pathname.split('?')[0].replace(/\/+$/, '') || '/').replace('/(tabs)', '') || '/';
  const onCalendar = path === '/calendar' || path.startsWith('/calendar/');
  const onEvents = path === '/events' || path.startsWith('/events/');
  if (onEvents && eventsDetail) return <EventsDetailHeader detail={eventsDetail} />;
  const right =
    onCalendar ? (
      <Pressable
        testID="header-calendar-month"
        accessibilityRole="button"
        accessibilityLabel="Go to date"
        onPress={requestCalendarGoToDate}
        style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 2, opacity: pressed ? 0.75 : 1, paddingRight: 4 }]}>
        <AppText variant="label" numberOfLines={1} style={{ maxWidth: 160 }}>
          {calendarMonthLabel ?? 'Go to date'}
        </AppText>
        <AppText color={p.textSecondary}>▾</AppText>
      </Pressable>
    ) : null;
  return <AppHeader showBack={path.includes('/folder/')} right={right} />;
}

export default function TabLayout() {
  const p = useTheme();
  return (
    <Tabs
      tabBar={() => <FooterTabBar />}
      screenOptions={{
        headerShown: true,
        header: () => <TabsHeader />,
        tabBarActiveTintColor: p.primary,
        tabBarInactiveTintColor: p.textSecondary,
      }}>
      <Tabs.Screen name="index" options={{ title: 'Day' }} />
      <Tabs.Screen name="calendar" options={{ title: 'Calendar' }} />
      <Tabs.Screen name="tasks" options={{ title: 'Tasks' }} />
      <Tabs.Screen name="events" options={{ title: 'Events' }} />
      {/*
        Statistics, Settings, and Folders stay in the tabs navigator so the bottom bar remains,
        but they are not tab items. Reach them from the drawer (Folders, Statistics, Settings).
        Do NOT use href: null — Expo Router maps that to options.hidden and TabVisibilityRedirect
        bounces the route back to the initial Day tab.
      */}
      {HIDDEN_TABS.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{
            title: t.title,
            tabBarButton: () => null,
            tabBarItemStyle: { display: 'none', width: 0, height: 0, overflow: 'hidden' },
          }}
        />
      ))}
    </Tabs>
  );
}
