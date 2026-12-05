import { addDays, fromDateKey, toDateKey } from './date';
import type { FoodEntry, Goals, Macros } from './types';

export const ZERO: Macros = { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 };

export function sumMacros(entries: FoodEntry[]): Macros {
  return entries.reduce(
    (acc, e) => ({
      calories: acc.calories + e.calories,
      protein: acc.protein + e.protein,
      carbs: acc.carbs + e.carbs,
      fat: acc.fat + e.fat,
      fiber: acc.fiber + e.fiber,
    }),
    ZERO,
  );
}

export function groupByDate(entries: FoodEntry[]): Map<string, FoodEntry[]> {
  const map = new Map<string, FoodEntry[]>();
  for (const e of entries) {
    const list = map.get(e.date);
    if (list) list.push(e);
    else map.set(e.date, [e]);
  }
  return map;
}

export type DayStatus = 'empty' | 'logged' | 'goal' | 'over';

/** A "goal day" lands within 85–110% of the calorie target. */
export function dayStatus(totals: Macros | undefined, goals: Macros): DayStatus {
  if (!totals || totals.calories <= 0) return 'empty';
  const ratio = totals.calories / goals.calories;
  if (ratio > 1.1) return 'over';
  if (ratio >= 0.85) return 'goal';
  return 'logged';
}

export function proteinGoalHit(totals: Macros, goals: Macros) {
  return totals.protein >= goals.protein * 0.9;
}

/**
 * Consecutive days with at least one logged meal. Today counts if logged;
 * if not, the streak is still alive from yesterday until midnight.
 */
export function currentStreak(loggedDays: Set<string>, today = new Date()): number {
  let cursor = loggedDays.has(toDateKey(today)) ? today : addDays(today, -1);
  let streak = 0;
  while (loggedDays.has(toDateKey(cursor))) {
    streak++;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export function longestStreak(loggedDays: Set<string>): number {
  const sorted = [...loggedDays].sort();
  let best = 0;
  let run = 0;
  let prev: Date | null = null;
  for (const key of sorted) {
    const d = fromDateKey(key);
    run = prev && toDateKey(addDays(prev, 1)) === key ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}

export const STREAK_MILESTONES = [3, 7, 14, 21, 30, 50, 75, 100, 150, 200, 365];

export function splitMacros(calories: number): Goals {
  // 30% protein / 40% carbs / 30% fat; fiber at 14 g per 1000 kcal.
  return {
    calories,
    protein: Math.round((calories * 0.3) / 4),
    carbs: Math.round((calories * 0.4) / 4),
    fat: Math.round((calories * 0.3) / 9),
    fiber: Math.round((calories / 1000) * 14),
  };
}
