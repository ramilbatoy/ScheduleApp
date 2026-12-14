import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import type { NotificationPort, PermissionState, ReminderDeliveryMode } from '../domain/ports';

const CHANNEL_PUSH = 'reminders';
const CHANNEL_ALARM = 'reminders_alarm';

function toState(p: { granted: boolean; canAskAgain?: boolean; status?: string }): PermissionState {
  if (p.granted) return 'granted';
  if (p.status === 'undetermined' || p.canAskAgain) return 'undetermined';
  return 'denied';
}

let channelsReady: Promise<void> | null = null;

function ensureChannels(): Promise<void> {
  if (Platform.OS !== 'android') return Promise.resolve();
  channelsReady ??= Promise.all([
    Notifications.setNotificationChannelAsync(CHANNEL_PUSH, {
      name: 'Reminders',
      description: 'Normal push reminders for tasks and events',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#4F46E5',
      sound: 'default',
    }),
    Notifications.setNotificationChannelAsync(CHANNEL_ALARM, {
      name: 'Alarms',
      description: 'High-priority alarm reminders with sound and vibration',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 500, 250, 500, 250, 500],
      lightColor: '#DC2626',
      sound: 'default',
      enableVibrate: true,
      bypassDnd: false,
    }),
  ]).then(() => undefined);
  return channelsReady;
}

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

/** Calls `cb` with the occurrence id when the user taps one of our notifications (including cold start). */
export function subscribeToNotificationTaps(cb: (occurrenceId: string) => void): () => void {
  const handle = (r: Notifications.NotificationResponse | null) => {
    const id = r?.notification.request.content.data?.occurrenceId;
    if (typeof id === 'string' && id) cb(id);
  };
  Notifications.getLastNotificationResponseAsync().then(handle).catch(() => undefined);
  const sub = Notifications.addNotificationResponseReceivedListener(handle);
  return () => sub.remove();
}

/**
 * Android: Push → normal HIGH channel + best-effort delivery.
 * Alarm → MAX channel (sound/vibration) + exact/alarmClock when SCHEDULE_EXACT_ALARM is granted.
 * iOS: no channels; both play sound. Exact alarm APIs are unsupported.
 */
export function createNotificationPort(): NotificationPort {
  return {
    platform: Platform.OS === 'ios' ? 'ios' : 'android',
    async permission() {
      return toState(await Notifications.getPermissionsAsync());
    },
    async requestPermission() {
      await ensureChannels();
      return toState(await Notifications.requestPermissionsAsync());
    },
    async exactAlarmPermission() {
      if (Platform.OS !== 'android') return 'unsupported';
      try {
        return toState(await Notifications.getExactAlarmPermissionsAsync());
      } catch {
        return 'unsupported';
      }
    },
    async requestExactAlarmPermission() {
      if (Platform.OS !== 'android') return 'unsupported';
      try {
        return toState(await Notifications.requestExactAlarmPermissionsAsync());
      } catch {
        return 'unsupported';
      }
    },
    async schedule(n) {
      await ensureChannels();
      const mode: ReminderDeliveryMode = n.deliveryMode === 'alarm' ? 'alarm' : 'push';
      const channelId = mode === 'alarm' ? CHANNEL_ALARM : CHANNEL_PUSH;
      let delivery: Notifications.NotificationDelivery = 'bestEffort';
      if (Platform.OS === 'android' && mode === 'alarm') {
        try {
          const exact = await Notifications.getExactAlarmPermissionsAsync();
          if (exact.granted) delivery = 'alarmClock';
        } catch {
          delivery = 'bestEffort';
        }
      }
      return Notifications.scheduleNotificationAsync({
        content: {
          title: n.title,
          body: n.body,
          data: { ...n.data, deliveryMode: mode },
          sound: true,
          ...(mode === 'alarm' ? { priority: Notifications.AndroidNotificationPriority.MAX } : {}),
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: n.at,
          channelId,
          delivery,
        },
      });
    },
    async cancel(id) {
      await Notifications.cancelScheduledNotificationAsync(id);
    },
  };
}
