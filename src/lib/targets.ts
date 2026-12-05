import type { ThemeColor } from '@/constants/theme';

import type { ActivityLevel, BodyProfile, Gender, Goals, WeightGoal } from './types';

export const KG_PER_LB = 0.45359237;
export const CM_PER_IN = 2.54;

export const kgToLb = (kg: number) => kg / KG_PER_LB;
export const lbToKg = (lb: number) => lb * KG_PER_LB;
export const cmToIn = (cm: number) => cm / CM_PER_IN;
export const inToCm = (inches: number) => inches * CM_PER_IN;

/** `69` → `5 ft 9 in` */
export function formatFeetInches(totalInches: number) {
  const rounded = Math.round(totalInches);
  return `${Math.floor(rounded / 12)} ft ${rounded % 12} in`;
}

export const GENDERS: { key: Gender; label: string }[] = [
  { key: 'male', label: 'Male' },
  { key: 'female', label: 'Female' },
  { key: 'other', label: 'Other' },
];

export const ACTIVITY_LEVELS: {
  key: ActivityLevel;
  label: string;
  description: string;
  factor: number;
}[] = [
  {
    key: 'sedentary',
    label: 'Sedentary',
    description: 'Desk job, little exercise',
    factor: 1.2,
  },
  {
    key: 'light',
    label: 'Light',
    description: 'Exercise 1–3 days a week',
    factor: 1.375,
  },
  {
    key: 'moderate',
    label: 'Moderate',
    description: 'Exercise 3–5 days a week',
    factor: 1.55,
  },
  {
    key: 'active',
    label: 'Active',
    description: 'Hard exercise 6–7 days a week',
    factor: 1.725,
  },
  {
    key: 'very',
    label: 'Very active',
    description: 'Physical job or training twice a day',
    factor: 1.9,
  },
];

export const WEIGHT_GOALS: {
  key: WeightGoal;
  label: string;
  description: string;
}[] = [
  {
    key: 'lose',
    label: 'Lose weight',
    description: 'Choose your pace, 0.25–2 kg a week',
  },
  {
    key: 'maintain',
    label: 'Maintain weight',
    description: 'Stay at your current weight',
  },
  {
    key: 'gain',
    label: 'Gain weight',
    description: 'Choose your pace, 0.25–2 kg a week',
  },
  {
    key: 'recomp',
    label: 'Build muscle & lose fat',
    description: 'Small deficit and high protein; weight stays about the same. Pair with strength training.',
  },
];

/** Only losing and gaining aim at a different body weight. */
export const hasTargetWeight = (goal: WeightGoal): goal is 'lose' | 'gain' => goal === 'lose' || goal === 'gain';

/** True when the target points the same way as the goal (below current to lose, above to gain). */
export function isTargetValid(goal: WeightGoal, currentKg: number, targetKg: number | undefined) {
  if (!hasTargetWeight(goal)) return true;
  if (targetKg === undefined) return false;
  return goal === 'lose' ? targetKg < currentKg : targetKg > currentKg;
}

/** A sensible starting target: 5 kg either way, never below a BMI of 18.5 when losing. */
export function defaultTargetWeight(goal: WeightGoal, weightKg: number, heightCm: number): number | undefined {
  if (!hasTargetWeight(goal)) return undefined;
  if (goal === 'gain') return Math.round(weightKg + 5);
  const m = heightCm / 100;
  const healthyFloor = Math.ceil(18.5 * m * m);
  return Math.round(Math.min(weightKg - 1, Math.max(weightKg - 5, healthyFloor)));
}

type PaceInput = Pick<BodyProfile, 'goal' | 'weightKg' | 'targetWeightKg' | 'weeklyRateKg'>;

/** Weekly pace presets, in kg. */
export const PACE_OPTIONS_KG = [0.25, 0.5, 0.75, 1] as const;
export const MIN_PACE_KG = 0.1;
export const MAX_PACE_KG = 2;
/** Above these, losing tends to cost muscle and gaining adds mostly fat. */
export const recommendedMaxPaceKg = (goal: WeightGoal, weightKg: number) =>
  goal === 'gain' ? 0.5 : Math.max(0.5, weightKg * 0.01);

/**
 * Suggested weekly change when the user hasn't chosen one, paced by how far
 * the target is:
 * - Lose: up to 5 kg → 0.25, up to 15 kg → 0.5, more → 0.75 kg a week,
 *   never more than 1% of body weight a week.
 * - Gain: 0.25 kg a week, to keep the gain lean.
 */
export function suggestedPaceKg({ goal, weightKg, targetWeightKg }: PaceInput): number {
  if (goal === 'gain') return 0.25;
  const distance = targetWeightKg === undefined ? undefined : Math.abs(targetWeightKg - weightKg);
  const rate = distance === undefined ? 0.5 : distance <= 5 ? 0.25 : distance <= 15 ? 0.5 : 0.75;
  // Snap the 1% cap down to a preset so a chip is always selected.
  return Math.max(0.25, Math.min(rate, Math.floor(weightKg * 0.01 * 4) / 4));
}

/** Planned weekly change in kg: the user's choice (0.1–2 kg), else the suggestion. */
export function weeklyChangeKg(profile: PaceInput): number {
  if (!hasTargetWeight(profile.goal)) return 0;
  if (profile.weeklyRateKg !== undefined) return Math.min(MAX_PACE_KG, Math.max(MIN_PACE_KG, profile.weeklyRateKg));
  return suggestedPaceKg(profile);
}

/** About 7700 kcal per kg of body weight, spread over 7 days. */
const KCAL_PER_KG_PER_DAY = 7700 / 7;

