"use client";
// LIVE MODE client for the NameRadar backend (./server). The session token is
// kept in sessionStorage and sent as a Bearer header; secrets (Microsoft
// tokens, the Discord webhook) never leave the server.
import type { Api } from "./types";
import type { ServerEvent } from "../shared/types";

const TOKEN_KEY = "nameradar.session";
export const getToken = () => { try { return sessionStorage.getItem(TOKEN_KEY); } catch { return null; } };
export const setToken = (t: string | null) => { try { t ? sessionStorage.setItem(TOKEN_KEY, t) : sessionStorage.removeItem(TOKEN_KEY); } catch {} };

export class ApiError extends Error { constructor(msg: string, public status: number) { super(msg); } }

export async function login(base: string, password: string) {
  const r = await fetch(`${base.replace(/\/$/, "")}/api/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(j.error || `Login failed (${r.status})`, r.status);
  setToken(j.token);
}
export async function ping(base: string) {
  const r = await fetch(`${base.replace(/\/$/, "")}/api/health`);
  if (!r.ok) throw new Error(`Backend answered ${r.status}`);
  return r.json() as Promise<{ ok: boolean; version: string }>;
}

export function createHttpApi(baseUrl: string, onUnauthorized: () => void): Api {
  const base = baseUrl.replace(/\/$/, "");
  async function req<T>(method: string, path: string, body?: unknown): Promise<T> {
    const r = await fetch(base + path, {
      method,
      headers: { authorization: `Bearer ${getToken() ?? ""}`, ...(body !== undefined ? { "content-type": "application/json" } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    if (r.status === 401) { setToken(null); onUnauthorized(); throw new ApiError("Session expired. Sign in again.", 401); }
    if (r.status === 204) return undefined as T;
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new ApiError(j.error || `Request failed (${r.status})`, r.status);
    return j as T;
  }
  const qs = (o: object) => new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== "").map(([k, v]) => [k, String(v)])).toString();

  return {
    mode: "live",
    overview: () => req("GET", "/api/overview"),
    accounts: {
      list: () => req("GET", "/api/accounts"),
      add: (label) => req("POST", "/api/accounts", { label }),
      remove: (id) => req("DELETE", `/api/accounts/${id}`),
      rename: (id, label) => req("PATCH", `/api/accounts/${id}`, { label }),
      connect: async (id) => (await req<{ url: string }>("POST", `/api/accounts/${id}/connect`)).url,
      refresh: (id) => req("POST", `/api/accounts/${id}/refresh`),
    },
    targets: {
      list: () => req("GET", "/api/targets"),
      add: (input) => req("POST", "/api/targets", input),
      update: (id, patch) => req("PATCH", `/api/targets/${id}`, patch),
      action: (id, action) => req("POST", `/api/targets/${id}/${action}`),
      remove: (id) => req("DELETE", `/api/targets/${id}`),
    },
    discovery: {
      search: (q) => req("GET", `/api/discovery?${qs(q)}`),
      scan: () => req("POST", "/api/discovery/scan"),
      importList: (text) => req("POST", "/api/discovery/import", { text }),
    },
    history: (q) => req("GET", `/api/history?${qs({ q })}`),
    activity: () => req("GET", "/api/activity"),
    settings: {
      get: () => req("GET", "/api/settings"),
      update: (p) => req("PATCH", "/api/settings", p),
      testWebhook: () => req("POST", "/api/settings/test-webhook"),
    },
    // Server-sent events read through fetch so the Bearer header can be sent.
    subscribe(cb) {
      const ctrl = new AbortController();
      let stopped = false;
      const run = async () => {
        while (!stopped) {
          try {
            const r = await fetch(`${base}/api/events`, { headers: { authorization: `Bearer ${getToken() ?? ""}`, accept: "text/event-stream" }, signal: ctrl.signal });
            if (r.status === 401) { onUnauthorized(); return; }
            const reader = r.body!.getReader();
            const dec = new TextDecoder();
            let buf = "";
            for (;;) {
              const { value, done } = await reader.read();
              if (done) break;
              buf += dec.decode(value, { stream: true });
              let i;
              while ((i = buf.indexOf("\n\n")) >= 0) {
                const chunk = buf.slice(0, i); buf = buf.slice(i + 2);
                const ev = /^event: (.*)$/m.exec(chunk)?.[1];
                const data = /^data: (.*)$/m.exec(chunk)?.[1];
                if (ev && data && ev !== "ping") { try { cb({ type: ev, data: JSON.parse(data) } as ServerEvent); } catch {} }
              }
            }
          } catch { if (stopped) return; }
          await new Promise((r) => setTimeout(r, 3000)); // reconnect
        }
      };
      run();
      return () => { stopped = true; ctrl.abort(); };
    },
  };
}
