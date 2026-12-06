// NameRadar backend entry point: HTTP API, SSE stream and background services.
import { Hono, type Context } from "hono";
import { cors } from "hono/cors";
import { secureHeaders } from "hono/secure-headers";
import { streamSSE } from "hono/streaming";
import { serve } from "@hono/node-server";
import { config } from "./config";
import { initCrypto } from "./crypto";
import { openDb } from "./db";
import { onEvent } from "./bus";
import { login, logout, requireAdmin } from "./services/auth";
import { log, pruneActivity, recentActivity } from "./services/activity";
import * as accounts from "./services/accounts";
import * as targets from "./services/targets";
import * as discovery from "./services/discovery";
import { applyStoredRate, publicSettings, updateSettings } from "./services/settings";
import { sendTest } from "./services/discord";
import { avgLatency, pruneRequestLog } from "./services/mojang";
import { checkTarget, startMonitor, state as monitorState } from "./services/monitor";
import { claimHistory, claimedCount, startScheduler } from "./services/claims";
import type { Overview } from "../../src/lib/shared/types";

initCrypto(config.secret);
openDb(config.dbPath);
applyStoredRate();

const app = new Hono();
app.use("*", secureHeaders());
app.use("/api/*", cors({ origin: config.corsOrigins, allowHeaders: ["authorization", "content-type"], allowMethods: ["GET", "POST", "PATCH", "DELETE"], maxAge: 600 }));

app.onError((err, c) => {
  const status = (err as { status?: number }).status ?? 400;
  return c.json({ error: err.message || "Request failed" }, status as 400);
});
const body = async (c: Context) => (await c.req.json().catch(() => ({}))) as Record<string, unknown>;

// ── public ────────────────────────────────────────────────────────
app.get("/api/health", (c) => c.json({ ok: true, version: config.version }));
app.post("/api/login", async (c) => {
  const b = await body(c);
  const ip = c.req.header("x-forwarded-for")?.split(",")[0].trim() || "local";
  return c.json({ token: login(String(b.password ?? ""), ip) });
});

// Microsoft OAuth redirect target (opened by the browser, not by fetch).
app.get("/auth/microsoft/callback", async (c) => {
  const { code, state, error, error_description } = c.req.query();
  const back = (q: string) => c.redirect(`${config.dashboardUrl}/accounts/?${q}`);
  if (error) return back(`error=${encodeURIComponent(error_description || error)}`);
  if (!code || !state) return back("error=missing_code");
  try {
    const id = await accounts.finishConnect(state, code);
    return back(`connected=${id}`);
  } catch (e) {
    return back(`error=${encodeURIComponent((e as Error).message)}`);
  }
});

// ── admin API ─────────────────────────────────────────────────────
const api = new Hono();
api.use("*", requireAdmin);

api.post("/logout", (c) => { logout(String(c.get("token" as never))); return c.body(null, 204); });

api.get("/overview", (c) => {
  const accs = accounts.listAccounts();
  const ts = targets.listTargets();
  const o: Overview = {
    accounts: accs.filter((a) => a.status === "connected").length,
    eligible: accs.filter((a) => a.eligible).length,
    activeTargets: ts.filter((t) => t.status === "approved").length,
    upcoming: ts.filter((t) => t.releaseAt && Date.parse(t.releaseAt) > Date.now()).length,
    claimed: claimedCount(),
    avgLatencyMs: avgLatency(),
    monitor: monitorState,
    activity: recentActivity(30),
  };
  return c.json(o);
});

api.get("/accounts", (c) => c.json(accounts.listAccounts()));
api.post("/accounts", async (c) => c.json(accounts.addAccount(String((await body(c)).label ?? ""))));
api.patch("/accounts/:id", async (c) => c.json(accounts.renameAccount(c.req.param("id"), String((await body(c)).label ?? ""))));
api.delete("/accounts/:id", (c) => { accounts.removeAccount(c.req.param("id")); return c.body(null, 204); });
api.post("/accounts/:id/connect", (c) => c.json({ url: accounts.startConnect(c.req.param("id")) }));
api.post("/accounts/:id/refresh", async (c) => c.json(await accounts.syncProfile(c.req.param("id"))));

api.get("/targets", (c) => c.json(targets.listTargets()));
api.post("/targets", async (c) => c.json(targets.addTarget(await body(c))));
api.patch("/targets/:id", async (c) => c.json(targets.updateTarget(c.req.param("id"), await body(c))));
api.delete("/targets/:id", (c) => { targets.removeTarget(c.req.param("id")); return c.body(null, 204); });
api.post("/targets/:id/:action", async (c) => {
  const id = c.req.param("id");
  switch (c.req.param("action")) {
    case "approve": return c.json(targets.approveTarget(id));
    case "pause": return c.json(targets.pauseTarget(id));
    case "resume": return c.json(targets.resumeTarget(id));
    case "check": {
      const t = targets.getTarget(id);
      if (!t) throw new Error("Target not found.");
      return c.json(await checkTarget(t));
    }
    default: return c.json({ error: "Unknown action" }, 404);
  }
});

api.get("/discovery", (c) => c.json(discovery.search(c.req.query())));
api.post("/discovery/scan", (c) => c.json({ queued: discovery.scan() }));
api.post("/discovery/import", async (c) => c.json({ added: discovery.importList(String((await body(c)).text ?? "")) }));

api.get("/history", (c) => c.json(claimHistory(c.req.query("q") ?? "")));
api.get("/activity", (c) => c.json(recentActivity(200)));

api.get("/settings", (c) => c.json(publicSettings()));
api.patch("/settings", async (c) => c.json(updateSettings(await body(c))));
api.post("/settings/test-webhook", async (c) => c.json(await sendTest()));

api.get("/events", (c) =>
  streamSSE(c, async (stream) => {
    const off = onEvent((e) => { stream.writeSSE({ event: e.type, data: JSON.stringify(e.data) }).catch(() => {}); });
    stream.onAbort(() => { off(); });
    while (!stream.aborted) {
      await stream.writeSSE({ event: "ping", data: "{}" });
      await stream.sleep(25000);
    }
    off();
  }),
);

app.route("/api", api);

// ── background services ───────────────────────────────────────────
startScheduler();
startMonitor();
discovery.resumeQueue();
setInterval(() => { pruneActivity(); pruneRequestLog(); }, 6 * 36e5);

serve({ fetch: app.fetch, port: config.port }, (i) => {
  log("info", "system", `NameRadar backend v${config.version} listening on port ${i.port}.`);
  if (!config.msClientId) log("warn", "system", "MS_CLIENT_ID is not set: accounts cannot sign in until it is configured.");
  if (!config.msApproved) log("warn", "system", "MS_APP_APPROVED is not true: Minecraft sign-in will fail until Mojang approves the client ID.");
});
