// Availability monitoring service. Every interval it checks approved targets:
// with a connected account through Mojang's authenticated availability check,
// otherwise through the public profile lookup. Untimed targets are claimed as
// soon as Mojang reports them AVAILABLE.
import { nowIso } from "../db";
import { publish } from "../bus";
import { log } from "./activity";
import { getAccount, minecraftToken } from "./accounts";
import { bulkLookup, nameAvailability } from "./mojang";
import { internal as settings } from "./settings";
import { approvedTargets, getTarget, setTargetFields } from "./targets";
import { attemptClaim } from "./claims";
import type { Overview, Target } from "../../../src/lib/shared/types";

export const state: Overview["monitor"] = { state: "stopped", lastTickAt: null, detail: "Starting…" };
let timer: NodeJS.Timeout | null = null;
let running = false;

export async function checkTarget(t: Target): Promise<Target> {
  const acc = t.accountId ? getAccount(t.accountId) : null;
  if (acc?.status === "connected") {
    const token = await minecraftToken(acc.id);
    const r = await nameAvailability(token, t.name);
    const s = r.body?.status;
    const availability = s === "AVAILABLE" ? "available" : s === "DUPLICATE" ? "taken" : s === "NOT_ALLOWED" ? "not_allowed" : t.availability;
    setTargetFields(t.id, { availability, last_checked_at: r.at, latency_ms: r.latencyMs });
    if (r.status !== 200) log("warn", "monitor", `Availability check for "${t.name}" answered HTTP ${r.status}.`);
  } else {
    const r = await bulkLookup([t.name]);
    if (r.status === 200 && Array.isArray(r.body)) setTargetFields(t.id, { availability: r.body.length ? "taken" : "unclaimed_public", last_checked_at: r.at, latency_ms: r.latencyMs });
    else log("warn", "monitor", `Public lookup for "${t.name}" answered HTTP ${r.status}.`);
  }
  return getTarget(t.id)!;
}

async function tick() {
  if (running) return;
  running = true;
  try {
    const list = approvedTargets();
    for (const t of list) {
      // Timed targets inside the last minute before release are left to the scheduler.
      if (t.releaseAt && Math.abs(Date.parse(t.releaseAt) - Date.now()) < 60000) continue;
      try {
        const n = await checkTarget(t);
        const untimed = !n.releaseAt || Date.parse(n.releaseAt) < Date.now();
        if (n.availability === "available" && untimed) await attemptClaim(n.id, "reported available");
      } catch (e) { log("warn", "monitor", `"${t.name}": ${(e as Error).message}`); }
    }
    state.state = "running";
    state.lastTickAt = nowIso();
    state.detail = `${list.length} approved target${list.length === 1 ? "" : "s"} · every ${settings().monitorIntervalSec}s`;
    publish({ type: "monitor", data: state });
  } finally { running = false; }
}

export function startMonitor() {
  const loop = () => {
    timer = setTimeout(async () => { await tick(); loop(); }, settings().monitorIntervalSec * 1000);
  };
  state.state = "running";
  state.detail = "Waiting for the first check";
  tick().finally(loop);
}
export function stopMonitor() { if (timer) clearTimeout(timer); state.state = "stopped"; state.detail = "Stopped"; }
