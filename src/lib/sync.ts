import AsyncStorage from '@react-native-async-storage/async-storage';

import { normalizeSettings } from './storage';
import { supabase } from './supabase';
import type { FoodEntry, Settings } from './types';

/**
 * Keeps this device's copy of an account in step with Supabase.
 * - Every local change is written to an outbox first, then uploaded. If the
 *   upload fails (offline, server down) it stays queued and is retried later.
 * - Downloads merge the account's rows in; anything still waiting in the outbox
 *   keeps its local version, so offline edits aren't overwritten.
 * Photos stay on the device: rows don't carry them, and merges keep the local photo.
 */

type Outbox = { entries: Record<string, 'upsert' | 'delete'>; settings: boolean };
const outboxKey = (userId: string) => `caltracker:outbox:v1:${userId}`;

type EntryRow = {
  id: string;
  created_at: string;
  date: string;
  name: string;
  meal_type: FoodEntry['mealType'];
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  grams: number | null;
  quantity: FoodEntry['quantity'] | null;
  items: FoodEntry['items'] | null;
  source: FoodEntry['source'];
  deleted_at?: string | null;
};

const toRow = (e: FoodEntry): EntryRow => ({
  id: e.id,
  created_at: e.createdAt,
  date: e.date,
  name: e.name,
  meal_type: e.mealType,
  calories: e.calories,
  protein: e.protein,
  carbs: e.carbs,
  fat: e.fat,
  fiber: e.fiber ?? 0,
  grams: e.grams ?? null,
  quantity: e.quantity ?? null,
  items: e.items ?? null,
  source: e.source,
  deleted_at: null,
});

const fromRow = (r: EntryRow): FoodEntry => ({
  id: r.id,
  createdAt: new Date(r.created_at).toISOString(),
  date: r.date,
  name: r.name,
  mealType: r.meal_type,
  calories: Number(r.calories),
  protein: Number(r.protein),
  carbs: Number(r.carbs),
  fat: Number(r.fat),
  fiber: Number(r.fiber),
  ...(r.grams != null ? { grams: Number(r.grams) } : null),
  ...(r.quantity ? { quantity: r.quantity } : null),
  ...(r.items ? { items: r.items } : null),
  source: r.source,
});

async function readOutbox(userId: string): Promise<Outbox> {
  try {
    const raw = await AsyncStorage.getItem(outboxKey(userId));
    if (raw) return JSON.parse(raw) as Outbox;
  } catch {
    // A damaged outbox is treated as empty.
  }
  return { entries: {}, settings: false };
}

// Outbox updates are serialised so concurrent changes can't overwrite each other.
let outboxChain: Promise<unknown> = Promise.resolve();
function updateOutbox(userId: string, change: (box: Outbox) => void) {
  const run = outboxChain.then(async () => {
    const box = await readOutbox(userId);
    change(box);
    await AsyncStorage.setItem(outboxKey(userId), JSON.stringify(box));
  });
  outboxChain = run.catch(() => {});
  return run;
}

const same = (a: FoodEntry, b: FoodEntry) => JSON.stringify(a) === JSON.stringify(b);

/** Queues uploads for whatever changed between two versions of the meal list. */
export function queueEntryChanges(userId: string, prev: FoodEntry[], next: FoodEntry[]) {
  const before = new Map(prev.map((e) => [e.id, e]));
  const after = new Set(next.map((e) => e.id));
  return updateOutbox(userId, (box) => {
    for (const e of next) {
      const old = before.get(e.id);
      if (!old || !same(old, e)) box.entries[e.id] = 'upsert';
    }
    for (const id of before.keys()) if (!after.has(id)) box.entries[id] = 'delete';
  });
}

export const queueSettings = (userId: string) => updateOutbox(userId, (box) => void (box.settings = true));

/** Queues everything for upload, e.g. data saved on this device before the account existed. */
export const queueAll = (userId: string, entries: FoodEntry[]) =>
  updateOutbox(userId, (box) => {
    for (const e of entries) box.entries[e.id] = 'upsert';
    box.settings = true;
  });

let flushing: Promise<void> | null = null;
/** A change arrived while an upload was running: upload again once it finishes. */
let flushAgain = false;

