export interface Project {
  name: string;
}

export type SessionStatus =
  | "PENDING"
  | "RUNNING"
  | "ERROR"
  | "TIMED_OUT"
  | "COMPLETED";

export interface Session {
  id: string;
  createdAt: string;
  updatedAt: string;
  projectId: string;
  startedAt: string | null;
  endedAt?: string | null;
  expiresAt: string | null;
  status: SessionStatus;
  proxyBytes: number;
  keepAlive: boolean;
  contextId?: string;
  region: string;
  userMetadata?: Record<string, unknown>;
}

/** https://docs.browserbase.com/reference/api/session-logs — timestamps are epoch ms. */
export interface SessionLog {
  method: string;
  timestamp?: number;
  request?: {
    timestamp?: number;
    params?: Record<string, unknown>;
    rawBody?: string;
  };
  response?: {
    timestamp?: number;
    result?: Record<string, unknown>;
    rawBody?: string;
  };
}

export interface SessionDebugInfo {
  debuggerFullscreenUrl: string;
  debuggerUrl: string;
  wsUrl: string;
}

export interface SessionsQueryParams {
  status?: SessionStatus;
  q?: string;
}
