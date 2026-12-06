"use client";
// DEMO MODE. Runs entirely in this browser (localStorage). Nothing here talks to
// Microsoft, Mojang or Discord. Availability is shown as "unknown" because it
// is not checked, and claims are recorded as DRY RUNs: demo mode never
// produces a successful claim.
import type { Api, SettingsPatch } from "./types";
import type { Account, Activity, ClaimRecord, DiscoveryItem, ServerEvent, Settings, Target } from "../shared/types";
import { RATE_CEILING } from "../shared/types";
import { scoreName, isValidName } from "../shared/score";
import { COMMON_WORDS, MINECRAFT_TERMS, RECOGNIZABLE } from "../shared/words";

interface DemoState {
  accounts: Account[];
  targets: Target[];
  claims: ClaimRecord[];
  activity: Activity[];
  imported: string[];
  settings: Settings;
}

const KEY = "nameradar.demo.v1";
const uid = () => Math.random().toString(36).slice(2, 10);
const iso = (d = Date.now()) => new Date(d).toISOString();

function fresh(): DemoState {
  const now = Date.now();
  const a1: Account = { id: uid(), label: "Main (demo)", username: "demo_main", uuid: null, status: "connected", eligible: true, cooldownEndsAt: null, lastError: null, createdAt: iso(now - 864e5 * 9), demo: true };
  const a2: Account = { id: uid(), label: "Alt (demo)", username: "demo_alt", uuid: null, status: "connected", eligible: false, cooldownEndsAt: iso(now + 864e5 * 11), lastError: null, createdAt: iso(now - 864e5 * 4), demo: true };
  const t = (name: string, h: number | null, acc: Account | null, status: Target["status"]): Target => ({
    id: uid(), name, accountId: acc?.id ?? null, releaseAt: h == null ? null : iso(now + h * 36e5), status,
    availability: "unknown", monitoring: status === "approved" ? "active" : status === "paused" ? "paused" : "idle",
    lastCheckedAt: null, latencyMs: null, claimStatus: status === "approved" && h != null ? "scheduled" : "none", note: "demo target", createdAt: iso(now - 36e5), demo: true,
  });
  return {
    accounts: [a1, a2],
    targets: [t("Ember", 5.2, a1, "approved"), t("Quill", 31, a1, "pending_approval"), t("Vex", 76, null, "paused")],
    claims: [],
    activity: [{ id: uid(), at: iso(), level: "info", kind: "demo", message: "Demo mode started. Data is sample data stored in this browser only." }],
    imported: [],
    settings: {
      msClientId: "", msClientIdFromEnv: false, msApproved: false, webhookConfigured: false, webhookPreview: null,
      monitorIntervalSec: 60,
      discovery: { minScore: 30, maxLength: 6, categories: [], scanBatch: 40 },
      rate: { requestsPerMinute: 20, maxClaimAttempts: 3, claimSpacingMs: 1000 },
    },
  };
}

