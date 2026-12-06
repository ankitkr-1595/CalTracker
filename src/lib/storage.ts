import AsyncStorage from '@react-native-async-storage/async-storage';

import { DEFAULT_SETTINGS, type FoodEntry, type Settings, type TimeOfDay } from './types';

/**
 * Persistence boundary. Everything goes through this interface so the local
 * AsyncStorage implementation can be swapped for a remote database later
 * without touching screens or the store.
 */
export interface Repository {
  loadEntries(): Promise<FoodEntry[]>;
  saveEntries(entries: FoodEntry[]): Promise<void>;
  loadSettings(): Promise<Settings>;
  saveSettings(settings: Settings): Promise<void>;
  clear(): Promise<void>;
}

// Data from before accounts existed; adopted by the first account that logs in on this device.
const LEGACY_ENTRIES_KEY = 'caltracker:entries:v1';
const LEGACY_SETTINGS_KEY = 'caltracker:settings:v1';

async function readJson<T>(key: string): Promise<T | null> {
  const raw = await AsyncStorage.getItem(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

type LegacyReminders = { enabled?: boolean; breakfast?: TimeOfDay; lunch?: TimeOfDay; dinner?: TimeOfDay };

/** Older versions stored three fixed times; turn them into editable reminders. */
function normalizeReminders(
  stored: Partial<Settings['reminders']> | LegacyReminders | undefined,
): Settings['reminders'] {
  const defaults = DEFAULT_SETTINGS.reminders;
  if (!stored) return defaults;
  if ('items' in stored && Array.isArray(stored.items)) {
    return { enabled: stored.enabled ?? defaults.enabled, items: stored.items };
  }
  const legacy = stored as LegacyReminders;
  return {
    enabled: legacy.enabled ?? defaults.enabled,
    items: defaults.items.map((r) => ({
      ...r,
      time: legacy[r.mealType as 'breakfast' | 'lunch' | 'dinner'] ?? r.time,
    })),
  };
}

/** Fills in defaults and upgrades older saved shapes. */
export function normalizeSettings(stored: Partial<Settings> | null | undefined): Settings {
  return {
    ...DEFAULT_SETTINGS,
    ...stored,
    goals: { ...DEFAULT_SETTINGS.goals, ...stored?.goals },
    reminders: normalizeReminders(stored?.reminders),
  };
}

/** This device's copy of one account's data; synced to Supabase by `sync.ts`. */
export function localRepositoryFor(userId: string): Repository {
  const ENTRIES_KEY = `${LEGACY_ENTRIES_KEY}:${userId}`;
  const SETTINGS_KEY = `${LEGACY_SETTINGS_KEY}:${userId}`;
  return {
    async loadEntries() {
      const entries = (await readJson<FoodEntry[]>(ENTRIES_KEY)) ?? [];
      // Entries logged before fiber was tracked have no fiber value.
      return entries.map((e) => ({ ...e, fiber: e.fiber ?? 0 }));
    },
    async saveEntries(entries) {
      await AsyncStorage.setItem(ENTRIES_KEY, JSON.stringify(entries));
    },
    async loadSettings() {
      return normalizeSettings(await readJson<Partial<Settings>>(SETTINGS_KEY));
    },
    async saveSettings(settings) {
      await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    },
    async clear() {
      await AsyncStorage.multiRemove([ENTRIES_KEY, SETTINGS_KEY]);
    },
  };
}

/**
 * Moves data saved before accounts existed into this account's storage, if the
 * account has none yet on this device. Returns true when something was adopted,
 * so the caller can upload it.
 */
export async function adoptLegacyData(userId: string): Promise<boolean> {
  const [[, legacyEntries], [, legacySettings], [, ownEntries], [, ownSettings]] = await AsyncStorage.multiGet([
    LEGACY_ENTRIES_KEY,
    LEGACY_SETTINGS_KEY,
    `${LEGACY_ENTRIES_KEY}:${userId}`,
    `${LEGACY_SETTINGS_KEY}:${userId}`,
  ]);
  if (!legacyEntries && !legacySettings) return false;
  if (!ownEntries && !ownSettings) {
    const moves: [string, string][] = [];
    if (legacyEntries) moves.push([`${LEGACY_ENTRIES_KEY}:${userId}`, legacyEntries]);
    if (legacySettings) moves.push([`${LEGACY_SETTINGS_KEY}:${userId}`, legacySettings]);
    await AsyncStorage.multiSet(moves);
  }
  await AsyncStorage.multiRemove([LEGACY_ENTRIES_KEY, LEGACY_SETTINGS_KEY]);
  return !ownEntries && !ownSettings;
}
