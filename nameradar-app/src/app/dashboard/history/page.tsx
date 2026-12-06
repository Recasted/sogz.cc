"use client";
import { useState } from "react";
import { DemoBadge, Empty, fmtTime, Panel } from "@/components/ui/bits";
import { useApi, useData } from "@/lib/api/context";

export default function History() {
  const { api } = useApi();
  const [q, setQ] = useState("");
  const [only, setOnly] = useState<"" | "ok" | "fail">("");
  const res = useData((a) => a.history(q), [q]);
  const rows = (res.data ?? []).filter((r) => (only === "ok" ? r.ok : only === "fail" ? !r.ok : true));
  const okCount = (res.data ?? []).filter((r) => r.ok).length;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-[15px] font-medium mr-auto">Claim History <span className="text-faint text-[12px]">({okCount} successful · {(res.data?.length ?? 0) - okCount} unsuccessful)</span></h1>
        {api.mode === "demo" && <DemoBadge />}
        <input className="input w-[220px]" placeholder="Search name, account, status…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search history" />
        <select className="input" value={only} onChange={(e) => setOnly(e.target.value as typeof only)} aria-label="Result filter">
          <option value="">All results</option><option value="ok">Successful</option><option value="fail">Unsuccessful</option>
        </select>
      </div>
      <Panel>
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead><tr><th>Timestamp</th><th>Username</th><th>Account</th><th>Result</th><th className="text-right">Latency</th><th>API status</th><th>Message</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="text-dim tabular-nums">{fmtTime(r.at)}</td>
                  <td className="text-fg">{r.ok ? <a className="text-accent hover:underline" href={`https://namemc.com/profile/${encodeURIComponent(r.name)}`} target="_blank" rel="noreferrer noopener">{r.name}</a> : r.name}</td>
                  <td className="text-dim">{r.accountLabel}</td>
                  <td>{r.dryRun ? <span className="tag demo">dry run</span> : r.ok ? <span className="tag ok">✓ claimed</span> : <span className="tag err">✕ failed</span>}</td>
                  <td className="text-right tabular-nums">{r.latencyMs != null ? `${r.latencyMs}ms` : <span className="text-faint">—</span>}</td>
                  <td className="tabular-nums">{r.httpStatus ?? <span className="text-faint">—</span>}</td>
                  <td className="text-dim whitespace-normal min-w-[220px]">{r.message}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {res.data && !rows.length && <Empty>{api.mode === "demo" ? "No attempts yet. Demo mode only records dry runs; it never claims a name." : "No claim attempts yet."}</Empty>}
        </div>
      </Panel>
    </div>
  );
}
