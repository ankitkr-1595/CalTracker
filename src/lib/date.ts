/** Local-time `YYYY-MM-DD` key, so entries group by the user's calendar day. */
export function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function fromDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

export function todayKey(): string {
  return toDateKey(new Date());
}

/** True for a well-formed `YYYY-MM-DD` key that isn't in the future. */
export function isLoggableDateKey(key: string | undefined): key is string {
  return !!key && /^\d{4}-\d{2}-\d{2}$/.test(key) && key <= todayKey();
}

/** `Today`, `Yesterday`, or e.g. `Mon, 1 Dec`. */
export function formatDayLabel(key: string): string {
  if (key === todayKey()) return 'Today';
  if (key === toDateKey(addDays(new Date(), -1))) return 'Yesterday';
  return fromDateKey(key).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
}

/** `23 – 29 Nov`, or `27 Nov – 3 Dec` when the range spans two months. */
export function formatRange(startKey: string, endKey: string): string {
  const start = fromDateKey(startKey);
  const end = fromDateKey(endKey);
  const endLabel = end.toLocaleDateString([], { day: 'numeric', month: 'short' });
  const sameMonth = start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear();
  const startLabel = sameMonth ? String(start.getDate()) : start.toLocaleDateString([], { day: 'numeric', month: 'short' });
  const year = end.getFullYear() !== new Date().getFullYear() ? ` ${end.getFullYear()}` : '';
  return `${startLabel} – ${endLabel}${year}`;
}

export function lastNDays(n: number, end = new Date()): string[] {
  return Array.from({ length: n }, (_, i) => toDateKey(addDays(end, i - n + 1)));
}

export function formatTime(hour: number, minute: number): string {
  const h = hour % 12 === 0 ? 12 : hour % 12;
  return `${h}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
}

export function mealTypeForNow(date = new Date()) {
  const h = date.getHours();
  if (h < 4) return 'snack' as const;
  if (h < 11) return 'breakfast' as const;
  if (h < 16) return 'lunch' as const;
  if (h < 21) return 'dinner' as const;
  return 'snack' as const;
}
