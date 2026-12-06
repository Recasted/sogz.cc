// Account management service: CRUD, Microsoft connect flow, token refresh,
// profile + eligibility (name-change cooldown) sync.
import { all, get, nowIso, run } from "../db";
import { decrypt, encrypt, randomToken, uid } from "../crypto";
import { publish } from "../bus";
import { log } from "./activity";
import { AuthError, buildAuthorizeUrl, exchangeCode, minecraftLogin, refreshMs } from "./minecraftAuth";
import { nameChangeInfo, profile } from "./mojang";
import type { Account } from "../../../src/lib/shared/types";

interface Row {
  id: string; label: string; username: string | null; uuid: string | null; status: Account["status"];
  ms_refresh_enc: string | null; mc_token_enc: string | null; mc_token_expires_at: string | null;
  name_change_allowed: number | null; name_changed_at: string | null; last_error: string | null; created_at: string;
}
const COOLDOWN_DAYS = 30;

export function toAccount(r: Row): Account {
  const cooldownEndsAt = r.name_changed_at ? new Date(Date.parse(r.name_changed_at) + COOLDOWN_DAYS * 864e5).toISOString() : null;
  return {
    id: r.id, label: r.label, username: r.username, uuid: r.uuid, status: r.status,
    eligible: r.status !== "connected" ? null : r.name_change_allowed == null ? null : r.name_change_allowed === 1,
    cooldownEndsAt: r.name_change_allowed === 0 && cooldownEndsAt && Date.parse(cooldownEndsAt) > Date.now() ? cooldownEndsAt : null,
    lastError: r.last_error, createdAt: r.created_at,
  };
}
const row = (id: string) => get<Row>("SELECT * FROM accounts WHERE id = ?", id);
export const getAccount = (id: string) => { const r = row(id); return r ? toAccount(r) : null; };
export const listAccounts = () => all<Row>("SELECT * FROM accounts ORDER BY created_at").map(toAccount);
const emit = (id: string) => { const a = getAccount(id); if (a) publish({ type: "account", data: a }); return a!; };

export function addAccount(label: string): Account {
  const id = uid(), now = nowIso();
  const clean = (label || "").trim().slice(0, 40) || `Account ${listAccounts().length + 1}`;
  run("INSERT INTO accounts (id, label, status, created_at, updated_at) VALUES (?, ?, 'pending', ?, ?)", id, clean, now, now);
  log("info", "account", `Added account "${clean}".`);
  return emit(id);
}
export function renameAccount(id: string, label: string) {
  if (!row(id)) throw new Error("Account not found.");
  run("UPDATE accounts SET label = ?, updated_at = ? WHERE id = ?", label.trim().slice(0, 40) || "Account", nowIso(), id);
  return emit(id);
}
export function removeAccount(id: string) {
  const r = row(id);
  if (!r) throw new Error("Account not found.");
  run("UPDATE targets SET status = CASE WHEN status = 'approved' THEN 'pending_approval' ELSE status END, account_id = NULL, claim_status = CASE WHEN claim_status = 'scheduled' THEN 'none' ELSE claim_status END WHERE account_id = ?", id);
  run("DELETE FROM accounts WHERE id = ?", id);
  log("info", "account", `Removed account "${r.label}" and deleted its stored tokens.`);
}

export function startConnect(id: string): string {
  if (!row(id)) throw new Error("Account not found.");
  const state = randomToken(24);
  const { url, verifier } = buildAuthorizeUrl(state);
  run("DELETE FROM oauth_states WHERE created_at < ?", new Date(Date.now() - 15 * 6e4).toISOString());
  run("INSERT INTO oauth_states (state, account_id, verifier, created_at) VALUES (?, ?, ?, ?)", state, id, verifier, nowIso());
  return url;
}

