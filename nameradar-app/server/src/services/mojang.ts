// Mojang / Minecraft services HTTP calls. Every call goes through the shared
// rate limiter, is timed, and is recorded in request_log for latency stats.
import { backoff, take } from "../ratelimit";
import { all, nowIso, run } from "../db";

const MC = "https://api.minecraftservices.com";
const UA = "NameRadar/1.0 (+https://sogz.cc/nameradar)";

export interface Timed<T> { status: number; latencyMs: number; body: T | null; at: string }

export async function call<T>(endpoint: string, url: string, init: RequestInit = {}, priority = false): Promise<Timed<T>> {
  await take(priority);
  const at = nowIso();
  const t0 = performance.now();
  let status = 0;
  let body: T | null = null;
  try {
    const r = await fetch(url, { ...init, headers: { "user-agent": UA, accept: "application/json", ...(init.headers || {}) }, signal: AbortSignal.timeout(15000) });
    status = r.status;
    const text = await r.text();
    try { body = text ? (JSON.parse(text) as T) : null; } catch { body = null; }
  } finally {
    const latencyMs = Math.round(performance.now() - t0);
    run("INSERT INTO request_log (at, endpoint, status, latency_ms) VALUES (?, ?, ?, ?)", at, endpoint, status || null, latencyMs);
    if (status === 429) backoff(30000);
  }
  return { status, latencyMs: Math.round(performance.now() - t0), body, at };
}

export function avgLatency(): number | null {
  const r = all<{ l: number }>("SELECT latency_ms AS l FROM request_log WHERE status IS NOT NULL ORDER BY at DESC LIMIT 50");
  return r.length ? Math.round(r.reduce((a, b) => a + b.l, 0) / r.length) : null;
}
export function pruneRequestLog() { run("DELETE FROM request_log WHERE at < ?", new Date(Date.now() - 7 * 864e5).toISOString()); }

/** Public lookup (no auth): which of up to 10 names belong to a profile right now. */
export async function bulkLookup(names: string[]) {
  const init = { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(names.slice(0, 10)) };
  const r = await call<{ id: string; name: string }[]>("profiles/bulk", `${MC}/minecraft/profile/lookup/bulk/byname`, init);
  if (r.status === 404 || r.status === 405) return call<{ id: string; name: string }[]>("profiles/bulk", "https://api.mojang.com/profiles/minecraft", init);
  return r;
}

/** Authenticated availability: AVAILABLE | DUPLICATE | NOT_ALLOWED. */
export const nameAvailability = (token: string, name: string) =>
  call<{ status: "AVAILABLE" | "DUPLICATE" | "NOT_ALLOWED" }>("name/available", `${MC}/minecraft/profile/name/${encodeURIComponent(name)}/available`, { headers: { authorization: `Bearer ${token}` } });

export const profile = (token: string) =>
  call<{ id: string; name: string }>("profile", `${MC}/minecraft/profile`, { headers: { authorization: `Bearer ${token}` } }, true);

export const nameChangeInfo = (token: string) =>
  call<{ changedAt?: string; createdAt?: string; nameChangeAllowed: boolean }>("profile/namechange", `${MC}/minecraft/profile/namechange`, { headers: { authorization: `Bearer ${token}` } }, true);

/** The authorized username change. Only ever called by the scheduler for approved targets. */
export const changeName = (token: string, name: string) =>
  call<{ id?: string; name?: string; errorMessage?: string; details?: { status?: string } }>("profile/name", `${MC}/minecraft/profile/name/${encodeURIComponent(name)}`, { method: "PUT", headers: { authorization: `Bearer ${token}` } }, true);
