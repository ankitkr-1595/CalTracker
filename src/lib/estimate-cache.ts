import AsyncStorage from '@react-native-async-storage/async-storage';

import type { FoodAnalysis } from './types';

/**
 * Saved AI estimates, kept on the device so the same food isn't sent to the AI
 * twice: faster answers and less AI usage.
 * - Typed foods are keyed by name and unit. A different amount in the same unit
 *   is scaled from the saved estimate (nutrition grows with the amount).
 * - Photos are keyed by a fingerprint of the exact image that would be uploaded.
 */
const STORAGE_KEY = 'caltracker:ai-cache:v1';
const MAX_ENTRIES = 300;
const MAX_AGE_MS = 180 * 24 * 60 * 60 * 1000;

type Saved = { analysis: FoodAnalysis; amount?: number; usedAt: number };
type CacheMap = Record<string, Saved>;

let cache: CacheMap | null = null;
let loading: Promise<CacheMap> | null = null;

async function load(): Promise<CacheMap> {
  if (cache) return cache;
  loading ??= AsyncStorage.getItem(STORAGE_KEY)
    .then((raw) => {
      const parsed = raw ? (JSON.parse(raw) as CacheMap) : {};
      const now = Date.now();
      cache = Object.fromEntries(Object.entries(parsed).filter(([, v]) => now - v.usedAt < MAX_AGE_MS));
      return cache;
    })
    .catch(() => (cache = {}));
  return loading;
}

function persist(map: CacheMap) {
  // Keep the most recently used entries.
  const kept = Object.entries(map)
    .sort((a, b) => b[1].usedAt - a[1].usedAt)
    .slice(0, MAX_ENTRIES);
  cache = Object.fromEntries(kept);
  AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(cache)).catch(() => {});
}

/** "  Boiled  Eggs! " and "boiled eggs" are the same food. */
export const normalizeFood = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const textKey = (food: string, unit: string) => `text:${normalizeFood(food)}|${unit}`;

/** Fast, stable fingerprint of a long string (cyrb53). */
export function fingerprint(input: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${input.length.toString(36)}-${(h2 >>> 0).toString(36)}${(h1 >>> 0).toString(36)}`;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** The same food in a different amount: everything scales with it. */
function scaleAnalysis(a: FoodAnalysis, factor: number): FoodAnalysis {
  if (factor === 1) return a;
  return {
    ...a,
    // The AI's note described the old amount ("two eggs…"), so it no longer fits.
    notes: '',
    calories: Math.round(a.calories * factor),
    protein: round1(a.protein * factor),
    carbs: round1(a.carbs * factor),
    fat: round1(a.fat * factor),
    fiber: round1(a.fiber * factor),
    grams: Math.round(a.grams * factor),
    items: a.items.map((i) => {
      const grams = Math.round(i.grams * factor);
      return {
        ...i,
        // The saved portion text described the old amount; the weight is still right.
        portion: grams > 0 ? `${grams} g` : i.portion,
        grams,
        calories: Math.round(i.calories * factor),
        protein: round1(i.protein * factor),
        carbs: round1(i.carbs * factor),
        fat: round1(i.fat * factor),
        fiber: round1(i.fiber * factor),
      };
    }),
  };
}

/** A saved estimate for this food in this unit, scaled to the amount, if there is one. */
export async function getTextEstimate(food: string, amount: number, unit: string): Promise<FoodAnalysis | null> {
  const map = await load();
  const key = textKey(food, unit);
  const saved = map[key];
  if (!saved?.amount || amount <= 0) return null;
  saved.usedAt = Date.now();
  persist(map);
  return scaleAnalysis(saved.analysis, amount / saved.amount);
}

export async function saveTextEstimate(food: string, amount: number, unit: string, analysis: FoodAnalysis) {
  if (!analysis.isFood || amount <= 0 || !normalizeFood(food)) return;
  const map = await load();
  map[textKey(food, unit)] = { analysis, amount, usedAt: Date.now() };
  persist(map);
}

export async function getPhotoEstimate(imageFingerprint: string): Promise<FoodAnalysis | null> {
  const map = await load();
  const saved = map[`photo:${imageFingerprint}`];
  if (!saved) return null;
  saved.usedAt = Date.now();
  persist(map);
  return saved.analysis;
}

export async function savePhotoEstimate(imageFingerprint: string, analysis: FoodAnalysis) {
  if (!analysis.isFood) return;
  const map = await load();
  map[`photo:${imageFingerprint}`] = { analysis, usedAt: Date.now() };
  persist(map);
}

/** Part of "Reset all data". */
export async function clearEstimateCache() {
  cache = {};
  loading = null;
  await AsyncStorage.removeItem(STORAGE_KEY).catch(() => {});
}
