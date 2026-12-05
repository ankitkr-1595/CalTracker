import Constants, { ExecutionEnvironment } from 'expo-constants';
import type * as NotificationsModule from 'expo-notifications';
import { Platform } from 'react-native';

import { addDays, toDateKey } from './date';
import type { FoodEntry, MealReminder, MealType, Settings, TimeOfDay } from './types';

// Local notifications only (no push server needed). They are re-planned every
// time data changes, so reminders for meals you've already logged are skipped.

/** Expo Go on Android dropped expo-notifications (SDK 53+); importing it there throws. */
export const isExpoGoAndroid =
  Platform.OS === 'android' && Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

export const notificationsSupported = (Platform.OS === 'ios' || Platform.OS === 'android') && !isExpoGoAndroid;

// Loaded only where it works, so the app still runs in Expo Go on Android (without reminders).
const Notifications: typeof NotificationsModule | null = notificationsSupported
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('expo-notifications')
  : null;

const CHANNEL_ID = 'reminders';
const DAYS_AHEAD = 7;

if (Notifications) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: false,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (!Notifications) return false;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Meal reminders',
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  const result = await Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowBadge: false, allowSound: true },
  });
  return result.granted;
}

const MEAL_EMOJI: Record<MealType, string> = { breakfast: '🍳', lunch: '🥗', dinner: '🍝', snack: '🍎' };
const MEAL_BODY: Record<MealType, string> = {
  breakfast: 'Snap a photo and it takes seconds.',
  lunch: 'Snap a photo and it takes seconds.',
  dinner: 'Log it to close out your day.',
  snack: 'Quick snap, and your macros stay accurate.',
};

export function reminderCopy(r: Pick<MealReminder, 'label' | 'mealType'>) {
  const label = r.label.trim() || r.mealType;
  return {
    title: `Have you tracked your ${label.toLowerCase()} yet? ${MEAL_EMOJI[r.mealType]}`,
    body: MEAL_BODY[r.mealType],
  };
}

function at(day: Date, time: TimeOfDay) {
  const d = new Date(day);
  d.setHours(time.hour, time.minute, 0, 0);
  return d;
}

type Planned = { date: Date; title: string; body: string };

export function planNotifications(settings: Settings, entries: FoodEntry[], streak: number, now = new Date()) {
  const planned: Planned[] = [];
  const today = toDateKey(now);
  const loggedToday = new Set(entries.filter((e) => e.date === today).map((e) => e.mealType));
  const hasLoggedToday = entries.some((e) => e.date === today);

  for (let offset = 0; offset < DAYS_AHEAD; offset++) {
    const day = addDays(now, offset);

    if (settings.reminders.enabled) {
      for (const reminder of settings.reminders.items) {
        if (!reminder.enabled) continue;
        if (offset === 0 && loggedToday.has(reminder.mealType)) continue;
        planned.push({ date: at(day, reminder.time), ...reminderCopy(reminder) });
      }
    }

    if (settings.streakNotifications) {
      if (offset === 0 && !hasLoggedToday && streak > 0) {
        planned.push({
          date: at(day, { hour: 20, minute: 30 }),
          title: `🔥 Your ${streak}-day streak is on the line`,
          body: 'Log one meal before midnight to keep it alive.',
        });
      }
      if (offset === 1 && hasLoggedToday && streak > 0) {
        planned.push({
          date: at(day, { hour: 9, minute: 0 }),
          title: `🔥 ${streak}-day streak!`,
          body: "You're on a roll. Keep it going today.",
        });
      }
    }
  }

  return planned.filter((p) => p.date.getTime() > now.getTime() + 60_000);
}

export async function syncNotifications(settings: Settings, entries: FoodEntry[], streak: number) {
  if (!Notifications) return;
  const { granted } = await Notifications.getPermissionsAsync();
  await Notifications.cancelAllScheduledNotificationsAsync();
  if (!granted) return;

  for (const p of planNotifications(settings, entries, streak)) {
    await Notifications.scheduleNotificationAsync({
      content: { title: p.title, body: p.body },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: p.date,
        channelId: CHANNEL_ID,
      },
    });
  }
}

export async function sendTestNotification() {
  if (!Notifications || !(await requestNotificationPermission())) return false;
  await Notifications.scheduleNotificationAsync({
    content: { title: 'Have you tracked your lunch yet? 🥗', body: 'This is what reminders look like.' },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: 3,
      channelId: CHANNEL_ID,
    },
  });
  return true;
}
