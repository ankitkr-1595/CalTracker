import { createClient } from '@supabase/supabase-js';
import * as z from 'zod/v4';

import type { FoodAnalysis } from '@/lib/types';

// Server-only route: the API key is read from the server environment
// (EXPLABS_API_KEY in .env) and never shipped in the app bundle.

const EXPLABS_URL = 'https://api.experientiallabs.ai/v1/chat/completions';
// Covered by the Explabs free tier (1M tokens/day); accepts images and JSON-schema output.
const MODEL = 'gpt-6-luna';

const FoodAnalysisSchema = z.strictObject({
  is_food: z.boolean().describe('False if the photo does not show food or drink.'),
  name: z.string().describe('Short meal name, e.g. "Chicken burrito bowl".'),
  items: z.array(
    z.strictObject({
      name: z.string(),
      portion: z.string().describe('Estimated portion, e.g. "1 cup", "1 medium".'),
      grams: z.number().describe('Estimated weight of this item in grams.'),
      calories: z.number(),
      protein: z.number().describe('grams'),
      carbs: z.number().describe('grams'),
      fat: z.number().describe('grams'),
      fiber: z.number().describe('grams of dietary fiber'),
    }),
  ),
  grams: z.number().describe('Total weight of all items in grams; equals the sum of item grams.'),
  servings: z
    .array(
      z.strictObject({
        label: z
          .string()
          .describe('Short serving name, at most 3 words, e.g. "1 bowl", "1 cup", "Small plate", "2 eggs".'),
        grams: z.number().describe('Average weight of that serving in grams.'),
      }),
    )
    .describe('2 to 4 common serving sizes for this meal with their average weights, smallest first.'),
  calories: z.number().describe('Total kcal for everything in the photo.'),
  protein: z.number().describe('Total grams of protein.'),
  carbs: z.number().describe('Total grams of carbohydrate.'),
  fat: z.number().describe('Total grams of fat.'),
  fiber: z.number().describe('Total grams of dietary fiber.'),
  confidence: z.enum(['low', 'medium', 'high']),
  notes: z.string().describe('One short sentence on assumptions, e.g. hidden oils or portion size.'),
});

const { $schema: _ignored, ...FOOD_JSON_SCHEMA } = z.toJSONSchema(FoodAnalysisSchema) as Record<string, unknown>;

const SYSTEM_PROMPT = `You are a nutrition estimator inside a calorie tracking app. The user either photographs a meal or describes it in words. Identify each food item, estimate its portion and weight in grams, and estimate calories, macronutrients and dietary fiber.

For a photo, judge portions from visual cues (plate size, utensils, packaging). For a description, use any quantity the user gives (e.g. "200 g rice", "2 eggs") exactly as stated: base every number on that quantity, describe portions in the user's own unit, and never assume a different serving in the notes; otherwise assume one typical serving at its average weight.

Also list 2 to 4 common serving sizes for the meal with their average weights in grams with short names of at most 3 words (for example "1 cup", "1 bowl", "Small plate"), smallest first, so the user can pick a portion.

Give your single best estimate, not a range. Account for likely cooking oils, sauces and dressings. Totals must equal the sum of the items, including grams. If the photo shows a nutrition label, use the label values. If the input is not food or drink, set is_food to false and return zeros and an empty servings list.`;

const MAX_BASE64_LENGTH = 7_000_000; // ~5 MB image
const MAX_TEXT_LENGTH = 300;
/** Refuse oversized requests before reading them into memory. */
const MAX_BODY_BYTES = MAX_BASE64_LENGTH + 1_000;

const RequestSchema = z.union([
  z.strictObject({
    // The app always sends a base64 JPEG, which starts with "/9j/".
    image: z
      .string()
      .max(MAX_BASE64_LENGTH)
      .regex(/^\/9j\/[A-Za-z0-9+/]+={0,2}$/),
  }),
  z.strictObject({ text: z.string().trim().min(1).max(MAX_TEXT_LENGTH) }),
]);

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
const SUPABASE_KEY = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

/**
 * Only signed-in users may spend the AI key, within a daily allowance. Supabase checks the
 * caller's token and counts the estimate in one call (see supabase/migrations/*_ai_usage.sql).
 * Returns a response to send instead, or null to go ahead.
 */
