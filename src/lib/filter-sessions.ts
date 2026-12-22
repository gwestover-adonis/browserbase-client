import type { Session } from "./types";
import type { PropertyFilters } from "./property-filters";
import { sessionDurationSec } from "./format";

/** Shared predicates — used by filterSessions and columns.tsx filterFns. */

export function matchesStatus(status: string, filter: string): boolean {
  if (!filter || filter === "ALL") return true;
  return status === filter;
}

export function matchesCreatedAt(
  createdAt: string,
  after?: string,
  before?: string,
): boolean {
  if (!after && !before) return true;
  const created = new Date(createdAt).getTime();
  if (after && created < new Date(after).getTime()) return false;
  if (before && created > new Date(before + "T23:59:59").getTime()) return false;
  return true;
}

export function matchesDuration(
  durationSec: number | null,
  min?: number,
  max?: number,
): boolean {
  if (min == null && max == null) return true;
  if (durationSec === null) return false;
  if (min != null && durationSec < min) return false;
  if (max != null && durationSec > max) return false;
  return true;
}

export function matchesRegion(region: string, regions?: string[]): boolean {
  if (!regions || regions.length === 0) return true;
  return regions.includes(region);
}

export function matchesProxyBytes(
  bytes: number,
  min?: number,
  max?: number,
): boolean {
  if (min == null && max == null) return true;
  if (min != null && bytes < min) return false;
  if (max != null && bytes > max) return false;
  return true;
}

/**
 * Apply status + property filters to a session array.
 * Uses the same predicates as columns.tsx so analytics matches the table.
 */
export function filterSessions(
  sessions: Session[],
  statusFilter: string,
  propertyFilters: PropertyFilters,
): Session[] {
  return sessions.filter(
    (s) =>
      matchesStatus(s.status, statusFilter) &&
      matchesCreatedAt(s.createdAt, propertyFilters.createdAfter, propertyFilters.createdBefore) &&
      matchesDuration(
        sessionDurationSec(s),
        propertyFilters.durationMin,
        propertyFilters.durationMax,
      ) &&
      matchesRegion(s.region, propertyFilters.regions) &&
      matchesProxyBytes(
        s.proxyBytes ?? 0,
        propertyFilters.proxyBytesMin,
        propertyFilters.proxyBytesMax,
      ),
  );
}
