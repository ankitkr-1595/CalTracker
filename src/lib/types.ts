export type Macros = {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
};

export type MacroKey = keyof Macros;

/** Daily targets, one per tracked macro. */
export type Goals = Macros;

export type Gender = 'male' | 'female' | 'other';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'very';
/** `recomp`: build muscle and lose fat at roughly the same body weight. */
export type WeightGoal = 'lose' | 'maintain' | 'gain' | 'recomp';

/** Body measurements, always stored in metric; the units only control display. */
export type BodyProfile = {
  gender: Gender;
  age: number;
  heightCm: number;
  weightKg: number;
  heightUnit: 'cm' | 'in';
  weightUnit: 'kg' | 'lb';
  activity: ActivityLevel;
  goal: WeightGoal;
  /** Only set when the goal is to lose or gain (see `hasTargetWeight`). */
  targetWeightKg?: number;
  /** Chosen weekly loss or gain in kg; unset means the suggested pace for the target. */
  weeklyRateKg?: number;
};

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export type FoodItem = {
  name: string;
  portion: string;
  calories: number;
  /** Estimated weight in grams. */
  grams?: number;
  /** Item macros in grams; saved since breakdown weights became editable. */
  protein?: number;
  carbs?: number;
  fat?: number;
  fiber?: number;
};

/** A common serving size and its average weight, e.g. 1 cup ≈ 240 g. */
export type Serving = { label: string; grams: number };

export type FoodEntry = Macros & {
  id: string;
  /** ISO timestamp of when the entry was logged. */
  createdAt: string;
  /** Local calendar day, `YYYY-MM-DD`. */
  date: string;
  name: string;
  mealType: MealType;
  imageUri?: string;
  /** Weight of the whole meal in grams, when known. */
  grams?: number;
  /** Quantity the user entered for a manual meal, e.g. 2 bowls or 150 g. */
  quantity?: { amount: number; unit: string };
  items?: FoodItem[];
  source: 'photo' | 'manual';
};

export type TimeOfDay = { hour: number; minute: number };

export type MealReminder = {
  id: string;
  /** Shown in the notification, e.g. "Breakfast" or "Post-workout shake". */
  label: string;
  time: TimeOfDay;
  /** The reminder is skipped on days you've already logged this meal type. */
  mealType: MealType;
  enabled: boolean;
};

/** Notifications can only plan so far ahead (iOS caps pending ones at 64). */
export const MAX_REMINDERS = 8;

export type Settings = {
  onboarded: boolean;
  goals: Goals;
  /** Past and current targets, oldest first; each applies from its `from` day. */
  goalHistory?: { from: string; goals: Goals }[];
  /** Set during onboarding; used to calculate `goals`. */
  profile?: BodyProfile;
  reminders: {
    /** Master switch for all meal reminders. */
    enabled: boolean;
    items: MealReminder[];
  };
  streakNotifications: boolean;
};

/** Shape returned by `/api/analyze`. */
export type FoodAnalysis = Macros & {
  isFood: boolean;
  name: string;
  items: (FoodItem & Omit<Macros, 'calories'> & { grams: number })[];
  /** Estimated weight of everything, in grams. */
  grams: number;
  /** Common serving sizes with average weights, smallest first. */
  servings: Serving[];
  confidence: 'low' | 'medium' | 'high';
  notes: string;
};

export const DEFAULT_SETTINGS: Settings = {
  onboarded: false,
  goals: { calories: 2000, protein: 150, carbs: 200, fat: 67, fiber: 28 },
  reminders: {
    enabled: true,
    items: [
      { id: 'breakfast', label: 'Breakfast', time: { hour: 8, minute: 30 }, mealType: 'breakfast', enabled: true },
      { id: 'lunch', label: 'Lunch', time: { hour: 12, minute: 30 }, mealType: 'lunch', enabled: true },
      { id: 'dinner', label: 'Dinner', time: { hour: 19, minute: 0 }, mealType: 'dinner', enabled: true },
    ],
  },
  streakNotifications: true,
};

export const MEAL_TYPES: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack'];