async function authorize(request: Request): Promise<Response | null> {
  const token = request.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return Response.json({ error: 'Please log in again.' }, { status: 401 });
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    console.error('Supabase is not configured on the server');
    return Response.json({ error: 'AI estimates are unavailable right now.' }, { status: 503 });
  }
  const db = createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: allowed, error } = await db.rpc('consume_ai_estimate');
  if (error) {
    // PostgREST answers a bad or expired token with a JWT error (PGRST3xx) or 401.
    const authProblem = error.code?.startsWith('PGRST3') || /jwt|token|permission/i.test(error.message);
    if (authProblem) return Response.json({ error: 'Please log in again.' }, { status: 401 });
    console.error('Could not check AI allowance', error);
    return Response.json({ error: 'AI estimates are unavailable right now.' }, { status: 503 });
  }
  if (!allowed) {
    return Response.json({ error: 'You have used today’s AI estimates. Try again tomorrow.' }, { status: 429 });
  }
  return null;
}

export async function POST(request: Request) {
  const size = Number(request.headers.get('content-length') ?? 0);
  if (size > MAX_BODY_BYTES) {
    return Response.json({ error: 'Image is too large.' }, { status: 413 });
  }
  let raw: unknown;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) return Response.json({ error: 'Image is too large.' }, { status: 413 });
    raw = JSON.parse(text);
  } catch {
    return Response.json({ error: 'Invalid request.' }, { status: 400 });
  }
  const input = RequestSchema.safeParse(raw);
  if (!input.success) {
    return Response.json({ error: 'Send a JPEG photo or a short description.' }, { status: 400 });
  }

  const denied = await authorize(request);
  if (denied) return denied;

  const hasImage = 'image' in input.data;
  const image = 'image' in input.data ? input.data.image : '';
  const description = 'text' in input.data ? input.data.text : '';
  const userContent = hasImage
    ? [
        { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${image}` } },
        { type: 'text', text: 'Estimate the nutrition for this meal.' },
      ]
    : `Estimate the nutrition for this food: ${description}`;

  const apiKey = process.env.EXPLABS_API_KEY;
  if (!apiKey) {
    console.error('EXPLABS_API_KEY is not set');
    return Response.json({ error: 'AI estimates are unavailable right now.' }, { status: 503 });
  }

  let res: Response;
  try {
    res = await fetch(EXPLABS_URL, {
      method: 'POST',
      // Stop before the app's own 45 s limit so the user gets a clear message.
      signal: AbortSignal.timeout(40_000),
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 16000,
        // Measured on the same photo: ~7.7 s vs ~10.9 s at the default, with similar estimates.
        reasoning_effort: 'low',
        response_format: {
          type: 'json_schema',
          json_schema: { name: 'food_analysis', strict: true, schema: FOOD_JSON_SCHEMA },
        },
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userContent },
        ],
      }),
    });
  } catch (error) {
    console.error('Explabs request failed', error);
    return Response.json({ error: 'Could not reach the AI service.' }, { status: 502 });
  }

  const body = await res.json().catch(() => null);

  if (!res.ok) {
    const message: string = body?.error?.message ?? '';
    console.error('Explabs API error', res.status, message);
    if (res.status === 401) {
      console.error('EXPLABS_API_KEY was rejected');
      return Response.json({ error: 'AI estimates are unavailable right now.' }, { status: 503 });
    }
    if (res.status === 429) {
      const outOfQuota = body?.error?.code === 'insufficient_quota';
      return Response.json(
        {
          error: outOfQuota
            ? 'Daily AI allowance used up. Try again tomorrow.'
            : 'Too many requests. Try again in a moment.',
        },
        { status: 429 },
      );
    }
    return Response.json({ error: 'The AI service returned an error.' }, { status: 502 });
  }

  const choice = body?.choices?.[0];
  if (choice?.message?.refusal) {
    return Response.json({ error: 'The meal could not be analyzed.' }, { status: 422 });
  }

  let parsed: z.infer<typeof FoodAnalysisSchema>;
  try {
    parsed = FoodAnalysisSchema.parse(JSON.parse(choice?.message?.content ?? ''));
  } catch (error) {
    console.error('Could not parse analysis', error);
    return Response.json({ error: 'Could not read the analysis. Try again.' }, { status: 502 });
  }

  const result: FoodAnalysis = {
    isFood: parsed.is_food,
    name: parsed.name,
    items: parsed.items.map((item) => ({ ...item, grams: Math.round(item.grams) })),
    grams: Math.round(parsed.grams),
    servings: parsed.servings.filter((s) => s.grams > 0).map((s) => ({ label: s.label, grams: Math.round(s.grams) })),
    calories: Math.round(parsed.calories),
    protein: Math.round(parsed.protein),
    carbs: Math.round(parsed.carbs),
    fat: Math.round(parsed.fat),
    fiber: Math.round(parsed.fiber),
    confidence: parsed.confidence,
    notes: parsed.notes,
  };
  return Response.json(result);
}
