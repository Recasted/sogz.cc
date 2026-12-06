// Username discovery service (separate from Minecraft authentication).
// Candidates: built-in word lists, clean 3-character combinations and names the
// user imports. Availability comes from Mojang's public bulk profile lookup.
import { all, get, nowIso, run } from "../db";
import { publish } from "../bus";
import { log } from "./activity";
import { bulkLookup } from "./mojang";
import { internal as settings } from "./settings";
import * as namemc from "./sources/namemc";
import { isValidName, scoreName } from "../../../src/lib/shared/score";
import { COMMON_WORDS, MINECRAFT_TERMS, RECOGNIZABLE } from "../../../src/lib/shared/words";
import type { DiscoveryItem, DiscoveryQuery } from "../../../src/lib/shared/types";

interface Row { name: string; score: number; breakdown: string; categories: string; availability: DiscoveryItem["availability"]; release_at: string | null; source: string; searches: number | null; checked_at: string | null }
const toItem = (r: Row): DiscoveryItem => ({
  name: r.name, score: r.score, breakdown: JSON.parse(r.breakdown), categories: JSON.parse(r.categories), availability: r.availability,
  releaseAt: r.release_at, source: r.source, searches: r.searches, checkedAt: r.checked_at,
});

function upsert(name: string, source: string, releaseAt: string | null = null, searches: number | null = null, queue = true) {
  const s = scoreName(name, searches);
  run(`INSERT INTO discovery (name, score, breakdown, categories, source, release_at, searches, queued) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(name) DO UPDATE SET score = excluded.score, breakdown = excluded.breakdown, categories = excluded.categories,
         release_at = COALESCE(excluded.release_at, discovery.release_at), searches = COALESCE(excluded.searches, discovery.searches),
         queued = MAX(discovery.queued, excluded.queued)`,
    s.name, s.score, JSON.stringify(s.breakdown), JSON.stringify(s.categories), source, releaseAt, searches, queue ? 1 : 0);
  return s;
}

const ALNUM = "abcdefghijklmnopqrstuvwxyz0123456789";
function threeChars(n: number) {
  const out = new Set<string>();
  while (out.size < n) out.add(Array.from({ length: 3 }, () => ALNUM[Math.floor(Math.random() * 36)]).join(""));
  return [...out];
}

/** Picks the next batch of candidates (unseen first, then the stalest) and queues them. */
export function scan(): number {
  const s = settings().discovery;
  const seen = new Set(all<{ name: string }>("SELECT lower(name) AS name FROM discovery").map((r) => r.name));
  const pool = [...COMMON_WORDS, ...MINECRAFT_TERMS, ...RECOGNIZABLE, ...threeChars(200)]
    .filter((n) => isValidName(n) && n.length <= s.maxLength)
    .filter((n, i, a) => a.findIndex((m) => m.toLowerCase() === n.toLowerCase()) === i)
    .map((n) => scoreName(n))
    .filter((x) => x.score >= s.minScore && (!s.categories.length || x.categories.some((c) => s.categories.includes(c))));
  const fresh = pool.filter((x) => !seen.has(x.name.toLowerCase())).sort((a, b) => b.score - a.score).slice(0, s.scanBatch);
  fresh.forEach((x) => upsert(x.name, "wordlist"));
  const room = s.scanBatch - fresh.length;
  if (room > 0) run("UPDATE discovery SET queued = 1 WHERE name IN (SELECT name FROM discovery WHERE queued = 0 ORDER BY COALESCE(checked_at, '') LIMIT ?)", room);
  const queued = get<{ n: number }>("SELECT COUNT(*) AS n FROM discovery WHERE queued = 1")!.n;
  log("info", "discovery", `Scan queued ${queued} names (${fresh.length} new). They are checked within your request budget.`);
  if (!namemc.ENABLED) log("info", "discovery", `NameMC source skipped: ${namemc.REASON}`);
  kick();
  return queued;
}

export function importList(text: string): number {
  let n = 0;
  for (const line of String(text).split(/\r?\n|;/)) {
    for (const part of line.includes(",") && /\d{4}-\d{2}-\d{2}/.test(line) ? [line] : line.split(/[\s,]+/)) {
      const [raw, when] = part.split(",").map((x) => x?.trim());
      if (!raw || !isValidName(raw)) continue;
      const d = when ? Date.parse(when) : NaN;
      upsert(raw, "imported", Number.isNaN(d) ? null : new Date(d).toISOString());
      n++;
    }
  }
  log("info", "discovery", `Imported ${n} names.`);
  kick();
  return n;
}

let working = false;
/** Background worker: checks queued names 10 at a time through the rate limiter. */
async function kick() {
  if (working) return;
  working = true;
  try {
    for (;;) {
      const batch = all<{ name: string }>("SELECT name FROM discovery WHERE queued = 1 ORDER BY score DESC LIMIT 10").map((r) => r.name);
      if (!batch.length) break;
      const r = await bulkLookup(batch);
      if (r.status !== 200 || !Array.isArray(r.body)) {
        log("warn", "discovery", `Public lookup answered HTTP ${r.status}. Pausing the scan; it resumes on the next scan.`);
        break;
      }
      const taken = new Set(r.body.map((p) => p.name.toLowerCase()));
      for (const name of batch) {
        run("UPDATE discovery SET availability = ?, checked_at = ?, queued = 0 WHERE name = ?", taken.has(name.toLowerCase()) ? "taken" : "unclaimed_public", r.at, name);
        const row = get<Row>("SELECT * FROM discovery WHERE name = ?", name);
        if (row) publish({ type: "discovery", data: toItem(row) });
      }
    }
  } catch (e) {
    log("error", "discovery", `Scan worker stopped: ${(e as Error).message}`);
  } finally { working = false; }
}

export function search(q: DiscoveryQuery & Record<string, unknown>): DiscoveryItem[] {
  const where: string[] = [], p: (string | number)[] = [];
  if (q.q) { where.push("name LIKE ?"); p.push(`%${String(q.q)}%`); }
  if (q.category) { where.push("categories LIKE ?"); p.push(`%"${String(q.category)}"%`); }
  if (q.minLen) { where.push("length(name) >= ?"); p.push(Number(q.minLen)); }
  if (q.maxLen) { where.push("length(name) <= ?"); p.push(Number(q.maxLen)); }
  if (q.minScore) { where.push("score >= ?"); p.push(Number(q.minScore)); }
  if (q.availability) { where.push("availability = ?"); p.push(String(q.availability)); }
  if (q.releaseWithinDays) { where.push("release_at IS NOT NULL AND release_at <= ? AND release_at >= ?"); p.push(new Date(Date.now() + Number(q.releaseWithinDays) * 864e5).toISOString(), nowIso()); }
  return all<Row>(`SELECT * FROM discovery ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY score DESC, name LIMIT 300`, ...p).map(toItem);
}

export function resumeQueue() { if (get("SELECT 1 FROM discovery WHERE queued = 1")) kick(); }
