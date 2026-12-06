// Settings service. The Discord webhook is stored encrypted and only a short
// suffix is ever returned to the browser.
import { get, run } from "../db";
import { decrypt, encrypt } from "../crypto";
import { config } from "../config";
import { setRate } from "../ratelimit";
import { RATE_CEILING, type Settings } from "../../../src/lib/shared/types";
import type { Category } from "../../../src/lib/shared/score";

interface Stored {
  msClientId: string;
  monitorIntervalSec: number;
  discovery: Settings["discovery"];
  rate: Settings["rate"];
}
const DEFAULTS: Stored = {
  msClientId: "",
  monitorIntervalSec: 60,
  discovery: { minScore: 30, maxLength: 6, categories: [], scanBatch: 40 },
  rate: { requestsPerMinute: 20, maxClaimAttempts: 3, claimSpacingMs: 1000 },
};

function read(): Stored {
  const r = get<{ value: string }>("SELECT value FROM settings WHERE key = 'main'");
  const s = r ? { ...DEFAULTS, ...JSON.parse(r.value) } : DEFAULTS;
  return { ...s, discovery: { ...DEFAULTS.discovery, ...s.discovery }, rate: { ...DEFAULTS.rate, ...s.rate } };
}
function write(s: Stored) { run("INSERT INTO settings (key, value) VALUES ('main', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", JSON.stringify(s)); }

export const internal = read;
export const msClientId = () => config.msClientId || read().msClientId;

export function webhookUrl(): string | null {
  const r = get<{ value: string }>("SELECT value FROM settings WHERE key = 'webhook'");
  return (r && decrypt(r.value)) || config.discordWebhookEnv || null;
}

export function publicSettings(): Settings {
  const s = read();
  const hook = webhookUrl();
  return {
    msClientId: msClientId(),
    msClientIdFromEnv: !!config.msClientId,
    msApproved: config.msApproved,
    webhookConfigured: !!hook,
    webhookPreview: hook ? hook.slice(-4) : null,
    monitorIntervalSec: s.monitorIntervalSec,
    discovery: s.discovery,
    rate: s.rate,
  };
}

const WEBHOOK_RE = /^https:\/\/(?:(?:ptb|canary)\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]+$/;
const CATS: Category[] = ["dictionary", "short", "three-char", "semi-og", "minecraft", "recognizable", "popular"];
const clamp = (v: unknown, lo: number, hi: number, d: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : d; };

export function updateSettings(p: {
  msClientId?: string; webhookUrl?: string | null; monitorIntervalSec?: number;
  discovery?: Partial<Settings["discovery"]>; rate?: Partial<Settings["rate"]>;
}): Settings {
  const s = read();
  if (typeof p.msClientId === "string") {
    const id = p.msClientId.trim();
    if (id && !/^[0-9a-f-]{36}$/i.test(id)) throw new Error("The client ID should be a GUID like 00000000-0000-0000-0000-000000000000.");
    s.msClientId = id;
  }
  if (p.webhookUrl !== undefined) {
    if (p.webhookUrl === null || p.webhookUrl === "") run("DELETE FROM settings WHERE key = 'webhook'");
    else {
      const u = p.webhookUrl.trim();
      if (!WEBHOOK_RE.test(u)) throw new Error("That does not look like a Discord webhook URL.");
      run("INSERT INTO settings (key, value) VALUES ('webhook', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", encrypt(u));
    }
  }
  if (p.monitorIntervalSec !== undefined) s.monitorIntervalSec = clamp(p.monitorIntervalSec, RATE_CEILING.minMonitorIntervalSec, 3600, s.monitorIntervalSec);
  if (p.discovery) {
    const d = p.discovery;
    s.discovery = {
      minScore: clamp(d.minScore ?? s.discovery.minScore, 0, 100, s.discovery.minScore),
      maxLength: clamp(d.maxLength ?? s.discovery.maxLength, 3, 16, s.discovery.maxLength),
      scanBatch: clamp(d.scanBatch ?? s.discovery.scanBatch, 10, 500, s.discovery.scanBatch),
      categories: Array.isArray(d.categories) ? d.categories.filter((c): c is Category => CATS.includes(c)) : s.discovery.categories,
    };
  }
  if (p.rate) {
    const r = p.rate;
    s.rate = {
      requestsPerMinute: clamp(r.requestsPerMinute ?? s.rate.requestsPerMinute, 1, RATE_CEILING.requestsPerMinute, s.rate.requestsPerMinute),
      maxClaimAttempts: clamp(r.maxClaimAttempts ?? s.rate.maxClaimAttempts, 1, RATE_CEILING.maxClaimAttempts, s.rate.maxClaimAttempts),
      claimSpacingMs: clamp(r.claimSpacingMs ?? s.rate.claimSpacingMs, RATE_CEILING.minClaimSpacingMs, 60000, s.rate.claimSpacingMs),
    };
  }
  write(s);
  setRate(s.rate.requestsPerMinute);
  return publicSettings();
}
export function applyStoredRate() { setRate(read().rate.requestsPerMinute); }
