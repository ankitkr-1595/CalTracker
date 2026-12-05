import { prepareForAnalysis } from './images';
import type { FoodAnalysis } from './types';

/** Sends a photo to the server-side `/api/analyze` route (see src/app/api). */
export async function analyzeFoodPhoto(uri: string): Promise<FoodAnalysis> {
  return request({ image: await prepareForAnalysis(uri) });
}

/** Estimates nutrition, weight and serving sizes from a description, e.g. "2 boiled eggs". */
export async function analyzeFoodText(text: string): Promise<FoodAnalysis> {
  return request({ text });
}

async function request(payload: { image: string } | { text: string }): Promise<FoodAnalysis> {
  const res = await fetch('/api/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(body?.error ?? `Analysis failed (${res.status})`);
  }
  return body as FoodAnalysis;
}