/** OAuth callback: code → tokens → Minecraft profile. Returns the account id. */
export async function finishConnect(state: string, code: string): Promise<string> {
  const s = get<{ account_id: string; verifier: string; created_at: string }>("SELECT * FROM oauth_states WHERE state = ?", state);
  run("DELETE FROM oauth_states WHERE state = ?", state);
  if (!s || Date.parse(s.created_at) < Date.now() - 15 * 6e4) throw new AuthError("Sign-in link expired. Try again.", "state");
  const id = s.account_id;
  try {
    const ms = await exchangeCode(code, s.verifier);
    const mc = await minecraftLogin(ms.access);
    run("UPDATE accounts SET ms_refresh_enc = ?, mc_token_enc = ?, mc_token_expires_at = ?, status = 'connected', last_error = NULL, updated_at = ? WHERE id = ?",
      ms.refresh ? encrypt(ms.refresh) : null, encrypt(mc.token), mc.expiresAt, nowIso(), id);
    await syncProfile(id);
    log("success", "account", `Connected "${row(id)?.label}" as ${row(id)?.username ?? "(no Minecraft profile)"}.`);
  } catch (e) {
    run("UPDATE accounts SET status = 'error', last_error = ?, updated_at = ? WHERE id = ?", (e as Error).message, nowIso(), id);
    log("error", "account", `Sign-in failed for "${row(id)?.label}": ${(e as Error).message}`);
    emit(id);
    throw e;
  }
  emit(id);
  return id;
}

/** Returns a valid Minecraft token, refreshing through Microsoft when needed. */
export async function minecraftToken(id: string, minValidMs = 10 * 6e4): Promise<string> {
  const r = row(id);
  if (!r) throw new Error("Account not found.");
  const cur = decrypt(r.mc_token_enc);
  if (cur && r.mc_token_expires_at && Date.parse(r.mc_token_expires_at) - Date.now() > minValidMs) return cur;
  const refresh = decrypt(r.ms_refresh_enc);
  if (!refresh) { markExpired(id, "No stored session. Reconnect the account."); throw new AuthError("Account needs to reconnect.", "expired"); }
  try {
    const ms = await refreshMs(refresh);
    const mc = await minecraftLogin(ms.access);
    run("UPDATE accounts SET ms_refresh_enc = ?, mc_token_enc = ?, mc_token_expires_at = ?, status = 'connected', last_error = NULL, updated_at = ? WHERE id = ?",
      encrypt(ms.refresh!), encrypt(mc.token), mc.expiresAt, nowIso(), id);
    emit(id);
    return mc.token;
  } catch (e) {
    if (e instanceof AuthError && e.step === "expired") markExpired(id, e.message);
    else { run("UPDATE accounts SET status = 'error', last_error = ? WHERE id = ?", (e as Error).message, id); emit(id); }
    throw e;
  }
}
function markExpired(id: string, msg: string) {
  run("UPDATE accounts SET status = 'expired', last_error = ?, mc_token_enc = NULL, updated_at = ? WHERE id = ?", msg, nowIso(), id);
  log("warn", "account", `"${row(id)?.label}" session expired. Reconnect it.`);
  emit(id);
}

export async function syncProfile(id: string): Promise<Account> {
  const token = await minecraftToken(id);
  const p = await profile(token);
  if (p.status === 404) {
    run("UPDATE accounts SET username = NULL, uuid = NULL, name_change_allowed = 0, last_error = ?, updated_at = ? WHERE id = ?", "This account does not own Minecraft Java Edition.", nowIso(), id);
    return emit(id);
  }
  if (p.status !== 200 || !p.body) throw new Error(`Profile request failed (HTTP ${p.status}).`);
  const nc = await nameChangeInfo(token);
  run("UPDATE accounts SET username = ?, uuid = ?, name_change_allowed = ?, name_changed_at = ?, last_error = NULL, updated_at = ? WHERE id = ?",
    p.body.name, p.body.id, nc.body ? (nc.body.nameChangeAllowed ? 1 : 0) : null, nc.body?.changedAt ?? null, nowIso(), id);
  return emit(id);
}
