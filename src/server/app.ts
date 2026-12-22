import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { sessions } from "./routes/sessions.js";
import { getProjects } from "./projects.js";

const LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]"]);

export const app = new Hono();

app.use("*", logger());

// The proxy has no login, so only local pages may use it. Binding to loopback
// keeps other machines out; checking Host stops a website from pointing its own
// domain at 127.0.0.1 (DNS rebinding) to read sessions through the browser.
app.use("*", async (c, next) => {
  const hostname = (c.req.header("Host") ?? "").replace(/:\d+$/, "").toLowerCase();
  if (!LOCAL_HOSTNAMES.has(hostname)) {
    return c.json({ error: "This server only accepts local requests." }, 403);
  }
  await next();
});

app.use(
  "*",
  cors({
    origin: (process.env.CORS_ORIGIN ?? "http://localhost:5173").split(","),
    allowMethods: ["GET"],
    allowHeaders: ["X-BB-Project"],
  }),
);

app.get("/api/projects", (c) => c.json(getProjects()));

app.route("/api/sessions", sessions);

app.get("/api/health", (c) => c.json({ ok: true }));
