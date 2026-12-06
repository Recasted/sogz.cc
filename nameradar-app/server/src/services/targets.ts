// Target scheduling data: CRUD and the approval state machine.
// Discovered names are never approved automatically: approval is only ever
// set by an explicit dashboard action, and changing the account revokes it.
import { all, get, nowIso, run } from "../db";
import { uid } from "../crypto";
import { publish } from "../bus";
import { log } from "./activity";
import { isValidName } from "../../../src/lib/shared/score";
import type { Target } from "../../../src/lib/shared/types";

interface Row {
  id: string; name: string; account_id: string | null; release_at: string | null; status: Target["status"];
  availability: Target["availability"]; monitoring: Target["monitoring"]; last_checked_at: string | null;
  latency_ms: number | null; claim_status: Target["claimStatus"]; note: string | null; created_at: string;
}
export const toTarget = (r: Row): Target => ({
  id: r.id, name: r.name, accountId: r.account_id, releaseAt: r.release_at, status: r.status, availability: r.availability,
  monitoring: r.monitoring, lastCheckedAt: r.last_checked_at, latencyMs: r.latency_ms, claimStatus: r.claim_status, note: r.note, createdAt: r.created_at,
});
export const getTarget = (id: string) => { const r = get<Row>("SELECT * FROM targets WHERE id = ?", id); return r ? toTarget(r) : null; };
export const listTargets = () => all<Row>("SELECT * FROM targets WHERE status <> 'removed' ORDER BY COALESCE(release_at, '9999'), created_at DESC").map(toTarget);
export const approvedTargets = () => all<Row>("SELECT * FROM targets WHERE status = 'approved'").map(toTarget);

const listeners = new Set<() => void>();
export const onTargetsChanged = (f: () => void) => listeners.add(f);
export function emitTarget(id: string) {
  const t = getTarget(id);
  if (t) publish({ type: "target", data: t });
  listeners.forEach((f) => f());
  return t!;
}
const parseDate = (v: unknown) => {
  if (v === null || v === undefined || v === "") return null;
  const d = Date.parse(String(v));
  if (Number.isNaN(d)) throw new Error("Invalid release date.");
  return new Date(d).toISOString();
};
const accountExists = (id: string | null) => !id || !!get("SELECT 1 FROM accounts WHERE id = ?", id);

export function addTarget(input: { name?: unknown; releaseAt?: unknown; accountId?: unknown; note?: unknown }): Target {
  const name = String(input.name ?? "").trim();
  if (!isValidName(name)) throw new Error("Usernames are 3–16 characters: letters, digits and _ only.");
  if (get("SELECT 1 FROM targets WHERE lower(name) = lower(?) AND status <> 'removed'", name)) throw new Error(`"${name}" is already a target.`);
  const accountId = input.accountId ? String(input.accountId) : null;
  if (!accountExists(accountId)) throw new Error("Account not found.");
  const id = uid(), now = nowIso();
  run("INSERT INTO targets (id, name, account_id, release_at, status, note, created_at, updated_at) VALUES (?, ?, ?, ?, 'pending_approval', ?, ?, ?)",
    id, name, accountId, parseDate(input.releaseAt), input.note ? String(input.note).slice(0, 140) : null, now, now);
  log("info", "target", `Added "${name}" (waiting for approval).`);
  return emitTarget(id);
}

export function updateTarget(id: string, p: { accountId?: unknown; releaseAt?: unknown; note?: unknown }): Target {
  const t = getTarget(id);
  if (!t || t.status === "removed") throw new Error("Target not found.");
  if (p.accountId !== undefined) {
    const acc = p.accountId ? String(p.accountId) : null;
    if (!accountExists(acc)) throw new Error("Account not found.");
    if (acc !== t.accountId) {
      run("UPDATE targets SET account_id = ? WHERE id = ?", acc, id);
      if (t.status === "approved") {
        run("UPDATE targets SET status = 'pending_approval', monitoring = 'idle', claim_status = 'none', approved_at = NULL WHERE id = ?", id);
        log("warn", "target", `"${t.name}" changed account, so it needs approval again.`);
      }
    }
  }
  if (p.releaseAt !== undefined) run("UPDATE targets SET release_at = ? WHERE id = ?", parseDate(p.releaseAt), id);
  if (p.note !== undefined) run("UPDATE targets SET note = ? WHERE id = ?", p.note ? String(p.note).slice(0, 140) : null, id);
  run("UPDATE targets SET updated_at = ? WHERE id = ?", nowIso(), id);
  const n = getTarget(id)!;
  if (n.status === "approved") run("UPDATE targets SET claim_status = ? WHERE id = ?", n.releaseAt && Date.parse(n.releaseAt) > Date.now() ? "scheduled" : "none", id);
  return emitTarget(id);
}

export function approveTarget(id: string): Target {
  const t = getTarget(id);
  if (!t) throw new Error("Target not found.");
  if (!t.accountId) throw new Error("Assign an account before approving.");
  if (t.status !== "pending_approval") throw new Error(`Only targets waiting for approval can be approved (this one is ${t.status}).`);
  const future = t.releaseAt && Date.parse(t.releaseAt) > Date.now();
  run("UPDATE targets SET status = 'approved', approved_at = ?, monitoring = 'active', claim_status = ?, updated_at = ? WHERE id = ?", nowIso(), future ? "scheduled" : "none", nowIso(), id);
  log("info", "target", `Approved "${t.name}" for claiming.`);
  return emitTarget(id);
}
export function pauseTarget(id: string): Target {
  const t = getTarget(id);
  if (!t) throw new Error("Target not found.");
  run("UPDATE targets SET status = 'paused', monitoring = 'paused', claim_status = CASE WHEN claim_status = 'scheduled' THEN 'none' ELSE claim_status END, updated_at = ? WHERE id = ?", nowIso(), id);
  log("info", "target", `Paused "${t.name}".`);
  return emitTarget(id);
}
/** Resuming always goes back through approval. */
export function resumeTarget(id: string): Target {
  const t = getTarget(id);
  if (!t) throw new Error("Target not found.");
  run("UPDATE targets SET status = 'pending_approval', monitoring = 'idle', claim_status = 'none', approved_at = NULL, updated_at = ? WHERE id = ?", nowIso(), id);
  log("info", "target", `"${t.name}" needs approval again.`);
  return emitTarget(id);
}
export function removeTarget(id: string) {
  const t = getTarget(id);
  if (!t) throw new Error("Target not found.");
  run("UPDATE targets SET status = 'removed', monitoring = 'idle', claim_status = CASE WHEN claim_status = 'scheduled' THEN 'none' ELSE claim_status END, updated_at = ? WHERE id = ?", nowIso(), id);
  log("info", "target", `Removed "${t.name}".`);
  emitTarget(id);
}
export function setTargetFields(id: string, f: Partial<Record<"availability" | "monitoring" | "last_checked_at" | "claim_status" | "status", string> & { latency_ms: number | null }>) {
  const keys = Object.keys(f);
  if (!keys.length) return;
  run(`UPDATE targets SET ${keys.map((k) => `${k} = ?`).join(", ")}, updated_at = ? WHERE id = ?`, ...keys.map((k) => (f as Record<string, string | number | null>)[k]), nowIso(), id);
  emitTarget(id);
}
