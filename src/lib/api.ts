import type {
  Project,
  Session,
  SessionLog,
  SessionDebugInfo,
  SessionsQueryParams,
} from "./types";
import { getSelectedProject } from "./project-state";

const API_BASE = "/api";

/** Pull the message out of a JSON error body, or fall back to the status code. */
async function errorMessage(res: Response): Promise<string> {
  const body = (await res.json().catch(() => null)) as {
    error?: unknown;
    message?: unknown;
  } | null;
  const message = body?.message ?? body?.error;
  return typeof message === "string" ? message : `Request failed (${res.status}).`;
}

async function fetchJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const headers: Record<string, string> = {};
  const project = getSelectedProject();
  if (project) {
    headers["X-BB-Project"] = project;
  }

  const res = await fetch(url, { headers, signal });
  if (!res.ok) throw new Error(await errorMessage(res));
  return res.json() as Promise<T>;
}

export async function listProjects(): Promise<Project[]> {
  return fetchJson<Project[]>(`${API_BASE}/projects`);
}

export async function listSessions(
  params?: SessionsQueryParams,
  signal?: AbortSignal,
): Promise<Session[]> {
  const searchParams = new URLSearchParams();
  if (params?.status) searchParams.set("status", params.status);
  if (params?.q) searchParams.set("q", params.q);

  const qs = searchParams.toString();
  const url = qs
    ? `${API_BASE}/sessions?${qs}`
    : `${API_BASE}/sessions`;

  return fetchJson<Session[]>(url, signal);
}

export async function getSession(id: string): Promise<Session> {
  return fetchJson<Session>(`${API_BASE}/sessions/${id}`);
}

export async function getSessionLogs(id: string): Promise<SessionLog[]> {
  return fetchJson<SessionLog[]>(`${API_BASE}/sessions/${id}/logs`);
}

export async function getSessionDebug(id: string): Promise<SessionDebugInfo> {
  return fetchJson<SessionDebugInfo>(`${API_BASE}/sessions/${id}/debug`);
}

export function getSessionReplayUrl(id: string): string {
  return `https://www.browserbase.com/sessions/${id}`;
}
