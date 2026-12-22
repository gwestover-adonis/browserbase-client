import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

const KEY = "test-key";
type App = typeof import("./app.js").app;
let app: App;

beforeAll(async () => {
  vi.stubEnv("BROWSERBASE_API_KEY_DEV", KEY);
  vi.stubEnv("BROWSERBASE_API_URL", "http://upstream.test/v1");
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  ({ app } = await import("./app.js"));
});
afterEach(() => vi.unstubAllGlobals());
afterAll(() => vi.unstubAllEnvs());

function stubUpstream(respond: () => Response | Promise<Response>) {
  const upstream = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () => respond());
  vi.stubGlobal("fetch", upstream);
  return upstream;
}

function get(path: string, headers: Record<string, string> = {}) {
  return app.request(path, {
    headers: { Host: "localhost:3002", "X-BB-Project": "dev", ...headers },
  });
}

describe("proxy", () => {
  it("forwards status and q with the project's key", async () => {
    const upstream = stubUpstream(() => Response.json([]));
    const res = await get("/api/sessions?status=ERROR&q=a&extra=1");
    expect(res.status).toBe(200);
    expect(upstream.mock.calls[0][0]).toBe("http://upstream.test/v1/sessions?status=ERROR&q=a");
    expect(upstream.mock.calls[0][1]?.headers).toEqual({ "X-BB-API-Key": KEY });
  });

  it.each([
    "..%2Fprojects",
    "..%2Fcontexts%2Fabc%3Fx=1%23",
    "abc%23",
    "%2E%2E",
    "a%2Fb",
  ])("refuses the session id %s", async (id) => {
    const upstream = stubUpstream(() => Response.json({}));
    const res = await get(`/api/sessions/${id}/logs`);
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(upstream).not.toHaveBeenCalled();
  });

  it("accepts a UUID", async () => {
    const upstream = stubUpstream(() => Response.json([]));
    await get("/api/sessions/3fa85f64-5717-4562-b3fc-2c963f66afa6/logs");
    expect(upstream.mock.calls[0][0]).toMatch(/\/sessions\/3fa85f64-[\w-]+\/logs$/);
  });

  it.each(["evil.com", "evil.com:3002", "192.168.1.5:3002", "localhost.evil.com"])(
    "refuses Host %s",
    async (Host) => {
      const upstream = stubUpstream(() => Response.json([]));
      expect((await get("/api/sessions", { Host })).status).toBe(403);
      expect((await get("/api/projects", { Host })).status).toBe(403);
      expect(upstream).not.toHaveBeenCalled();
    },
  );

  it.each(["127.0.0.1:3002", "[::1]:3002", "localhost"])("accepts Host %s", async (Host) => {
    expect((await get("/api/health", { Host })).status).toBe(200);
  });

  it("explains failures as JSON", async () => {
    stubUpstream(() => {
      throw new TypeError("fetch failed");
    });
    expect((await get("/api/sessions")).status).toBe(502);

    stubUpstream(() => {
      throw new DOMException("timed out", "TimeoutError");
    });
    expect((await get("/api/sessions")).status).toBe(504);

    stubUpstream(() => new Response("<html>", { status: 503, headers: { "Content-Type": "text/html" } }));
    const html = await get("/api/sessions");
    expect(html.status).toBe(502);
    expect(await html.json()).toHaveProperty("error");

    stubUpstream(() => Response.json({ message: "bad key" }, { status: 401 }));
    const denied = await get("/api/sessions");
    expect(denied.status).toBe(401);
    expect(await denied.json()).toEqual({ message: "bad key" });
  });

  it("rejects a missing or unknown project", async () => {
    expect((await get("/api/sessions", { "X-BB-Project": "nope" })).status).toBe(400);
    expect((await app.request("/api/sessions", { headers: { Host: "localhost" } })).status).toBe(400);
  });
});
