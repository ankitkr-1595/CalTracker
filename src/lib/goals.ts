import { todayKey } from './date';
import type { Goals, Settings } from './types';

/** Placeholder start date for the first target, so it covers every earlier day. */
export const GOALS_START = '0000-01-01';

export type GoalPeriod = { from: string; goals: Goals };

const sameGoals = (a: Goals, b: Goals) => (Object.keys(a) as (keyof Goals)[]).every((k) => a[k] === b[k]);

/** Target history, oldest first; falls back to the current targets when none is stored. */
export function goalHistory(settings: Settings): GoalPeriod[] {
  return settings.goalHistory?.length ? settings.goalHistory : [{ from: GOALS_START, goals: settings.goals }];
}

/** The targets that applied on a given day. */
export function goalsOn(settings: Settings, day: string): Goals {
  const history = goalHistory(settings);
  let current = history[0].goals;
  for (const period of history) {
    if (period.from <= day) current = period.goals;
    else break;
  }
  return current;
}

/**
 * History after setting new targets today. During first setup the new targets
 * replace everything; later changes start from today, and a second change on
 * the same day replaces the first.
 */
export function withGoalChange(settings: Settings, next: Goals): GoalPeriod[] {
  if (!settings.onboarded) return [{ from: GOALS_START, goals: next }];
  const history = goalHistory(settings);
  const today = todayKey();
  if (sameGoals(goalsOn(settings, today), next)) return history;
  const earlier = history.filter((p) => p.from < today);
  // Don't record a "change" back to what was already in force before today.
  if (earlier.length && sameGoals(earlier[earlier.length - 1].goals, next)) return earlier;
  return [...earlier, { from: today, goals: next }];
}
