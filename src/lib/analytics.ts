import type { Session, SessionStatus } from "./types";
import { addDays, toLocalDay } from "./dates";
import { finishedDurationSec } from "./format";
import { splitKeyPath } from "./key-path";
import { STATUS_CONFIG } from "./status";

// ── Types ──────────────────────────────────────────────────────────

export type VolumeDataPoint = Record<SessionStatus, number> & {
  date: string; // local day, "2024-01-15"
};

export interface StatusCount {
  status: SessionStatus;
  count: number;
  percentage: number;
}

export interface DurationBucket {
  label: string;
  min: number; // seconds
  max: number; // seconds (Infinity for last)
  count: number;
}

export interface MetadataGroup {
  /** Unique within a result; a real value can share its label with a special group. */
  id: string;
  value: string;
  count: number;
  avgDurationSec: number | null;
  errorRate: number; // 0-1
  avgProxyBytes: number;
  isSpecial: boolean; // "(no value)", "(object)" and "(other)"
}

export interface ConcurrencyDataPoint {
  time: number;
  label: string;
  peak: number;
}

export interface ConcurrencySummary {
  peakConcurrency: number;
  /** Time-weighted: total session time divided by the time range. */
  avgConcurrency: number;
  peakTime: string | null;
  granularity: string;
}

export interface ConcurrencyResult {
  data: ConcurrencyDataPoint[];
  summary: ConcurrencySummary;
}

// ── Helpers ────────────────────────────────────────────────────────

