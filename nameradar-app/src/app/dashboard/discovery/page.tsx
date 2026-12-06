"use client";
import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { ago, DemoBadge, Empty, fmtTime, Modal, Panel } from "@/components/ui/bits";
import { useApi, useData } from "@/lib/api/context";
import { CATEGORY_LABEL, rarityTier, type Category } from "@/lib/shared/score";
import type { DiscoveryQuery } from "@/lib/shared/types";
import { reducedMotion } from "@/lib/prefs";

const AV: Record<string, [string, string]> = { unknown: ["unknown", ""], taken: ["taken", "err"], unclaimed_public: ["not in use", "warn"], available: ["available", "ok"], not_allowed: ["not allowed", "err"] };

function Bar({ v }: { v: number }) {
  const n = Math.round(v / 10);
  return <span className="tabular-nums"><span className="text-accent">{"█".repeat(n)}</span><span className="text-line-2">{"░".repeat(10 - n)}</span> <span className="text-fg">{v}</span><span className="text-faint"> {rarityTier(v)}</span></span>;
}

export default function Discovery() {
  const { api, toast, refresh } = useApi();
  const [f, setF] = useState<DiscoveryQuery>({ q: "", category: "", minLen: 3, maxLen: 8, minScore: 0, availability: "", releaseWithinDays: null });
  const key = JSON.stringify(f);
  const res = useData((a) => a.discovery.search(f), [key]);
  const targets = useData((a) => a.targets.list());
  const [scanning, setScanning] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const demo = api.mode === "demo";
  const targetNames = useMemo(() => new Set((targets.data ?? []).map((t) => t.name.toLowerCase())), [targets.data]);

  const scan = async () => {
    setScanning(true);
    try { const r = await api.discovery.scan(); toast(demo ? "Demo: scores computed locally. Availability is not checked in demo mode." : `Scan queued: ${r.queued} names will be checked within your rate limit.`, "ok"); refresh(); }
    catch (e) { toast((e as Error).message, "err"); }
    finally { setTimeout(() => setScanning(false), 1400); }
  };
  const addTarget = async (name: string, releaseAt: string | null) => {
    try { await api.targets.add({ name, releaseAt }); toast(`${name} added to targets (needs approval)`, "ok"); refresh(); }
    catch (e) { toast((e as Error).message, "err"); }
  };
  const doImport = async (e: React.FormEvent) => {
    e.preventDefault();
    try { const r = await api.discovery.importList(importText); toast(`Imported ${r.added} names`, "ok"); setImportOpen(false); setImportText(""); refresh(); }
    catch (x) { toast((x as Error).message, "err"); }
  };
  const set = (p: Partial<DiscoveryQuery>) => setF((x) => ({ ...x, ...p }));
  const items = res.data ?? [];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-[15px] font-medium mr-auto">Discovery <span className="text-faint text-[12px]">({items.length} shown)</span></h1>
        {demo && <DemoBadge />}
        <button className="btn" onClick={() => setImportOpen(true)}>Import list</button>
        <button className="btn btn-primary" onClick={scan} disabled={scanning}>{scanning ? <span className="cursor-blink">Scanning</span> : "◌ Run scan"}</button>
      </div>

      <Panel bodyClass="p-3">
        <div className="grid gap-2 grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 text-[11px]">
          <label className="col-span-2 sm:col-span-1 lg:col-span-2"><span className="label">Search</span><input className="input w-full mt-1" value={f.q} onChange={(e) => set({ q: e.target.value })} placeholder="contains…" /></label>
          <label><span className="label">Category</span>
            <select className="input w-full mt-1" value={f.category} onChange={(e) => set({ category: e.target.value as Category | "" })}>
              <option value="">All</option>
              {(Object.keys(CATEGORY_LABEL) as Category[]).map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
            </select>
          </label>
          <label><span className="label">Length {f.minLen}–{f.maxLen}</span>
            <div className="flex gap-1 mt-1">
              <input type="number" min={3} max={16} className="input w-full" value={f.minLen} onChange={(e) => set({ minLen: +e.target.value || 3 })} aria-label="Minimum length" />
              <input type="number" min={3} max={16} className="input w-full" value={f.maxLen} onChange={(e) => set({ maxLen: +e.target.value || 16 })} aria-label="Maximum length" />
            </div>
          </label>
          <label><span className="label">Min rarity · {f.minScore}</span><input type="range" min={0} max={100} step={5} className="w-full mt-2.5 accent-[var(--accent)]" value={f.minScore} onChange={(e) => set({ minScore: +e.target.value })} /></label>
          <label><span className="label">Availability</span>
            <select className="input w-full mt-1" value={f.availability} onChange={(e) => set({ availability: e.target.value as DiscoveryQuery["availability"] })}>
              <option value="">Any</option><option value="available">Available (verified)</option><option value="unclaimed_public">Not in use (public)</option><option value="taken">Taken</option><option value="unknown">Unknown</option>
            </select>
          </label>
          <label><span className="label">Release within</span>
            <select className="input w-full mt-1" value={f.releaseWithinDays ?? ""} onChange={(e) => set({ releaseWithinDays: e.target.value ? +e.target.value : null })}>
              <option value="">Any time</option><option value="1">24 hours</option><option value="7">7 days</option><option value="30">30 days</option>
            </select>
          </label>
        </div>
      </Panel>

      <Panel>
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead><tr><th>Username</th><th>Rarity (heuristic)</th><th>Categories</th><th>Availability</th><th>Expected release</th><th>Source</th><th className="text-right"></th></tr></thead>
            <tbody>
              {items.slice(0, 200).map((it, i) => {
                const already = targetNames.has(it.name.toLowerCase());
                return (
                  <motion.tr key={it.name} initial={reducedMotion() || i > 20 ? false : { opacity: 0, x: -4 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: Math.min(i, 20) * 0.015 }}>
                    <td className="text-fg">
                      <button className="hover:text-accent" onClick={() => setExpanded(expanded === it.name ? null : it.name)} title="Show score breakdown">{it.name}</button>
                      {expanded === it.name && (
                        <div className="text-[10px] text-faint mt-1 leading-snug">
                          {Object.entries(it.breakdown).map(([k, v]) => <div key={k}>{k.padEnd(16, ".")} {v > 0 ? "+" : ""}{v}</div>)}
                        </div>
                      )}
                    </td>
                    <td><Bar v={it.score} /></td>
                    <td className="space-x-1">{it.categories.slice(0, 3).map((c) => <span key={c} className="tag">{CATEGORY_LABEL[c]}</span>)}</td>
                    <td><span className={`tag ${AV[it.availability][1]}`}>{AV[it.availability][0]}</span>{it.checkedAt && <span className="text-faint text-[10px] ml-1">{ago(it.checkedAt)}</span>}</td>
                    <td className="text-dim">{it.releaseAt ? fmtTime(it.releaseAt) : <span className="text-faint">—</span>}</td>
                    <td className="text-faint">{it.source}</td>
                    <td className="text-right">
                      <button className="btn btn-sm" disabled={already} onClick={() => addTarget(it.name, it.releaseAt)}>{already ? "targeted" : "+ Add Target"}</button>
                    </td>
                  </motion.tr>
                );
              })}
            </tbody>
          </table>
          {res.data && !items.length && <Empty>No names match these filters.</Empty>}
          {res.error && <p className="p-3 text-danger text-[12px]">{res.error}</p>}
        </div>
      </Panel>
      <p className="text-[11px] text-faint max-w-[860px]">
        Rarity is a 0–100 heuristic from dictionary validity, word frequency, length, character mix, recognizability and search interest (when a permitted source provides it). It is <span className="text-fg">not</span> a valuation.
        “Not in use (public)” comes from Mojang's public profile lookup and does not guarantee a name can be claimed; “available” is confirmed by Mojang for a signed-in account.
        Adding a target never approves it.
      </p>

      <Modal open={importOpen} onClose={() => setImportOpen(false)} title="Import names" width={520}>
        <form onSubmit={doImport} className="space-y-3 text-[12px]">
          <p className="text-dim">Paste names separated by spaces, commas or new lines, for example a drop list you copied yourself. Optional release time: <span className="text-fg">name,2026-12-24T18:30:00Z</span> per line (live backend).</p>
          <textarea className="input w-full !h-40 py-2" value={importText} onChange={(e) => setImportText(e.target.value)} placeholder={"ember\nquill,2026-12-24T18:30:00Z\nvex"} />
          <div className="flex justify-end gap-2"><button type="button" className="btn" onClick={() => setImportOpen(false)}>Cancel</button><button className="btn btn-primary" disabled={!importText.trim()}>Import</button></div>
        </form>
      </Modal>
    </div>
  );
}
