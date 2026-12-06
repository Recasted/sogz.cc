// Dashboard authentication: one admin passphrase (scrypt hash in the env),
// random bearer tokens stored only as sha256 hashes, 7-day expiry.
import type { MiddlewareHandler } from "hono";
import { get, nowIso, run } from "../db";
import { randomToken, sha256, verifyPassword } from "../crypto";
import { config } from "../config";

const TTL_MS = 7 * 864e5;
const attempts = new Map<string, { n: number; until: number }>();

export function login(password: string, ip: string): string {
  const a = attempts.get(ip);
  if (a && a.until > Date.now()) throw Object.assign(new Error("Too many attempts. Wait a minute."), { status: 429 });
  if (!verifyPassword(password, config.adminPasswordHash)) {
    const n = (a?.n ?? 0) + 1;
    attempts.set(ip, { n, until: n >= 5 ? Date.now() + 60000 : 0 });
    throw Object.assign(new Error("Wrong passphrase."), { status: 401 });
  }
  attempts.delete(ip);
  const token = randomToken();
  run("INSERT INTO admin_sessions (token_hash, created_at, expires_at) VALUES (?, ?, ?)", sha256(token), nowIso(), new Date(Date.now() + TTL_MS).toISOString());
  run("DELETE FROM admin_sessions WHERE expires_at < ?", nowIso());
  return token;
}
export function logout(token: string) { run("DELETE FROM admin_sessions WHERE token_hash = ?", sha256(token)); }

export const requireAdmin: MiddlewareHandler = async (c, next) => {
  const h = c.req.header("authorization") || "";
  const token = h.startsWith("Bearer ") ? h.slice(7) : "";
  const s = token && get<{ expires_at: string }>("SELECT expires_at FROM admin_sessions WHERE token_hash = ?", sha256(token));
  if (!s || s.expires_at < nowIso()) return c.json({ error: "Not signed in." }, 401);
  c.set("token" as never, token as never);
  await next();
};