function mean(values: number[]): number | null {
  return values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : null;
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Durations of finished sessions, in seconds. */
export function finishedDurations(sessions: Session[]): number[] {
  return sessions.map(finishedDurationSec).filter((d): d is number => d !== null);
}

export function averageDuration(sessions: Session[]): number | null {
  return mean(finishedDurations(sessions));
}

function resolveKeyPath(
  metadata: Record<string, unknown> | undefined,
  keyPath: string,
): unknown {
  if (!metadata) return undefined;
  const segments = splitKeyPath(keyPath);
  let current: unknown = metadata;
  for (const segment of segments) {
    if (current === null || current === undefined || typeof current !== "object") {
      return undefined;
    }
    current = (current as Record<string, unknown>)[segment];
  }
  return current;
}

// ── Volume by day ──────────────────────────────────────────────────

const ALL_STATUSES = Object.keys(STATUS_CONFIG) as SessionStatus[];

/** One point per local day from first to last session, including empty days. */
export function computeVolumeByDay(sessions: Session[]): VolumeDataPoint[] {
  const byDay = new Map<string, Session[]>();
  let first: string | undefined;
  let last: string | undefined;
  for (const s of sessions) {
    const day = toLocalDay(new Date(s.createdAt));
    const existing = byDay.get(day);
    if (existing) existing.push(s);
    else byDay.set(day, [s]);
    if (first === undefined || day < first) first = day;
    if (last === undefined || day > last) last = day;
  }
  if (first === undefined || last === undefined) return [];

  const points: VolumeDataPoint[] = [];
  for (let day = first; day <= last; day = addDays(day, 1)) {
    const point = { date: day } as VolumeDataPoint;
    for (const status of ALL_STATUSES) point[status] = 0;
    for (const s of byDay.get(day) ?? []) {
      if (s.status in STATUS_CONFIG) point[s.status]++;
    }
    points.push(point);
  }
  return points;
}

// ── Status breakdown ───────────────────────────────────────────────

export function computeStatusBreakdown(sessions: Session[]): StatusCount[] {
  const counts = new Map<SessionStatus, number>();
  for (const status of ALL_STATUSES) counts.set(status, 0);
  for (const s of sessions) counts.set(s.status, (counts.get(s.status) ?? 0) + 1);

  const total = sessions.length || 1;
  return ALL_STATUSES.map((status) => ({
    status,
    count: counts.get(status)!,
    percentage: (counts.get(status)! / total) * 100,
  }));
}

// ── Duration distribution ──────────────────────────────────────────

const DURATION_BUCKETS: Array<{ label: string; min: number; max: number }> = [
  { label: "0-10s", min: 0, max: 10 },
  { label: "10-30s", min: 10, max: 30 },
  { label: "30s-1m", min: 30, max: 60 },
  { label: "1-5m", min: 60, max: 300 },
  { label: "5-15m", min: 300, max: 900 },
  { label: "15-30m", min: 900, max: 1800 },
  { label: "30m-1h", min: 1800, max: 3600 },
  { label: "1h+", min: 3600, max: Infinity },
];

export function computeDurationDistribution(sessions: Session[]): DurationBucket[] {
  const buckets: DurationBucket[] = DURATION_BUCKETS.map((b) => ({ ...b, count: 0 }));

  for (const s of sessions) {
    const dur = finishedDurationSec(s);
    if (dur === null) continue;
    for (const bucket of buckets) {
      if (dur >= bucket.min && dur < bucket.max) {
        bucket.count++;
        break;
      }
    }
  }

  return buckets;
}

// ── Metadata-driven grouping ───────────────────────────────────────

/**
 * Group sessions by a metadata value: the topN most common values, then the
 * special groups (remaining values merged, objects, sessions without the key).
 */
export function computeMetadataGroups(
  sessions: Session[],
  keyPath: string,
  topN: number,
): MetadataGroup[] {
  const byValue = new Map<string, Session[]>();
  const missing: Session[] = [];
  const objects: Session[] = [];

  for (const s of sessions) {
    const raw = resolveKeyPath(s.userMetadata, keyPath);
    if (raw === undefined || raw === null) missing.push(s);
    else if (typeof raw === "object") objects.push(s);
    else {
      const key = String(raw);
      const group = byValue.get(key);
      if (group) group.push(s);
      else byValue.set(key, [s]);
    }
  }

  const ranked = [...byValue].sort((a, b) => b[1].length - a[1].length);
  const other = ranked.slice(topN).flatMap(([, group]) => group);

  return [
    ...ranked.slice(0, topN).map(([value, group]) => aggregateGroup(value, group, false)),
    ...([["(other)", other], ["(object)", objects], ["(no value)", missing]] as const)
      .filter(([, group]) => group.length > 0)
      .map(([label, group]) => aggregateGroup(label, group, true)),
  ];
}

function aggregateGroup(value: string, sessions: Session[], isSpecial: boolean): MetadataGroup {
  const count = sessions.length;
  return {
    id: `${isSpecial ? "special" : "value"}:${value}`,
    value,
    count,
    avgDurationSec: averageDuration(sessions),
    errorRate: sessions.filter((s) => s.status === "ERROR").length / count,
    avgProxyBytes: sessions.reduce((sum, s) => sum + (s.proxyBytes ?? 0), 0) / count,
    isSpecial,
  };
}

// ── Concurrency over time ─────────────────────────────────────────

const EMPTY_CONCURRENCY: ConcurrencyResult = {
  data: [],
  summary: { peakConcurrency: 0, avgConcurrency: 0, peakTime: null, granularity: "1-minute" },
};

function floorMinute(ms: number): number {
  return ms - (ms % 60_000);
}

function ceilMinute(ms: number): number {
  const rem = ms % 60_000;
  return rem === 0 ? ms : ms + (60_000 - rem);
}

function determineBucketSize(totalMinutes: number): { size: number; granularity: string } {
  if (totalMinutes < 1440) return { size: 1, granularity: "1-minute" };
  if (totalMinutes < 10_080) return { size: 5, granularity: "5-minute" };
  if (totalMinutes < 43_200) return { size: 15, granularity: "15-minute" };
  return { size: 60, granularity: "1-hour" };
}

function formatBucketLabel(epochMs: number, totalRangeMs: number): string {
  const d = new Date(epochMs);
  if (totalRangeMs < 24 * 3600_000) {
    return d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false });
  }
  if (totalRangeMs < 7 * 24 * 3600_000) {
    return (
      d.toLocaleDateString("en-US", { weekday: "short" }) +
      " " +
      d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false })
    );
  }
  if (totalRangeMs < 30 * 24 * 3600_000) {
    return (
      d.toLocaleDateString("en-US", { month: "short", day: "numeric" }) +
      " " +
      d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false })
    );
  }
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function computeConcurrency(sessions: Session[]): ConcurrencyResult {
  // Phase 1: Build events
  const now = Date.now();
  const events: Array<{ time: number; delta: number }> = [];
  let totalSessionMs = 0;

  for (const s of sessions) {
    if (!s.startedAt) continue;
    const startMs = new Date(s.startedAt).getTime();
    const endMs = s.endedAt ? new Date(s.endedAt).getTime() : now;
    if (endMs <= startMs) continue;
    totalSessionMs += endMs - startMs;
    events.push({ time: startMs, delta: 1 });
    events.push({ time: endMs, delta: -1 });
  }

  if (events.length === 0) return EMPTY_CONCURRENCY;

  // Phase 2: Sweep line
  events.sort((a, b) => a.time - b.time || a.delta - b.delta);

  const changePoints: Array<{ time: number; count: number }> = [];
  let runningCount = 0;
  for (const e of events) {
    runningCount += e.delta;
    changePoints.push({ time: e.time, count: runningCount });
  }

  // Phase 3: Minute-level bucketing
  const rangeStart = floorMinute(changePoints[0].time);
  const rangeEnd = ceilMinute(changePoints[changePoints.length - 1].time);
  const totalMinutes = Math.max(1, (rangeEnd - rangeStart) / 60_000);

  const minutePeaks: number[] = new Array(totalMinutes);
  let cpIdx = 0;
  let carry = 0;
  let overallPeak = 0;
  let overallPeakMinuteIdx = 0;

  for (let i = 0; i < totalMinutes; i++) {
    const bucketStart = rangeStart + i * 60_000;
    const bucketEnd = bucketStart + 60_000;
    let peak = carry;

    while (cpIdx < changePoints.length && changePoints[cpIdx].time < bucketEnd) {
      if (changePoints[cpIdx].time >= bucketStart) {
        peak = Math.max(peak, changePoints[cpIdx].count);
      }
      carry = changePoints[cpIdx].count;
      cpIdx++;
    }

    minutePeaks[i] = peak;

    if (peak > overallPeak) {
      overallPeak = peak;
      overallPeakMinuteIdx = i;
    }
  }

  const avgConcurrency =
    totalSessionMs / (changePoints[changePoints.length - 1].time - changePoints[0].time);
  const peakTimeMs = rangeStart + overallPeakMinuteIdx * 60_000;

  // Phase 4: Downsample for rendering
  const { size: bucketSizeMin, granularity } = determineBucketSize(totalMinutes);
  const totalRangeMs = rangeEnd - rangeStart;
  const data: ConcurrencyDataPoint[] = [];

  for (let i = 0; i < totalMinutes; i += bucketSizeMin) {
    const sliceEnd = Math.min(i + bucketSizeMin, totalMinutes);
    let maxPeak = 0;
    for (let j = i; j < sliceEnd; j++) {
      if (minutePeaks[j] > maxPeak) maxPeak = minutePeaks[j];
    }
    const time = rangeStart + i * 60_000;
    data.push({
      time,
      label: formatBucketLabel(time, totalRangeMs),
      peak: maxPeak,
    });
  }

  return {
    data,
    summary: {
      peakConcurrency: overallPeak,
      avgConcurrency,
      peakTime: new Date(peakTimeMs).toISOString(),
      granularity,
    },
  };
}

// ── Arrivals (input for frequency analysis) ───────────────────────

const MAX_ARRIVAL_MINUTES = 90 * 1440;

/** Sessions created in each minute, over at most the latest 90 days. */
export function computeArrivalsPerMinute(sessions: Session[]): number[] {
  if (sessions.length === 0) return [];
  const minutes = sessions.map((s) => Math.floor(new Date(s.createdAt).getTime() / 60_000));
  const last = minutes.reduce((a, b) => Math.max(a, b));
  const first = Math.max(
    minutes.reduce((a, b) => Math.min(a, b)),
    last - MAX_ARRIVAL_MINUTES + 1,
  );
  const arrivals = new Array<number>(last - first + 1).fill(0);
  for (const m of minutes) if (m >= first) arrivals[m - first]++;
  return arrivals;
}