export function createDemoApi(): Api {
  let st: DemoState;
  try { st = JSON.parse(localStorage.getItem(KEY) || "") as DemoState; if (!st.accounts) throw 0; } catch { st = fresh(); }
  const subs = new Set<(e: ServerEvent) => void>();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch {} };
  const emit = (e: ServerEvent) => subs.forEach((f) => f(e));
  const log = (level: Activity["level"], kind: string, message: string) => {
    const a: Activity = { id: uid(), at: iso(), level, kind, message };
    st.activity = [a, ...st.activity].slice(0, 200);
    save(); emit({ type: "activity", data: a });
  };
  const findT = (id: string) => { const t = st.targets.find((x) => x.id === id); if (!t) throw new Error("Target not found"); return t; };
  const findA = (id: string) => { const a = st.accounts.find((x) => x.id === id); if (!a) throw new Error("Account not found"); return a; };
  const ok = <T,>(v: T) => new Promise<T>((r) => setTimeout(() => r(structuredClone(v)), 60));

  // Demo scheduler: approved targets whose release time passes get a DRY RUN record.
  setInterval(() => {
    const now = Date.now();
    for (const t of st.targets) {
      if (t.status !== "approved" || !t.releaseAt || Date.parse(t.releaseAt) > now || t.claimStatus !== "scheduled") continue;
      const acc = st.accounts.find((a) => a.id === t.accountId);
      const rec: ClaimRecord = { id: uid(), at: iso(), accountId: acc?.id ?? null, accountLabel: acc?.label ?? "—", name: t.name, ok: false, latencyMs: null, httpStatus: null, message: "DRY RUN (demo): no request was sent", dryRun: true };
      st.claims = [rec, ...st.claims];
      t.claimStatus = "none"; t.monitoring = "idle";
      save(); emit({ type: "claim", data: rec }); emit({ type: "target", data: t });
      log("warn", "claim", `Demo dry run for "${t.name}". Connect a backend to claim for real.`);
    }
  }, 1000);

  const pool = () => {
    const names = [...new Set([...COMMON_WORDS.filter((w) => w.length <= 6), ...MINECRAFT_TERMS.filter((w) => w.length <= 7), ...RECOGNIZABLE, ...st.imported])];
    return names.filter(isValidName);
  };

  return {
    mode: "demo",
    async overview() {
      const eligible = st.accounts.filter((a) => a.eligible).length;
      const active = st.targets.filter((t) => t.status === "approved");
      return ok({
        accounts: st.accounts.length, eligible, activeTargets: active.length,
        upcoming: st.targets.filter((t) => t.releaseAt && Date.parse(t.releaseAt) > Date.now() && t.status !== "removed").length,
        claimed: 0, avgLatencyMs: null,
        monitor: { state: "demo" as const, lastTickAt: null, detail: "Demo mode: no monitoring requests are made." },
        activity: st.activity.slice(0, 30),
      });
    },
    accounts: {
      list: () => ok(st.accounts),
      async add(label) {
        const a: Account = { id: uid(), label: label || `Account ${st.accounts.length + 1}`, username: null, uuid: null, status: "pending", eligible: null, cooldownEndsAt: null, lastError: null, createdAt: iso(), demo: true };
        st.accounts.push(a); save(); log("info", "account", `Added demo account "${a.label}".`); return ok(a);
      },
      async remove(id) { st.accounts = st.accounts.filter((a) => a.id !== id); st.targets.forEach((t) => { if (t.accountId === id) t.accountId = null; }); save(); log("info", "account", "Removed demo account."); },
      async rename(id, label) { const a = findA(id); a.label = label; save(); return ok(a); },
      async connect(id) {
        const a = findA(id);
        a.status = "connected"; a.username = a.username ?? `demo_${a.label.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8) || "user"}`; a.eligible = true;
        save(); log("info", "account", `"${a.label}" marked connected (demo, no Microsoft sign-in happened).`); emit({ type: "account", data: a });
        return null;
      },
      async refresh(id) { return ok(findA(id)); },
    },
    targets: {
      list: () => ok(st.targets.filter((t) => t.status !== "removed")),
      async add({ name, releaseAt = null, accountId = null, note = null }) {
        if (!isValidName(name)) throw new Error("Usernames are 3–16 characters: letters, digits and _ only.");
        if (st.targets.some((t) => t.name.toLowerCase() === name.toLowerCase() && t.status !== "removed")) throw new Error(`"${name}" is already a target.`);
        const t: Target = { id: uid(), name, accountId, releaseAt, status: "pending_approval", availability: "unknown", monitoring: "idle", lastCheckedAt: null, latencyMs: null, claimStatus: "none", note, createdAt: iso(), demo: true };
        st.targets.unshift(t); save(); log("info", "target", `Added "${name}" (waiting for approval).`); return ok(t);
      },
      async update(id, patch) { const t = findT(id); if (patch.accountId !== undefined && patch.accountId !== t.accountId && t.status === "approved") { t.status = "pending_approval"; t.monitoring = "idle"; log("warn", "target", `"${t.name}" changed account, so it needs approval again.`); } Object.assign(t, patch); if (t.status === "approved") t.claimStatus = t.releaseAt ? "scheduled" : "none"; save(); emit({ type: "target", data: t }); return ok(t); },
      async action(id, action) {
        const t = findT(id);
        if (action === "approve") {
          if (!t.accountId) throw new Error("Assign an account before approving.");
          t.status = "approved"; t.monitoring = "active"; t.claimStatus = t.releaseAt ? "scheduled" : "none";
          log("info", "target", `Approved "${t.name}" (demo).`);
        } else if (action === "pause") { t.status = "paused"; t.monitoring = "paused"; t.claimStatus = "none"; log("info", "target", `Paused "${t.name}".`); }
        else if (action === "resume") { t.status = "pending_approval"; t.monitoring = "idle"; log("info", "target", `"${t.name}" needs approval again.`); }
        else if (action === "check") { log("warn", "monitor", `Demo mode cannot check "${t.name}". Availability stays unknown.`); }
        save(); emit({ type: "target", data: t }); return ok(t);
      },
      async remove(id) { const t = findT(id); t.status = "removed"; save(); log("info", "target", `Removed "${t.name}".`); },
    },
    discovery: {
      async search(q) {
        let items: DiscoveryItem[] = pool().map((n) => ({ ...scoreName(n), availability: "unknown", releaseAt: null, source: st.imported.includes(n) ? "imported list" : "built-in wordlist", searches: null, checkedAt: null, demo: true }));
        if (q.q) items = items.filter((i) => i.name.toLowerCase().includes(q.q!.toLowerCase()));
        if (q.category) items = items.filter((i) => i.categories.includes(q.category as never));
        if (q.minLen) items = items.filter((i) => i.name.length >= q.minLen!);
        if (q.maxLen) items = items.filter((i) => i.name.length <= q.maxLen!);
        if (q.minScore) items = items.filter((i) => i.score >= q.minScore!);
        if (q.availability) items = items.filter((i) => i.availability === q.availability);
        if (q.releaseWithinDays) items = items.filter((i) => i.releaseAt && Date.parse(i.releaseAt) - Date.now() < q.releaseWithinDays! * 864e5);
        return ok(items.sort((a, b) => b.score - a.score).slice(0, 300));
      },
      async scan() { log("warn", "discovery", "Demo mode: scoring ran locally; availability was not checked."); return { queued: 0 }; },
      async importList(text) {
        const names = text.split(/[\s,;]+/).map((s) => s.trim()).filter(isValidName);
        st.imported = [...new Set([...st.imported, ...names])]; save();
        log("info", "discovery", `Imported ${names.length} names into the demo list.`);
        return { added: names.length };
      },
    },
    history: async (q) => ok(st.claims.filter((c) => !q || `${c.name} ${c.accountLabel} ${c.message}`.toLowerCase().includes(q.toLowerCase()))),
    activity: async () => ok(st.activity),
    settings: {
      get: () => ok(st.settings),
      async update(p: SettingsPatch) {
        const s = st.settings;
        if (p.msClientId !== undefined) s.msClientId = p.msClientId.trim();
        if (p.webhookUrl !== undefined) { s.webhookConfigured = false; s.webhookPreview = null; if (p.webhookUrl) log("warn", "settings", "Demo mode does not store webhooks. Connect a backend; the URL is kept server-side there."); }
        if (p.monitorIntervalSec !== undefined) s.monitorIntervalSec = Math.max(RATE_CEILING.minMonitorIntervalSec, p.monitorIntervalSec);
        if (p.discovery) s.discovery = { ...s.discovery, ...p.discovery };
        if (p.rate) {
          const r = { ...s.rate, ...p.rate };
          r.requestsPerMinute = Math.min(RATE_CEILING.requestsPerMinute, Math.max(1, r.requestsPerMinute));
          r.maxClaimAttempts = Math.min(RATE_CEILING.maxClaimAttempts, Math.max(1, r.maxClaimAttempts));
          r.claimSpacingMs = Math.max(RATE_CEILING.minClaimSpacingMs, r.claimSpacingMs);
          s.rate = r;
        }
        save(); return ok(s);
      },
      testWebhook: async () => ({ ok: false, status: null, message: "Demo mode cannot send Discord messages. Connect a backend first." }),
    },
    subscribe(cb) { subs.add(cb); return () => subs.delete(cb); },
  };
}

export function resetDemo() { try { localStorage.removeItem(KEY); } catch {} }
