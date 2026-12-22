import { afterEach, describe, expect, it, vi } from "vitest";
import { computeVolumeByDay } from "./analytics";
import { filterSessions } from "./filter-sessions";
import { defaultFilters, isFiltersActive, normalizeRegions, KNOWN_REGIONS } from "./property-filters";
import { makeSession } from "./test-session";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

const HOUR = 3600_000;

/** One session at the top of every UTC hour, Dec 18 to Dec 23. */
const hourly = Array.from({ length: 24 * 6 }, (_, i) =>
  makeSession({ createdAt: new Date(Date.UTC(2026, 11, 18) + i * HOUR).toISOString() }),
);

describe.each(["America/Los_Angeles", "Asia/Tokyo", "Asia/Kolkata", "UTC"])("dates in %s", (tz) => {
  it("selects exactly one local day, matching one chart bar", () => {
    vi.stubEnv("TZ", tz);
    const day = filterSessions(hourly, "ALL", {
      createdAfter: "2026-12-20",
      createdBefore: "2026-12-20",
    });
    expect(day).toHaveLength(24);
    const volume = computeVolumeByDay(day);
    expect(volume.map((p) => p.date)).toEqual(["2026-12-20"]);
    expect(volume[0].COMPLETED).toBe(24);
  });

  it("includes the last instant of the day and excludes the next midnight", () => {
    vi.stubEnv("TZ", tz);
    const at = (ms: number) =>
      makeSession({ createdAt: new Date(new Date(2026, 11, 21).getTime() + ms).toISOString() });
    const kept = filterSessions([at(-1), at(0)], "ALL", { createdBefore: "2026-12-20" });
    expect(kept).toHaveLength(1);
  });
});

it("handles the 23-hour day when clocks change", () => {
  vi.stubEnv("TZ", "America/New_York");
  const sessions = Array.from({ length: 72 }, (_, i) =>
    makeSession({ createdAt: new Date(Date.UTC(2026, 2, 7) + i * HOUR).toISOString() }),
  );
  const day = { createdAfter: "2026-03-08", createdBefore: "2026-03-08" };
  expect(filterSessions(sessions, "ALL", day)).toHaveLength(23);
});

it("defaults to the last 7 local days", () => {
  vi.stubEnv("TZ", "America/Los_Angeles");
  vi.useFakeTimers({ now: new Date("2026-12-23T02:00:00Z") }); // still Dec 22 in LA
  expect(defaultFilters()).toEqual({ createdAfter: "2026-12-15" });
});

describe("regions", () => {
  const sessions = ["us-west-2", "us-west-9"].map((region) => makeSession({ region }));

  it("shows unlisted regions unless a region filter is set", () => {
    expect(filterSessions(sessions, "ALL", {})).toHaveLength(2);
    expect(filterSessions(sessions, "ALL", { regions: ["us-west-2"] })).toHaveLength(1);
    expect(filterSessions(sessions, "ALL", { regions: [] })).toHaveLength(0);
  });

  it("treats every known region as no filter", () => {
    expect(normalizeRegions([...KNOWN_REGIONS])).toBeUndefined();
    expect(isFiltersActive({ regions: undefined })).toBe(false);
    expect(isFiltersActive({ regions: [] })).toBe(true);
  });
});

it("filters status, duration and proxy bytes", () => {
  const short = makeSession({ status: "ERROR", durationSec: 5, proxyBytes: 10 });
  const long = makeSession({ durationSec: 500, proxyBytes: 9000 });
  const unstarted = makeSession({ startedAt: null, endedAt: null });
  const all = [short, long, unstarted];
  expect(filterSessions(all, "ERROR", {})).toEqual([short]);
  expect(filterSessions(all, "ALL", { durationMin: 100 })).toEqual([long]);
  expect(filterSessions(all, "ALL", { durationMin: 0 })).toEqual([short, long]);
  expect(filterSessions(all, "ALL", { proxyBytesMin: 1, proxyBytesMax: 10 })).toEqual([short]);
});
