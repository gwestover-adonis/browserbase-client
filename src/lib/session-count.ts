/**
 * The most sessions Browserbase returns from one list request, newest first.
 * Undocumented, and the response has no "more" flag: seen on the live API on
 * 2026-12-22. `status` and `q` apply before the cap.
 */
export const SESSION_LIST_CAP = 15_000;

/** True when older sessions were probably left out of the list. */
export function isCapped(loaded: number): boolean {
  return loaded === SESSION_LIST_CAP;
}

const format = (n: number) => n.toLocaleString("en-US");

interface SessionCount {
  /** Zero-based. */
  pageIndex: number;
  pageSize: number;
  /** Rows left after the in-memory filters. */
  shown: number;
  /** Sessions Browserbase returned. */
  loaded: number;
}

/** "Viewing 1–25 of 15,000+ sessions" */
export function sessionCountLabel({ pageIndex, pageSize, shown, loaded }: SessionCount): string {
  const total = format(loaded) + (isCapped(loaded) ? "+" : "");
  const filtered = shown !== loaded;
  const suffix = `${filtered ? format(shown) : total} sessions${filtered ? ` (filtered from ${total})` : ""}`;
  if (shown === 0) return suffix;

  const first = pageIndex * pageSize + 1;
  const last = Math.min(first + pageSize - 1, shown);
  return `Viewing ${format(first)}–${format(last)} of ${suffix}`;
}
