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

const ENTRIES_KEY = 'caltracker:entries:v1';
const SETTINGS_KEY = 'caltracker:settings:v1';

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
function normalizeReminders(stored: Partial<Settings['reminders']> | LegacyReminders | undefined): Settings['reminders'] {
  const defaults = DEFAULT_SETTINGS.reminders;
  if (!stored) return defaults;
  if ('items' in stored && Array.isArray(stored.items)) {
    return { enabled: stored.enabled ?? defaults.enabled, items: stored.items };
  }
  const legacy = stored as LegacyReminders;
  return {
    enabled: legacy.enabled ?? defaults.enabled,
    items: defaults.items.map((r) => ({ ...r, time: legacy[r.mealType as 'breakfast' | 'lunch' | 'dinner'] ?? r.time })),
  };
}

export const localRepository: Repository = {
  async loadEntries() {
    const entries = (await readJson<FoodEntry[]>(ENTRIES_KEY)) ?? [];
    // Entries logged before fiber was tracked have no fiber value.
    return entries.map((e) => ({ ...e, fiber: e.fiber ?? 0 }));
  },
  async saveEntries(entries) {
    await AsyncStorage.setItem(ENTRIES_KEY, JSON.stringify(entries));
  },
  async loadSettings() {
    const stored = await readJson<Partial<Settings>>(SETTINGS_KEY);
    return {
      ...DEFAULT_SETTINGS,
      ...stored,
      goals: { ...DEFAULT_SETTINGS.goals, ...stored?.goals },
      reminders: normalizeReminders(stored?.reminders),
    };
  },
  async saveSettings(settings) {
    await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  },
  async clear() {
    await AsyncStorage.multiRemove([ENTRIES_KEY, SETTINGS_KEY]);
  },
};