/** Uploads the outbox. Safe to call often; failures stay queued for the next try. */
export function flush(userId: string, current: () => { entries: FoodEntry[]; settings: Settings }): Promise<void> {
  if (!supabase) return Promise.resolve();
  if (flushing) {
    flushAgain = true;
    return flushing;
  }
  flushing = (async () => {
    try {
      await outboxChain;
      const box = await readOutbox(userId);
      const ids = Object.keys(box.entries);
      if (!ids.length && !box.settings) return;
      const { entries, settings } = current();
      const byId = new Map(entries.map((e) => [e.id, e]));
      const upserts = ids.filter((id) => box.entries[id] === 'upsert' && byId.has(id));
      const deletes = ids.filter((id) => !upserts.includes(id));

      if (upserts.length) {
        const { error } = await supabase!
          .from('food_entries')
          .upsert(upserts.map((id) => ({ ...toRow(byId.get(id)!), user_id: userId })));
        if (error) throw error;
      }
      if (deletes.length) {
        const { error } = await supabase!
          .from('food_entries')
          .update({ deleted_at: new Date().toISOString() })
          .eq('user_id', userId)
          .in('id', deletes);
        if (error) throw error;
      }
      if (box.settings) {
        const { error } = await supabase!.from('user_settings').upsert({ user_id: userId, settings });
        if (error) throw error;
      }
      // Clear only what was sent; changes made meanwhile stay queued.
      await updateOutbox(userId, (latest) => {
        for (const id of ids) if (latest.entries[id] === box.entries[id]) delete latest.entries[id];
        if (box.settings) latest.settings = false;
      });
    } catch (error) {
      console.warn('Sync upload failed; will retry', error);
      // Offline: don't loop; the next change, reopen or return to the app retries.
      flushAgain = false;
    } finally {
      flushing = null;
    }
    if (flushAgain) {
      flushAgain = false;
      await flush(userId, current);
    }
  })();
  return flushing;
}

/**
 * Downloads the account and merges it with this device's copy. Returns null when
 * the server can't be reached, so the caller keeps the local data.
 */
export async function pull(
  userId: string,
  latestLocal: () => { entries: FoodEntry[]; settings: Settings },
): Promise<{ entries: FoodEntry[]; settings: Settings } | null> {
  if (!supabase) return null;
  try {
    const [rows, settingsRow] = await Promise.all([
      supabase.from('food_entries').select('*').eq('user_id', userId),
      supabase.from('user_settings').select('settings').eq('user_id', userId).maybeSingle(),
    ]);
    if (rows.error) throw rows.error;
    if (settingsRow.error) throw settingsRow.error;
    await outboxChain;
    const box = await readOutbox(userId);
    // Read after the download, so changes made while it was in flight are included.
    const local = latestLocal();

    const localById = new Map(local.entries.map((e) => [e.id, e]));
    const merged = new Map<string, FoodEntry>();
    const remoteIds = new Set<string>();
    for (const row of rows.data as EntryRow[]) {
      remoteIds.add(row.id);
      const pending = box.entries[row.id];
      const mine = localById.get(row.id);
      if (pending === 'delete') continue;
      if (pending === 'upsert' && mine) merged.set(row.id, mine);
      else if (!row.deleted_at)
        merged.set(row.id, { ...fromRow(row), ...(mine?.imageUri ? { imageUri: mine.imageUri } : null) });
    }
    // Local meals the server has never seen (e.g. logged offline) are kept and queued.
    const unsent = local.entries.filter((e) => !remoteIds.has(e.id) && box.entries[e.id] !== 'delete');
    for (const e of unsent) merged.set(e.id, e);
    if (unsent.length) {
      await updateOutbox(userId, (b) => {
        for (const e of unsent) b.entries[e.id] = 'upsert';
      });
    }

    const remoteSettings = settingsRow.data?.settings as Partial<Settings> | undefined;
    let settings = local.settings;
    if (!box.settings && remoteSettings) settings = normalizeSettings(remoteSettings);
    else if (!remoteSettings && local.settings.onboarded) await queueSettings(userId);

    const entries = [...merged.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return { entries, settings };
  } catch (error) {
    console.warn('Sync download failed; using this device’s copy', error);
    return null;
  }
}
