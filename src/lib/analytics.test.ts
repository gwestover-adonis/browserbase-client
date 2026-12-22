import { describe, expect, it } from "vitest";
import {
  averageDuration,
  computeArrivalsPerMinute,
  computeConcurrency,
  computeDurationDistribution,
  computeMetadataGroups,
  computeStatusBreakdown,
  computeVolumeByDay,
  finishedDurations,
  median,
} from "./analytics";
import { formatBytes } from "./format";
import { makeSession } from "./test-session";
import type { Session } from "./types";

const T0 = new Date(2026, 11, 20, 12).getTime();
const at = (ms: number, extra: Parameters<typeof makeSession>[0] = {}) =>
  makeSession({ createdAt: new Date(T0 + ms).toISOString(), ...extra });
const DAY = 86_400_000;

describe("computeVolumeByDay", () => {
  it("fills empty days and counts every status", () => {
    const volume = computeVolumeByDay([at(0, { status: "PENDING" }), at(3 * DAY), at(3 * DAY)]);
    expect(volume.map((p) => p.date)).toEqual(["2026-12-20", "2026-12-21", "2026-12-22", "2026-12-23"]);
    expect(volume[0]).toMatchObject({ PENDING: 1, COMPLETED: 0 });
    expect(volume[3].COMPLETED).toBe(2);
  });

  it("never yields NaN for a status added later", () => {
    const [point] = computeVolumeByDay([at(0, { status: "NEW" as Session["status"] })]);
    expect(Object.values(point).some((v) => Number.isNaN(v))).toBe(false);
  });

  it("copes with 200,000 sessions", () => {
    const many = new Array<Session>(200_000).fill(at(0));
    expect(computeVolumeByDay(many)[0].COMPLETED).toBe(200_000);
    expect(computeArrivalsPerMinute(many)).toEqual([200_000]);
  });
});

it("includes PENDING in the status breakdown", () => {
  const breakdown = computeStatusBreakdown([at(0, { status: "PENDING" }), at(0)]);
  expect(breakdown.find((s) => s.status === "PENDING")).toMatchObject({ count: 1, percentage: 50 });
});

describe("durations", () => {
  const running = at(-10 * 3600_000, { status: "RUNNING", endedAt: null });

  it("ignores sessions still in flight everywhere", () => {
    const sessions = [at(0), at(0), running];
    expect(averageDuration(sessions)).toBe(60);
    expect(finishedDurations(sessions)).toEqual([60, 60]);
    expect(computeDurationDistribution(sessions).reduce((n, b) => n + b.count, 0)).toBe(2);
    expect(computeMetadataGroups(sessions, "x", 5)[0].avgDurationSec).toBe(60);
  });

  it("takes a true median", () => {
    expect(median([10, 100])).toBe(55);
    expect(median([3, 1, 2])).toBe(2);
    expect(median([])).toBeNull();
  });
});

describe("computeMetadataGroups", () => {
  const meta = (userMetadata: Record<string, unknown>, extra = {}) => at(0, { userMetadata, ...extra });

  it("resolves nested and dotted keys", () => {
    const sessions = [meta({ "app.name": "flat", app: { name: "nested" } })];
    expect(computeMetadataGroups(sessions, "app\\.name", 5)[0].value).toBe("flat");
    expect(computeMetadataGroups(sessions, "app.name", 5)[0].value).toBe("nested");
  });

  it("keeps real values apart from the special groups", () => {
    const sessions = [meta({ k: "(no value)" }), meta({}), meta({ k: { a: 1 } })];
    const groups = computeMetadataGroups(sessions, "k", 5);
    expect(new Set(groups.map((g) => g.id)).size).toBe(3);
    expect(groups.map((g) => g.isSpecial)).toEqual([false, true, true]);
  });

  it("weights the merged average by finished sessions only", () => {
    const sessions = [
      meta({ k: "top" }), meta({ k: "top" }), meta({ k: "top" }),
      meta({ k: "a" }, { durationSec: 10 }),
      meta({ k: "b" }, { durationSec: 100 }),
      meta({ k: "b" }, { status: "RUNNING", endedAt: null }),
    ];
    const other = computeMetadataGroups(sessions, "k", 1)[1];
    expect(other).toMatchObject({ value: "(other)", count: 3, avgDurationSec: 55 });
  });

  it("survives missing proxyBytes", () => {
    const broken = meta({ k: "a" }, { proxyBytes: undefined });
    expect(computeMetadataGroups([broken], "k", 5)[0].avgProxyBytes).toBe(0);
  });
});

describe("computeConcurrency", () => {
  it("reports a time-weighted average", () => {
    const sessions = Array.from({ length: 61 }, (_, i) => at(i * 60_000, { durationSec: 5 }));
    const { summary } = computeConcurrency(sessions);
    expect(summary.peakConcurrency).toBe(1);
    expect(summary.avgConcurrency).toBeCloseTo(5 / 60, 2);
  });

  it("matches a brute-force peak", () => {
    let seed = 1;
    const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    for (let trial = 0; trial < 30; trial++) {
      const sessions = Array.from({ length: 25 }, () =>
        at(Math.floor(next() * 3600_000), { durationSec: 1 + Math.floor(next() * 900) }),
      );
      const spans = sessions.map((s) => [Date.parse(s.startedAt!), Date.parse(s.endedAt!)]);
      const peak = Math.max(...spans.map(([t]) => spans.filter(([a, b]) => a <= t && t < b).length));
      expect(computeConcurrency(sessions).summary.peakConcurrency).toBe(peak);
    }
  });
});

it("formats every byte size", () => {
  expect(formatBytes(3 * 1024 ** 4)).toBe("3.0 TB");
  expect(formatBytes(5000 * 1024 ** 5)).toBe("5000.0 PB");
  expect(formatBytes(0.4)).toBe("0 B");
  expect(formatBytes(1536)).toBe("1.5 KB");
});
