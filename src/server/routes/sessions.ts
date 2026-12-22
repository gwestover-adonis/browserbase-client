import type { Context } from "hono";
import { Hono } from "hono";
import { getApiKeyForProject } from "../projects.js";

const BROWSERBASE_API = process.env.BROWSERBASE_API_URL ?? "https://api.browserbase.com/v1";
const UPSTREAM_TIMEOUT_MS = 30_000;

const sessions = new Hono();

async function proxyGet(c: Context, path: string) {
  const project = c.req.header("X-BB-Project");
  if (!project) return c.json({ error: "Missing X-BB-Project header." }, 400);
  const apiKey = getApiKeyForProject(project);
  if (!apiKey) return c.json({ error: `Unknown project "${project}".` }, 400);

  let res: Response;
  let body: string;
  try {
    res = await fetch(`${BROWSERBASE_API}${path}`, {
      headers: { "X-BB-API-Key": apiKey },
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
    body = await res.text();
  } catch (err) {
    if (err instanceof Error && err.name === "TimeoutError") {
      return c.json({ error: "Browserbase took too long to respond." }, 504);
    }
    console.error("Browserbase request failed:", err);
    return c.json({ error: "Could not reach Browserbase." }, 502);
  }

  const contentType = res.headers.get("Content-Type") ?? "application/json";
  if (!contentType.includes("json")) {
    // Gateway error pages are HTML; the client expects JSON.
    return c.json(
      { error: `Browserbase returned an unexpected response (${res.status}).` },
      502,
    );
  }
  return new Response(body, {
    status: res.status,
    headers: { "Content-Type": contentType },
  });
}

/** The id goes into the upstream path, so "../projects" or "x?y#" must not pass. */
function proxySession(c: Context, suffix = "") {
  const id = c.req.param("id") ?? "";
  if (!/^[\w-]+$/.test(id)) return c.json({ error: "Invalid session id." }, 400);
  return proxyGet(c, `/sessions/${id}${suffix}`);
}

sessions.get("/", (c) => {
  const params = new URLSearchParams();
  for (const name of ["status", "q"]) {
    const value = c.req.query(name);
    if (value) params.set(name, value);
  }
  return proxyGet(c, params.size > 0 ? `/sessions?${params}` : "/sessions");
});

sessions.get("/:id", (c) => proxySession(c));
sessions.get("/:id/logs", (c) => proxySession(c, "/logs"));
sessions.get("/:id/debug", (c) => proxySession(c, "/debug"));

export { sessions };
