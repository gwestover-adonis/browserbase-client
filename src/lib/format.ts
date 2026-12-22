import type { Session } from "./types";
import { localMidnight } from "./dates";

export function formatBytes(bytes: number): string {
  if (bytes === 0) return "—";
  const units = ["B", "KB", "MB", "GB", "TB", "PB"];
  const exponent = Math.floor(Math.log(bytes) / Math.log(1024));
  const i = Math.min(Math.max(exponent, 0), units.length - 1);
  const value = bytes / Math.pow(1024, i);
  return `${value.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

/** Elapsed seconds; running sessions use Date.now() as end. */
export function sessionDurationSec(
  s: Pick<Session, "startedAt" | "endedAt">,
): number | null {
  if (!s.startedAt) return null;
  const start = new Date(s.startedAt).getTime();
  const end = s.endedAt ? new Date(s.endedAt).getTime() : Date.now();
  return (end - start) / 1000;
}

/**
 * Final duration, or null while a session is still in flight. Averages, medians
 * and histograms use this so an unfinished session can't skew them.
 */
export function finishedDurationSec(
  s: Pick<Session, "startedAt" | "endedAt">,
): number | null {
  return s.endedAt ? sessionDurationSec(s) : null;
}

/** Humanize a duration already expressed in seconds (analytics averages, etc.). */
export function formatSeconds(sec: number | null): string {
  if (sec === null) return "-";
  if (sec < 1) return `${Math.round(sec * 1000)}ms`;
  if (sec < 60) return `${sec.toFixed(1)}s`;
  const min = sec / 60;
  if (min < 60) return `${min.toFixed(1)}m`;
  return `${(min / 60).toFixed(1)}h`;
}

export function formatDuration(startedAt: string | null, endedAt?: string | null): string {
  if (!startedAt) return "-";
  const start = new Date(startedAt).getTime();
  const end = endedAt ? new Date(endedAt).getTime() : Date.now();
  const diffMs = end - start;

  if (diffMs < 1000) return `${diffMs}ms`;

  const totalSeconds = Math.floor(diffMs / 1000);
  if (totalSeconds < 60) return `${totalSeconds}s`;

  const minutes = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  if (minutes < 60) return `${minutes}m ${secs}s`;

  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${hours}h ${mins}m ${secs}s`;
}

export function formatTimestamp(iso?: string | null): string {
  if (!iso) return "-";
  return new Date(iso).toLocaleString();
}

export function formatRelativeTime(iso: string | null): string {
  if (!iso) return "-";
  const date = new Date(iso);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);

  if (diffMin < 1) return "just now";
  if (diffMin < 60) return `${diffMin}m ago`;

  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;

  return date.toLocaleDateString();
}

export function formatLogTime(epochMs: number): string {
  return new Date(epochMs).toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    fractionalSecondDigits: 3,
  });
}

export function formatDateLabel(day: string): string {
  return localMidnight(day).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function formatPeakTime(iso: string | null): string {
  if (!iso) return "-";
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}
