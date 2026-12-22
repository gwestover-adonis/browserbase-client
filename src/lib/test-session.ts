import type { Session } from "./types";

/** Test fixture: a completed 60s session unless overridden. */
export function makeSession(
  { durationSec = 60, ...overrides }: Partial<Session> & { durationSec?: number } = {},
): Session {
  const createdAt = overrides.createdAt ?? "2026-12-20T12:00:00.000Z";
  const start = new Date(createdAt).getTime();
  return {
    id: "s",
    createdAt,
    updatedAt: createdAt,
    projectId: "p",
    startedAt: createdAt,
    endedAt: new Date(start + durationSec * 1000).toISOString(),
    expiresAt: null,
    status: "COMPLETED",
    proxyBytes: 0,
    keepAlive: false,
    region: "us-west-2",
    ...overrides,
  };
}
