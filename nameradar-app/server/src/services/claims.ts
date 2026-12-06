// Authorized username-change service + claim scheduler.
// Runs ONLY for targets with status 'approved', on the account the user
// assigned, using that account's own Microsoft-authorized session.
import { all, get, nowIso, run } from "../db";
import { uid } from "../crypto";
import { publish } from "../bus";
import { log } from "./activity";
import { getAccount, minecraftToken, syncProfile } from "./accounts";
import { changeName } from "./mojang";
import { sendSniped } from "./discord";
import { internal as settings } from "./settings";
import { approvedTargets, getTarget, onTargetsChanged, setTargetFields } from "./targets";
import type { ClaimRecord, Target } from "../../../src/lib/shared/types";

const inProgress = new Set<string>();
const timers = new Map<string, NodeJS.Timeout[]>();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function record(t: Target, label: string, ok: boolean, latencyMs: number | null, httpStatus: number | null, message: string, at = nowIso()): ClaimRecord {
  const c: ClaimRecord = { id: uid(), at, accountId: t.accountId, accountLabel: label, name: t.name, ok, latencyMs, httpStatus, message };
  run("INSERT INTO claims (id, at, account_id, account_label, name, ok, latency_ms, http_status, message) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    c.id, c.at, c.accountId, c.accountLabel, c.name, ok ? 1 : 0, latencyMs, httpStatus, message);
  publish({ type: "claim", data: c });
  return c;
}

export async function attemptClaim(targetId: string, reason: string): Promise<boolean> {
  if (inProgress.has(targetId)) return false;
  const t = getTarget(targetId);
  // Hard guards: approval, assigned + connected + eligible account.
  if (!t || t.status !== "approved") return false;
  const acc = t.accountId ? getAccount(t.accountId) : null;
  if (!acc) { log("warn", "claim", `Skipped "${t.name}": no account assigned.`); return false; }
  if (acc.status !== "connected") { log("warn", "claim", `Skipped "${t.name}": account "${acc.label}" is ${acc.status}. Reconnect it.`); return false; }
  if (acc.eligible === false) { log("warn", "claim", `Skipped "${t.name}": "${acc.label}" cannot change name yet (cooldown).`); record(t, acc.label, false, null, null, "Skipped: account not eligible (name-change cooldown)."); return false; }

  inProgress.add(targetId);
  const { maxClaimAttempts, claimSpacingMs } = settings().rate;
  setTargetFields(targetId, { claim_status: "attempting" });
  log("info", "claim", `Claiming "${t.name}" on "${acc.label}" (${reason}). Up to ${maxClaimAttempts} attempts.`);
  let ok = false, stop = false;
  try {
    let token = await minecraftToken(acc.id, 60000);
    for (let i = 0; i < maxClaimAttempts && !stop; i++) {
      if (getTarget(targetId)?.status !== "approved") { log("info", "claim", `Stopped "${t.name}": no longer approved.`); break; }
      const r = await changeName(token, t.name);
      const label = getAccount(acc.id)?.label ?? acc.label;
      if (r.status === 200) {
        ok = true;
        record(t, label, true, r.latencyMs, 200, `Name changed to ${r.body?.name ?? t.name}.`, r.at);
        setTargetFields(targetId, { status: "claimed", claim_status: "claimed", monitoring: "idle", availability: "taken", latency_ms: r.latencyMs });
        log("success", "claim", `SNIPED "${t.name}" on "${label}" in ${r.latencyMs} ms.`);
        const d = await sendSniped({ name: r.body?.name ?? t.name, accountLabel: label, latencyMs: r.latencyMs, at: r.at });
        if (!d.ok && d.status !== null) log("warn", "discord", d.message);
        syncProfile(acc.id).catch(() => {});
        break;
      }
      const detail = r.body?.details?.status || r.body?.errorMessage || "";
      let msg = `HTTP ${r.status}${detail ? ` · ${detail}` : ""}`;
      if (r.status === 401 && i === 0) { token = await minecraftToken(acc.id, Number.MAX_SAFE_INTEGER); msg += " · refreshed session"; }
      else if (r.status === 400 || detail === "NOT_ALLOWED") { stop = true; msg += " · name not allowed, stopping"; }
      else if (r.status === 403 && detail !== "DUPLICATE") { stop = true; msg += " · forbidden (cooldown or ownership), stopping"; }
      else if (r.status === 429) msg += " · rate limited, backing off";
      record(t, label, false, r.latencyMs, r.status || null, msg, r.at);
      if (!stop && i < maxClaimAttempts - 1) await sleep(r.status === 429 ? Math.max(claimSpacingMs * 3, 5000) : claimSpacingMs);
    }
  } catch (e) {
    record(t, acc.label, false, null, null, `Error: ${(e as Error).message}`);
    log("error", "claim", `"${t.name}": ${(e as Error).message}`);
  } finally {
    inProgress.delete(targetId);
  }
  if (!ok) {
    setTargetFields(targetId, { status: "failed", claim_status: "failed", monitoring: "idle" });
    log("warn", "claim", `"${t.name}" was not claimed. Re-approve it (Resume → Approve) to try again.`);
  }
  return ok;
}

/** (Re)builds timers for approved targets with a future release time. */
export function reschedule() {
  for (const ts of timers.values()) ts.forEach(clearTimeout);
  timers.clear();
  const now = Date.now();
  for (const t of approvedTargets()) {
    if (!t.releaseAt || !t.accountId) continue;
    const at = Date.parse(t.releaseAt);
    if (at <= now) {
      if (t.claimStatus === "scheduled") setTargetFields(t.id, { claim_status: "none" }); // missed: monitor takes over
      continue;
    }
    if (at - now > 20 * 864e5) continue; // re-evaluated by the hourly sweep
    const list: NodeJS.Timeout[] = [];
    // Refresh the session a few minutes early so the claim uses a fresh token.
    if (at - now > 5 * 6e4) list.push(setTimeout(() => minecraftToken(t.accountId!, 30 * 6e4).catch((e) => log("warn", "claim", `Pre-release session refresh for "${t.name}" failed: ${e.message}`)), at - now - 4 * 6e4));
    list.push(setTimeout(() => attemptClaim(t.id, "scheduled release"), at - now));
    timers.set(t.id, list);
    if (t.claimStatus !== "scheduled") setTargetFields(t.id, { claim_status: "scheduled" });
  }
}

export function startScheduler() {
  let pending: NodeJS.Timeout | null = null;
  onTargetsChanged(() => { if (!pending) pending = setTimeout(() => { pending = null; reschedule(); }, 100); });
  reschedule();
  setInterval(reschedule, 60 * 6e4);
}

export const claimHistory = (q: string) => {
  const like = `%${q}%`;
  return all<{ id: string; at: string; account_id: string | null; account_label: string; name: string; ok: number; latency_ms: number | null; http_status: number | null; message: string }>(
    `SELECT * FROM claims ${q ? "WHERE name LIKE ? OR account_label LIKE ? OR message LIKE ? OR CAST(http_status AS TEXT) LIKE ?" : ""} ORDER BY at DESC LIMIT 500`,
    ...(q ? [like, like, like, like] : []),
  ).map((r): ClaimRecord => ({ id: r.id, at: r.at, accountId: r.account_id, accountLabel: r.account_label, name: r.name, ok: r.ok === 1, latencyMs: r.latency_ms, httpStatus: r.http_status, message: r.message }));
};
export const claimedCount = () => get<{ n: number }>("SELECT COUNT(*) AS n FROM claims WHERE ok = 1")!.n;
