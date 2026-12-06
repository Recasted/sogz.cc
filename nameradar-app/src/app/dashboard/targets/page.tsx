"use client";
import { useEffect, useState } from "react";
import { ago, Countdown, DemoBadge, Empty, fmtTime, Modal, Panel, useNow } from "@/components/ui/bits";
import { useApi, useData } from "@/lib/api/context";
import type { Target } from "@/lib/shared/types";

const toLocalInput = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 19);
};
const AVAIL: Record<Target["availability"], [string, string]> = {
  unknown: ["unknown", ""], taken: ["taken", "err"], unclaimed_public: ["not in use (public)", "warn"], available: ["available", "ok"], not_allowed: ["not allowed", "err"],
};

export default function Targets() {
  const { api, toast, refresh } = useApi();
  const targets = useData((a) => a.targets.list());
  const accounts = useData((a) => a.accounts.list());
  const now = useNow(5000);
  const [q, setQ] = useState("");
  const [modal, setModal] = useState<{ edit?: Target } | null>(null);
  const [form, setForm] = useState({ name: "", releaseAt: "", accountId: "", note: "" });
  const demo = api.mode === "demo";

  useEffect(() => {
    const p = new URLSearchParams(location.search);
    if (p.get("new") || p.get("name")) { setForm((f) => ({ ...f, name: p.get("name") ?? "" })); setModal({}); }
  }, []);

  const act = async (fn: () => Promise<unknown>, ok?: string) => {
    try { await fn(); if (ok) toast(ok, "ok"); refresh(); } catch (e) { toast((e as Error).message, "err"); }
  };
  const open = (t?: Target) => {
    setForm(t ? { name: t.name, releaseAt: toLocalInput(t.releaseAt), accountId: t.accountId ?? "", note: t.note ?? "" } : { name: "", releaseAt: "", accountId: "", note: "" });
    setModal({ edit: t });
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = { releaseAt: form.releaseAt ? new Date(form.releaseAt).toISOString() : null, accountId: form.accountId || null, note: form.note || null };
    await act(async () => {
      if (modal?.edit) await api.targets.update(modal.edit.id, body);
      else await api.targets.add({ name: form.name.trim(), ...body });
      setModal(null);
    }, modal?.edit ? "Target updated" : "Target added. Approve it to start monitoring.");
  };

  const list = (targets.data ?? []).filter((t) => !q || t.name.toLowerCase().includes(q.toLowerCase()));
  const accName = (id: string | null) => (accounts.data ?? []).find((a) => a.id === id)?.label;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-[15px] font-medium mr-auto">Active Targets <span className="text-faint text-[12px]">({list.length})</span></h1>
        {demo && <DemoBadge />}
        <input className="input w-[180px]" placeholder="Filter…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter targets" />
        <button className="btn btn-primary" onClick={() => open()}>+ Add target</button>
      </div>

      <Panel>
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead><tr><th>Target</th><th>Account</th><th>Expected release</th><th>Countdown</th><th>Availability</th><th>Monitoring</th><th>Last checked</th><th className="text-right">Latency</th><th>Claim</th><th className="text-right">Actions</th></tr></thead>
            <tbody>
              {list.map((t) => (
                <tr key={t.id}>
                  <td className="text-fg">
                    <a className="hover:text-accent" href={`https://namemc.com/search?q=${encodeURIComponent(t.name)}`} target="_blank" rel="noreferrer noopener" title="Open on NameMC">{t.name}</a>
                    {t.status === "pending_approval" && <span className="tag warn ml-2">needs approval</span>}
                  </td>
                  <td className="text-dim">{accName(t.accountId) ?? <span className="text-faint">unassigned</span>}</td>
                  <td className="text-dim">{t.releaseAt ? fmtTime(t.releaseAt) : <span className="text-faint">not set</span>}</td>
                  <td><Countdown to={t.releaseAt} /></td>
                  <td><span className={`tag ${AVAIL[t.availability][1]}`}>{AVAIL[t.availability][0]}</span></td>
                  <td><span className="inline-flex items-center gap-1.5"><span className={`dot ${t.monitoring === "active" ? "pulse" : t.monitoring === "paused" ? "warn" : "off"}`} />{t.monitoring}</span></td>
                  <td className="text-faint">{ago(t.lastCheckedAt, now)}</td>
                  <td className="text-right tabular-nums">{t.latencyMs != null ? `${t.latencyMs}ms` : <span className="text-faint">—</span>}</td>
                  <td><span className={`tag ${t.claimStatus === "claimed" ? "ok" : t.claimStatus === "failed" ? "err" : t.claimStatus === "attempting" ? "warn" : ""}`}>{t.claimStatus}</span></td>
                  <td className="text-right space-x-1">
                    {(t.status === "pending_approval") && <button className="btn btn-sm btn-primary" title="Allow NameRadar to attempt this name on the assigned account" onClick={() => act(() => api.targets.action(t.id, "approve"), `Approved ${t.name}`)}>Approve</button>}
                    {t.status === "approved" && <button className="btn btn-sm" onClick={() => act(() => api.targets.action(t.id, "pause"), "Paused")}>Pause</button>}
                    {t.status === "paused" && <button className="btn btn-sm" onClick={() => act(() => api.targets.action(t.id, "resume"), "Needs approval again")}>Resume</button>}
                    <button className="btn btn-sm" onClick={() => act(() => api.targets.action(t.id, "check"))} title="Check availability now">Check</button>
                    <button className="btn btn-sm" onClick={() => open(t)}>Schedule</button>
                    <button className="btn btn-sm btn-danger" onClick={() => confirm(`Remove target "${t.name}"?`) && act(() => api.targets.remove(t.id), "Removed")}>✕</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {targets.data && !list.length && <Empty>No targets. Add one here or from Discovery.</Empty>}
        </div>
      </Panel>
      <p className="text-[11px] text-faint max-w-[820px]">
        Only <span className="text-fg">approved</span> targets on a connected, eligible account are ever attempted. Changing a target's account sends it back to “needs approval”.
        At the release time NameRadar makes at most the number of attempts set in Settings → Rate limits, spaced out, and stops on the first success.
      </p>

      <Modal open={!!modal} onClose={() => setModal(null)} title={modal?.edit ? `Schedule ${modal.edit.name}` : "Add target"}>
        <form onSubmit={save} className="space-y-3 text-[12px]">
          <label className="block"><span className="label">Username</span>
            <input className="input mt-1 w-full" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} disabled={!!modal?.edit} pattern="[A-Za-z0-9_]{3,16}" required placeholder="3–16 letters, digits, _" autoFocus={!modal?.edit} />
          </label>
          <label className="block"><span className="label">Expected release (your local time)</span>
            <input type="datetime-local" step="1" className="input mt-1 w-full" value={form.releaseAt} onChange={(e) => setForm({ ...form, releaseAt: e.target.value })} />
            <span className="text-faint text-[11px]">Leave empty to watch continuously and attempt when the name shows as available.</span>
          </label>
          <label className="block"><span className="label">Account</span>
            <select className="input mt-1 w-full" value={form.accountId} onChange={(e) => setForm({ ...form, accountId: e.target.value })}>
              <option value="">— unassigned —</option>
              {(accounts.data ?? []).map((a) => <option key={a.id} value={a.id}>{a.label}{a.username ? ` (${a.username})` : ""}{a.eligible === false ? " · not eligible" : ""}</option>)}
            </select>
          </label>
          <label className="block"><span className="label">Note</span>
            <input className="input mt-1 w-full" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} maxLength={140} />
          </label>
          <div className="flex justify-end gap-2"><button type="button" className="btn" onClick={() => setModal(null)}>Cancel</button><button className="btn btn-primary">{modal?.edit ? "Save" : "Add target"}</button></div>
        </form>
      </Modal>
    </div>
  );
}
