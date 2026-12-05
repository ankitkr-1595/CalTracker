import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { todayKey } from '@/lib/date';
import { goalsOn, withGoalChange } from '@/lib/goals';
import { deleteImage } from '@/lib/images';
import { syncNotifications } from '@/lib/notifications';
import { currentStreak, dayStatus, groupByDate, proteinGoalHit, STREAK_MILESTONES, sumMacros } from '@/lib/stats';
import { localRepository as repo } from '@/lib/storage';
import { DEFAULT_SETTINGS, type FoodEntry, type Macros, type Settings } from '@/lib/types';

export type Celebration = {
  id: number;
  calories: number;
  name: string;
  calorieGoalHit: boolean;
  proteinGoalHit: boolean;
  streak: number;
  streakMilestone: boolean;
};

type NewEntry = Omit<FoodEntry, 'id' | 'createdAt' | 'date'> & { date?: string };

type AppState = {
  hydrated: boolean;
  entries: FoodEntry[];
  settings: Settings;
  totalsByDate: Map<string, Macros>;
  loggedDays: Set<string>;
  streak: number;
  celebration: Celebration | null;
  /** Photo handed from the capture screen to the review screen. */
  pendingPhotoUri: string | null;
  setPendingPhotoUri: (uri: string | null) => void;
  addEntry: (entry: NewEntry) => Promise<FoodEntry>;
  updateEntry: (id: string, patch: Partial<FoodEntry>) => Promise<void>;
  /** `keepImage` leaves the photo on disk so the delete can be undone. */
  deleteEntry: (id: string, options?: { keepImage?: boolean }) => Promise<void>;
  /** Puts a deleted entry back exactly as it was (for undo). */
  restoreEntry: (entry: FoodEntry) => Promise<void>;
  updateSettings: (patch: Partial<Settings>) => Promise<void>;
  resetAll: () => Promise<void>;
  dismissCelebration: () => void;
};

const AppContext = createContext<AppState | null>(null);

function newId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function AppStoreProvider({ children }: { children: ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [entries, setEntries] = useState<FoodEntry[]>([]);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [celebration, setCelebration] = useState<Celebration | null>(null);
  const [pendingPhotoUri, setPendingPhotoUri] = useState<string | null>(null);
  // Refs let async actions read the latest state without stale closures.
  // They are only written alongside the matching setState call.
  const entriesRef = useRef(entries);
  const settingsRef = useRef(settings);

  useEffect(() => {
    Promise.all([repo.loadEntries(), repo.loadSettings()])
      .then(([e, s]) => {
        entriesRef.current = e;
        settingsRef.current = s;
        setEntries(e);
        setSettings(s);
      })
      .finally(() => setHydrated(true));
  }, []);

  const totalsByDate = useMemo(() => {
    const totals = new Map<string, Macros>();
    for (const [date, list] of groupByDate(entries)) totals.set(date, sumMacros(list));
    return totals;
  }, [entries]);

  const loggedDays = useMemo(() => new Set(totalsByDate.keys()), [totalsByDate]);
  const streak = useMemo(() => currentStreak(loggedDays), [loggedDays]);

  // Re-plan local notifications whenever the data that drives them changes.
  useEffect(() => {
    if (!hydrated || !settings.onboarded) return;
    syncNotifications(settings, entries, streak).catch((err) => console.warn('Notification sync failed', err));
  }, [hydrated, settings, entries, streak]);

  const persistEntries = useCallback(async (next: FoodEntry[]) => {
    entriesRef.current = next;
    setEntries(next);
    await repo.saveEntries(next);
  }, []);

  const addEntry = useCallback(
    async (input: NewEntry) => {
      const prev = entriesRef.current;
      const goals = goalsOn(settingsRef.current, input.date ?? todayKey());
      const now = new Date();
      const entry: FoodEntry = { ...input, id: newId(), createdAt: now.toISOString(), date: input.date ?? todayKey() };
      const next = [entry, ...prev];
      await persistEntries(next);

      // Work out what this log unlocked, to drive the reward animation.
      const dayBefore = sumMacros(prev.filter((e) => e.date === entry.date));
      const dayAfter = sumMacros(next.filter((e) => e.date === entry.date));
      const before = new Set(prev.map((e) => e.date));
      const after = new Set(next.map((e) => e.date));
      const streakBefore = currentStreak(before);
      const streakAfter = currentStreak(after);
      setCelebration({
        id: Date.now(),
        calories: entry.calories,
        name: entry.name,
        calorieGoalHit: dayStatus(dayBefore, goals) !== 'goal' && dayStatus(dayAfter, goals) === 'goal',
        proteinGoalHit: !proteinGoalHit(dayBefore, goals) && proteinGoalHit(dayAfter, goals),
        streak: streakAfter,
        streakMilestone: streakAfter > streakBefore && STREAK_MILESTONES.includes(streakAfter),
      });
      return entry;
    },
    [persistEntries],
  );

  const updateEntry = useCallback(
    async (id: string, patch: Partial<FoodEntry>) => {
      await persistEntries(entriesRef.current.map((e) => (e.id === id ? { ...e, ...patch } : e)));
    },
    [persistEntries],
  );

  const deleteEntry = useCallback(
    async (id: string, options?: { keepImage?: boolean }) => {
      if (!options?.keepImage) deleteImage(entriesRef.current.find((e) => e.id === id)?.imageUri);
      await persistEntries(entriesRef.current.filter((e) => e.id !== id));
    },
    [persistEntries],
  );

  const restoreEntry = useCallback(
    async (entry: FoodEntry) => {
      if (entriesRef.current.some((e) => e.id === entry.id)) return;
      const next = [...entriesRef.current, entry].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      await persistEntries(next);
    },
    [persistEntries],
  );

  const updateSettings = useCallback(async (patch: Partial<Settings>) => {
    const prev = settingsRef.current;
    // Changing targets records them from today, so past days keep the targets they had.
    const goalHistory = patch.goals ? withGoalChange(prev, patch.goals) : prev.goalHistory;
    const next = { ...prev, ...patch, goalHistory };
    settingsRef.current = next;
    setSettings(next);
    await repo.saveSettings(next);
  }, []);

  const resetAll = useCallback(async () => {
    entriesRef.current.forEach((e) => deleteImage(e.imageUri));
    await repo.clear();
    entriesRef.current = [];
    settingsRef.current = DEFAULT_SETTINGS;
    setEntries([]);
    setSettings(DEFAULT_SETTINGS);
  }, []);

  const value = useMemo<AppState>(
    () => ({
      hydrated,
      entries,
      settings,
      totalsByDate,
      loggedDays,
      streak,
      celebration,
      pendingPhotoUri,
      setPendingPhotoUri,
      addEntry,
      updateEntry,
      deleteEntry,
      restoreEntry,
      updateSettings,
      resetAll,
      dismissCelebration: () => setCelebration(null),
    }),
    [
      hydrated,
      entries,
      settings,
      totalsByDate,
      loggedDays,
      streak,
      celebration,
      pendingPhotoUri,
      addEntry,
      updateEntry,
      deleteEntry,
      restoreEntry,
      updateSettings,
      resetAll,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppStoreProvider');
  return ctx;
}
