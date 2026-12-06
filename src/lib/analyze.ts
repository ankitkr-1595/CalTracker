import { fingerprint, getPhotoEstimate, getTextEstimate, savePhotoEstimate, saveTextEstimate } from './estimate-cache';
import { prepareForAnalysis } from './images';
import { supabase } from './supabase';
import type { FoodAnalysis } from './types';

/** An estimate, and whether it came from the device's saved estimates instead of the AI. */
export type Estimate = { analysis: FoodAnalysis; cached: boolean };

/**
 * Estimates a meal photo via the server-side `/api/analyze` route (see src/app/api).
 * The same photo again reuses the saved estimate unless `fresh` is set.
 */
export async function analyzeFoodPhoto(uri: string, { fresh = false } = {}): Promise<Estimate> {
  const image = await prepareForAnalysis(uri);
  const key = fingerprint(image);
  const saved = fresh ? null : await getPhotoEstimate(key);
  if (saved) return { analysis: saved, cached: true };
  const analysis = await request({ image });
  await savePhotoEstimate(key, analysis);
  return { analysis, cached: false };
}

/**
 * Estimates nutrition, weight and serving sizes for a food and amount, e.g. "Boiled eggs", 2, "piece".
 * A food estimated before in the same unit is reused (scaled to the amount) unless `fresh` is set.
 */
export async function analyzeFoodText(
  food: string,
  amount: number,
  unit: string,
  description: string,
  { fresh = false } = {},
): Promise<Estimate> {
  const saved = fresh ? null : await getTextEstimate(food, amount, unit);
  if (saved) return { analysis: saved, cached: true };
  const analysis = await request({ text: description });
  await saveTextEstimate(food, amount, unit, analysis);
  return { analysis, cached: false };
}

/** Give up rather than leave the user staring at a spinner on a bad connection. */
const REQUEST_TIMEOUT_MS = 45_000;

async function request(payload: { image: string } | { text: string }): Promise<FoodAnalysis> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  // The server only runs estimates for signed-in users (getSession refreshes an expired token).
  const token = (await supabase?.auth.getSession())?.data.session?.access_token;
  let res: Response;
  try {
    res = await fetch('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch (e) {
    throw new Error(
      controller.signal.aborted
        ? 'This is taking too long. Check your connection and try again.'
        : 'Could not reach the server. Check your connection and try again.',
      { cause: e },
    );
  } finally {
    clearTimeout(timer);
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(body?.error ?? `Analysis failed (${res.status})`);
  }
  return body as FoodAnalysis;
}
