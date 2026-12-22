import type { Session } from "./types";
import type { PropertyFilters } from "./property-filters";
import { localMidnight } from "./dates";
import { sessionDurationSec } from "./format";

function inRange(value: number | null, min?: number, max?: number): boolean {
  if (min == null && max == null) return true;
  if (value === null) return false;
  return (min == null || value >= min) && (max == null || value <= max);
}

/**
 * Apply status + property filters to a session array. SessionsPage runs this
 * once and hands the result to the table, metrics strip and analytics, so all
 * three always show the same subset.
 */
export function filterSessions(
  sessions: Session[],
  statusFilter: string,
  filters: PropertyFilters,
): Session[] {
  const from = filters.createdAfter
    ? localMidnight(filters.createdAfter).getTime()
    : -Infinity;
  const until = filters.createdBefore
    ? localMidnight(filters.createdBefore, 1).getTime()
    : Infinity;

  return sessions.filter((s) => {
    const created = new Date(s.createdAt).getTime();
    return (
      (statusFilter === "ALL" || s.status === statusFilter) &&
      created >= from &&
      created < until &&
      inRange(sessionDurationSec(s), filters.durationMin, filters.durationMax) &&
      (!filters.regions || filters.regions.includes(s.region)) &&
      inRange(s.proxyBytes ?? 0, filters.proxyBytesMin, filters.proxyBytesMax)
    );
  });
}
