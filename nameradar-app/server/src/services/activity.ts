// Activity logging service: persists events and streams them to the dashboard.
import { all, nowIso, run } from "../db";
import { publish } from "../bus";
import { uid } from "../crypto";
import type { Activity, ActivityLevel } from "../../../src/lib/shared/types";

export function log(level: ActivityLevel, kind: string, message: string): Activity {
  const a: Activity = { id: uid(), at: nowIso(), level, kind, message };
  run("INSERT INTO activity (id, at, level, kind, message) VALUES (?, ?, ?, ?, ?)", a.id, a.at, a.level, a.kind, a.message);
  publish({ type: "activity", data: a });
  console.log(`[${a.level}] ${a.kind}: ${a.message}`);
  return a;
}
export const recentActivity = (limit = 50) => all<Activity>("SELECT id, at, level, kind, message FROM activity ORDER BY at DESC LIMIT ?", limit);
export function pruneActivity() { run("DELETE FROM activity WHERE id NOT IN (SELECT id FROM activity ORDER BY at DESC LIMIT 5000)"); }
