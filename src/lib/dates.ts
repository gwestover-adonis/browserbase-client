/**
 * Calendar days in the user's own timezone, as "YYYY-MM-DD".
 *
 * Date filters, chart buckets and labels must all use these helpers. Note that
 * `new Date("2024-01-15")` is UTC midnight, not local midnight.
 */

export function toLocalDay(date: Date): string {
  const y = String(date.getFullYear()).padStart(4, "0");
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Local midnight at the start of `day`, shifted by whole calendar days (DST-safe). */
export function localMidnight(day: string, offsetDays = 0): Date {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d + offsetDays);
}

export function addDays(day: string, offsetDays: number): string {
  return toLocalDay(localMidnight(day, offsetDays));
}
