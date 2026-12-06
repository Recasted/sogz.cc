"use client";
import Link from "next/link";
import { useCallback, useRef } from "react";
import { AsciiCanvas } from "@/components/ascii/AsciiCanvas";
import { miniRadar } from "@/components/ascii/scenes";
import { ago, Countdown, DemoBadge, Empty, Panel, Stat, useNow } from "@/components/ui/bits";
import { useApi, useData } from "@/lib/api/context";
import type { Target } from "@/lib/shared/types";

export default function Overview() {
  const { api } = useApi();
  const ov = useData((a) => a.overview());
  const targets = useData((a) => a.targets.list());
  const accounts = useData((a) => a.accounts.list());
  const now = useNow(5000);
  const demo = api.mode === "demo";

  // feed the mini radar: one blip per non-removed target, angle from its name
  const tRef = useRef<Target[]>([]);
  tRef.current = targets.data ?? [];
  const build = useCallback(() => miniRadar(() => tRef.current.map((t) => {
    let h = 0; for (const c of t.name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const hours = t.releaseAt ? Math.max(0, (Date.parse(t.releaseAt) - Date.now()) / 36e5) : 96;
    return { name: t.name, angle: (h % 628) / 100, dist: Math.min(1, hours / 96) };
  })), []);

  const o = ov.data;
  const upcoming = (targets.data ?? []).filter((t) => t.releaseAt && Date.parse(t.releaseAt) > now).sort((a, b) => Date.parse(a.releaseAt!) - Date.parse(b.releaseAt!));
  const monitorTone = !o ? undefined : o.monitor.state === "running" ? "ok" : o.monitor.state === "demo" ? "warn" : "err";

  return (
    <div className="space-y-3">
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4 xl:grid-cols-8">
        <Stat label="Connected accounts" value={o?.accounts ?? "—"} hint={demo ? "demo" : undefined} />
        <Stat label="Eligible accounts" value={o?.eligible ?? "—"} tone={o && o.eligible > 0 ? "ok" : undefined} hint="can change name now" />
        <Stat label="Active targets" value={o?.activeTargets ?? "—"} hint="approved" />
        <Stat label="Upcoming releases" value={o?.upcoming ?? "—"} />
        <Stat label="Claimed" value={o?.claimed ?? "—"} tone={o && o.claimed > 0 ? "ok" : undefined} hint={demo ? "demo never claims" : "confirmed by Mojang"} />
        <Stat label="Avg latency" value={o?.avgLatencyMs != null ? `${o.avgLatencyMs}ms` : "—"} hint={o?.avgLatencyMs == null ? "no requests yet" : "last 50 requests"} />
        <div className="col-span-2">
          <Stat label="Monitoring service" tone={monitorTone}
            value={<span className="flex items-center gap-2 text-[18px]"><span className={`dot ${o?.monitor.state === "running" ? "pulse" : o?.monitor.state === "demo" ? "warn" : "err"}`} />{o?.monitor.state.toUpperCase() ?? "…"}</span>}
            hint={o ? `${o.monitor.detail}${o.monitor.lastTickAt ? ` · last tick ${ago(o.monitor.lastTickAt, now)}` : ""}` : undefined} />
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <Panel title="Monitoring radar" right={demo ? <DemoBadge /> : <span className="tag ok">live</span>}>
          <div className="relative h-[300px]">
            <AsciiCanvas build={build} label="Radar of monitored targets" className="absolute inset-0" scale={0.9} fallback={"   .-'''-.\n  /  +    \\\n |    ◉    |\n  \\    +  /\n   '-...-'"} />
            <div className="absolute left-3 bottom-2 z-10 bg-ink-2/80 px-1 text-[10px] text-faint">blips = your targets · closer to centre = sooner release</div>
          </div>
        </Panel>

        <Panel title="Next releases" right={<Link href="/dashboard/targets/" className="text-[11px] text-dim hover:text-accent">all targets →</Link>}>
          {upcoming.length ? (
            <div className="overflow-x-auto"><table className="tbl">
              <thead><tr><th>Target</th><th>Account</th><th className="text-right">Countdown</th></tr></thead>
              <tbody>
                {upcoming.slice(0, 7).map((t) => (
                  <tr key={t.id}>
                    <td>{t.name} {t.status !== "approved" && <span className="tag ml-1">{t.status.replace("_", " ")}</span>}</td>
                    <td className="text-dim">{accounts.data?.find((a) => a.id === t.accountId)?.label ?? <span className="text-faint">unassigned</span>}</td>
                    <td className="text-right"><Countdown to={t.releaseAt} /></td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          ) : <Empty>No upcoming releases. Add a target with an expected release time.</Empty>}
        </Panel>
      </div>

      <Panel title="Recent activity" right={<span className="text-[10px] text-faint">{api.mode === "live" ? "streaming" : "local"}</span>}>
        <ul className="max-h-[320px] overflow-y-auto text-[12px]">
          {(o?.activity ?? []).map((a) => (
            <li key={a.id} className="flex gap-3 border-b border-line px-3 py-1.5 last:border-0">
              <span className="w-[74px] shrink-0 text-faint tabular-nums">{new Date(a.at).toLocaleTimeString()}</span>
              <span className={`w-[64px] shrink-0 uppercase text-[10px] pt-0.5 ${a.level === "success" ? "text-accent" : a.level === "error" ? "text-danger" : a.level === "warn" ? "text-warn" : "text-dim"}`}>{a.level}</span>
              <span className="w-[80px] shrink-0 text-faint hidden sm:block">{a.kind}</span>
              <span className="min-w-0 text-fg/90 whitespace-normal">{a.message}</span>
            </li>
          ))}
          {o && !o.activity.length && <li><Empty>Nothing yet.</Empty></li>}
        </ul>
      </Panel>
    </div>
  );
}
