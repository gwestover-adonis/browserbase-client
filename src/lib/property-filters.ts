import { addDays, toLocalDay } from "./dates";

export interface PropertyFilters {
  /** First local day to include, "YYYY-MM-DD". */
  createdAfter?: string;
  /** Last local day to include, "YYYY-MM-DD". */
  createdBefore?: string;
  durationMin?: number;
  durationMax?: number;
  /** undefined = every region, including ones not in KNOWN_REGIONS; [] = none. */
  regions?: string[];
  proxyBytesMin?: number;
  proxyBytesMax?: number;
}

export const KNOWN_REGIONS = [
  "us-west-2",
  "us-east-1",
  "eu-central-1",
  "ap-southeast-1",
] as const;

const DEFAULT_WINDOW_DAYS = 7;

export function defaultFilters(): PropertyFilters {
  return { createdAfter: addDays(toLocalDay(new Date()), -DEFAULT_WINDOW_DAYS) };
}

/** Selecting every known region means "no region filter". */
export function normalizeRegions(regions: string[]): string[] | undefined {
  return KNOWN_REGIONS.every((r) => regions.includes(r)) ? undefined : regions;
}

export function isFiltersActive(filters: PropertyFilters): boolean {
  return Object.values(filters).some((v) => v != null);
}