/** Weeks to reach the target at `rateKg` a week (defaults to the planned pace). */
export function weeksToTarget(profile: PaceInput & { targetWeightKg: number }, rateKg = weeklyChangeKg(profile)) {
  return rateKg ? Math.ceil(Math.abs(profile.targetWeightKg - profile.weightKg) / rateKg) : 0;
}

export function formatWeight(kg: number, unit: 'kg' | 'lb') {
  return unit === 'lb' ? `${Math.round(kgToLb(kg))} lbs` : `${Math.round(kg * 10) / 10} kg`;
}

export function bmi(weightKg: number, heightCm: number) {
  const m = heightCm / 100;
  return weightKg / (m * m);
}

export function bmiCategory(value: number): {
  label: string;
  color: ThemeColor;
} {
  if (value < 18.5) return { label: 'Underweight', color: 'fat' };
  if (value < 25) return { label: 'Healthy', color: 'success' };
  if (value < 30) return { label: 'Overweight', color: 'carbs' };
  return { label: 'Obese', color: 'danger' };
}

/** Mifflin-St Jeor resting energy. "Other" uses the midpoint of the two sex constants. */
export function bmr({
  gender,
  age,
  heightCm,
  weightKg,
}: Pick<BodyProfile, 'gender' | 'age' | 'heightCm' | 'weightKg'>) {
  const offset = { male: 5, female: -161, other: -78 }[gender];
  return 10 * weightKg + 6.25 * heightCm - 5 * age + offset;
}

/** Daily calorie change from maintenance for losing or gaining at the planned pace. */
export function dailyCalorieChange(profile: PaceInput) {
  return Math.round((weeklyChangeKg(profile) * KCAL_PER_KG_PER_DAY) / 10) * 10;
}

/** Daily calories for a goal, before the safety floor. */
function goalCalories(maintenance: number, profile: PaceInput) {
  switch (profile.goal) {
    case 'lose':
      return maintenance - dailyCalorieChange(profile);
    case 'gain':
      return maintenance + dailyCalorieChange(profile);
    case 'recomp':
      // A mild ~10% deficit: enough to lose fat while high protein and
      // strength training let muscle grow.
      return maintenance * 0.9;
    default:
      return maintenance;
  }
}

/** How calories differ from maintenance, as a phrase for the targets explanation. */
export function goalAdjustmentText(profile: PaceInput) {
  const change = dailyCalorieChange(profile);
  const pace = `${weeklyChangeKg(profile)} kg a week`;
  switch (profile.goal) {
    case 'lose':
      return ` − ${change} kcal to lose about ${pace}`;
    case 'gain':
      return ` + ${change} kcal to gain about ${pace}`;
    case 'recomp':
      return ' − 10% to lose fat while building muscle';
    default:
      return '';
  }
}
/** Grams of protein per kg of reference body weight. */
const PROTEIN_PER_KG: Record<WeightGoal, number> = {
  lose: 1.8,
  maintain: 1.6,
  gain: 1.8,
  recomp: 2.2,
};
const MIN_CALORIES: Record<Gender, number> = {
  male: 1500,
  female: 1200,
  other: 1350,
};

export type TargetBreakdown = {
  bmr: number;
  maintenance: number;
  goals: Goals;
  /** The safe minimum, when the goal's calories would have been lower. */
  floorKcal?: number;
  /** Weekly change the final calories actually support (slower than planned when floored). */
  paceKg: number;
};

/**
 * Daily targets from a body profile:
 * - Calories: BMR × activity factor, minus or plus the pace set by the target
 *   weight when losing or gaining (see weeklyChangeKg), −10% to build muscle
 *   and lose fat; never below a safe floor (1200 women / 1500 men).
 * - Protein: 1.6–1.8 g/kg, or 2.2 g/kg to build muscle while losing fat, per kg
 *   of target weight when losing or gaining. The weight at BMI 25 caps it, so
 *   targets stay realistic for larger bodies.
 * - Fat: 25% of calories. Carbs: the rest. Fiber: 14 g per 1000 kcal.
 */
export function calculateTargets(profile: BodyProfile): TargetBreakdown {
  const resting = bmr(profile);
  const factor = ACTIVITY_LEVELS.find((a) => a.key === profile.activity)?.factor ?? 1.375;
  const maintenance = resting * factor;
  const floor = MIN_CALORIES[profile.gender];
  const wanted = goalCalories(maintenance, profile);
  const calories = roundTo(Math.max(floor, wanted), 10);

  const m = profile.heightCm / 100;
  const bodyKg =
    hasTargetWeight(profile.goal) && profile.targetWeightKg !== undefined ? profile.targetWeightKg : profile.weightKg;
  const referenceKg = Math.min(bodyKg, 25 * m * m);
  const protein = Math.round(referenceKg * PROTEIN_PER_KG[profile.goal]);
  const fat = Math.round((calories * 0.25) / 9);
  const carbs = Math.max(0, Math.round((calories - protein * 4 - fat * 9) / 4));
  const fiber = Math.round((calories / 1000) * 14);

  return {
    bmr: Math.round(resting),
    maintenance: roundTo(maintenance, 10),
    floorKcal: wanted < floor ? floor : undefined,
    paceKg:
      wanted < floor && hasTargetWeight(profile.goal)
        ? Math.max(0, Math.round(((maintenance - calories) / KCAL_PER_KG_PER_DAY) * 20) / 20)
        : weeklyChangeKg(profile),
    goals: { calories, protein, carbs, fat, fiber },
  };
}

function roundTo(value: number, step: number) {
  return Math.round(value / step) * step;
}
