import type { SessionLog } from "./types";

export function logTimestamp(log: SessionLog): number | undefined {
  return log.timestamp ?? log.request?.timestamp ?? log.response?.timestamp;
}

const NOISE_PARAMS = new Set(["frameId", "sessionId"]);

/** One-line description of a CDP log entry. */
export function summarizeLog(log: SessionLog): string {
  const params = log.request?.params ?? {};
  const { url, expression, selector } = params;
  if (url) return String(url);
  if (expression) return String(expression).slice(0, 80);
  if (selector) return String(selector);

  const keys = Object.keys(params).filter((k) => !NOISE_PARAMS.has(k));
  if (keys.length > 0) return keys.slice(0, 3).join(", ");

  const [first] = Object.entries(log.response?.result ?? {});
  return first ? `${first[0]}: ${JSON.stringify(first[1])}`.slice(0, 80) : "";
}
