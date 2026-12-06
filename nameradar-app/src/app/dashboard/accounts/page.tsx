"use client";
import { useEffect, useState } from "react";
import { Countdown, DemoBadge, Empty, fmtTime, Modal, Panel } from "@/components/ui/bits";
import { useApi, useData } from "@/lib/api/context";
import type { Account } from "@/lib/shared/types";

export default function Accounts() {
  const { api, toast, refresh } = useApi();
  const accounts = useData((a) => a.accounts.list());
  const targets = useData((a) => a.targets.list());
  const [adding, setAdding] = useState(false);
  const [label, setLabel] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [editVal, setEditVal] = useState("");
  const [assignFor, setAssignFor] = useState<Account | null>(null);
  const demo = api.mode === "demo";

  useEffect(() => {
    const p = new URLSearchParams(location.search);
    if (p.get("new")) setAdding(true);
    if (p.get("connected")) toast("Microsoft sign-in finished. Account connected.", "ok");
    if (p.get("error")) toast(`Sign-in failed: ${p.get("error")}`, "err");
  }, [toast]);

  const act = async (fn: () => Promise<unknown>, ok?: string) => {
    try { await fn(); if (ok) toast(ok, "ok"); refresh(); } catch (e) { toast((e as Error).message, "err"); }
  };
  const connect = (a: Account) => act(async () => {
    const url = await api.accounts.connect(a.id);
    if (url) location.href = url; // Microsoft sign-in page; never asks NameRadar for a password
  }, demo ? "Demo account marked connected (no real sign-in)" : undefined);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    await act(async () => {
      const a = await api.accounts.add(label.trim());
      setAdding(false); setLabel("");
      if (!demo) await connect(a);
    }, demo ? "Account added" : undefined);
  };

  const list = accounts.data ?? [];
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-[15px] font-medium mr-auto">Accounts <span className="text-faint text-[12px]">({list.length})</span></h1>
        {demo && <DemoBadge />}
        <button className="btn btn-primary" onClick={() => setAdding(true)}>+ Add account</button>
      </div>

      <Panel>
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead><tr><th>Label</th><th>Minecraft username</th><th>Session</th><th>Eligibility</th><th>Name-change cooldown</th><th>Targets</th><th className="text-right">Actions</th></tr></thead>
            <tbody>
              {list.map((a) => {
                const assigned = (targets.data ?? []).filter((t) => t.accountId === a.id);
                return (
                  <tr key={a.id}>
                    <td>
                      {editing === a.id ? (
                        <form onSubmit={(e) => { e.preventDefault(); act(() => api.accounts.rename(a.id, editVal.trim() || a.label), "Renamed"); setEditing(null); }} className="flex gap-1">
                          <input className="input !h-6 w-[140px]" value={editVal} onChange={(e) => setEditVal(e.target.value)} autoFocus onBlur={() => setEditing(null)} maxLength={40} />
                        </form>
                      ) : (
                        <button className="text-left hover:text-accent" title="Rename" onClick={() => { setEditing(a.id); setEditVal(a.label); }}>{a.label} <span className="text-faint">✎</span></button>
                      )}
                    </td>
                    <td>{a.username ? <span className="text-fg">{a.username}</span> : <span className="text-faint">not connected</span>}</td>
                    <td>
                      <span className={`tag ${a.status === "connected" ? "ok" : a.status === "expired" ? "warn" : a.status === "error" ? "err" : ""}`}>
                        <span className={`dot ${a.status === "connected" ? "" : a.status === "expired" ? "warn" : a.status === "error" ? "err" : "off"}`} />{a.status}
                      </span>
                      {a.lastError && <div className="text-[10px] text-danger mt-0.5 max-w-[220px] whitespace-normal">{a.lastError}</div>}
                    </td>
                    <td>{a.eligible == null ? <span className="text-faint">unknown</span> : a.eligible ? <span className="text-accent">eligible</span> : <span className="text-warn">not eligible</span>}</td>
                    <td>{a.cooldownEndsAt && Date.parse(a.cooldownEndsAt) > Date.now() ? <span title={fmtTime(a.cooldownEndsAt)}><Countdown to={a.cooldownEndsAt} /></span> : <span className="text-faint">none</span>}</td>
                    <td>
                      <button className="text-dim hover:text-accent" onClick={() => setAssignFor(a)} title="Assign to targets">{assigned.length ? assigned.map((t) => t.name).join(", ") : "assign…"}</button>
                    </td>
                    <td className="text-right space-x-1">
                      {a.status !== "connected"
                        ? <button className="btn btn-sm btn-primary" onClick={() => connect(a)}>{a.status === "pending" ? "Sign in with Microsoft" : "Reconnect"}</button>
                        : <button className="btn btn-sm" onClick={() => act(() => api.accounts.refresh(a.id), "Profile refreshed")}>Refresh</button>}
                      <button className="btn btn-sm btn-danger" onClick={() => confirm(`Remove "${a.label}"? Its stored session is deleted and its targets become unassigned.`) && act(() => api.accounts.remove(a.id), "Account removed")}>Remove</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {accounts.data && !list.length && <Empty>No accounts yet. Add one and sign in with Microsoft.</Empty>}
        </div>
      </Panel>

      <p className="text-[11px] text-faint max-w-[760px]">
        Sign-in uses Microsoft's own page (OAuth). NameRadar never asks for or stores your Microsoft password; the backend keeps only encrypted session tokens.
        Eligibility means the account owns Minecraft and Mojang currently allows a name change. There is no limit on how many accounts you add.
      </p>

      <Modal open={adding} onClose={() => setAdding(false)} title="Add account">
        <form onSubmit={add} className="space-y-3 text-[12px]">
          <label className="block"><span className="label">Label (only you see this)</span>
            <input className="input mt-1 w-full" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Main, Alt 2, …" maxLength={40} autoFocus />
          </label>
          <p className="text-dim">{demo ? "Demo mode adds a sample account; no Microsoft sign-in happens." : "Next you'll be sent to Microsoft to sign in. You'll come back here afterwards."}</p>
          <div className="flex justify-end gap-2"><button type="button" className="btn" onClick={() => setAdding(false)}>Cancel</button><button className="btn btn-primary">{demo ? "Add" : "Continue to Microsoft →"}</button></div>
        </form>
      </Modal>

      <Modal open={!!assignFor} onClose={() => setAssignFor(null)} title={`Assign ${assignFor?.label ?? ""} to targets`}>
        <ul className="max-h-[50vh] overflow-y-auto text-[12px]">
          {(targets.data ?? []).map((t) => {
            const mine = t.accountId === assignFor?.id;
            return (
              <li key={t.id} className="flex items-center gap-2 border-b border-line py-1.5">
                <span className="flex-1">{t.name} <span className="text-faint">{t.accountId && !mine ? `· ${(accounts.data ?? []).find((x) => x.id === t.accountId)?.label ?? ""}` : ""}</span></span>
                <button className={`btn btn-sm ${mine ? "btn-primary" : ""}`} onClick={() => act(() => api.targets.update(t.id, { accountId: mine ? null : assignFor!.id }))}>{mine ? "assigned ✓" : "assign"}</button>
              </li>
            );
          })}
          {!targets.data?.length && <Empty>No targets yet.</Empty>}
        </ul>
      </Modal>
    </div>
  );
}
