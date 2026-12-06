"use client";
import { useEffect, useState } from "react";
import { Panel } from "@/components/ui/bits";
import { useApi, useData } from "@/lib/api/context";
import { ping, setToken } from "@/lib/api/http";
import { setPrefs, usePrefs, type Motion, type Quality, type Theme } from "@/lib/prefs";
import { CATEGORY_LABEL, type Category } from "@/lib/shared/score";
import { RATE_CEILING, type Settings as S } from "@/lib/shared/types";

function Row({ label, hint, children }: { label: string; hint?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="grid gap-2 border-b border-line px-3 py-3 last:border-0 sm:grid-cols-[240px_minmax(0,1fr)] sm:items-center">
      <div><div className="text-[12px] text-fg">{label}</div>{hint && <div className="text-[11px] text-faint leading-snug mt-0.5">{hint}</div>}</div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}
function Seg<T extends string>({ value, options, onChange }: { value: T; options: T[]; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex border border-line-2">
      {options.map((o) => <button key={o} type="button" onClick={() => onChange(o)} className={`h-7 px-3 text-[11px] border-r border-line-2 last:border-r-0 ${o === value ? "bg-[rgba(var(--accent-rgb),.12)] text-accent" : "text-dim hover:text-fg"}`}>{o}</button>)}
    </div>
  );
}

export default function Settings() {
  const { api, toast, refresh, switchToDemo, setNeedsLogin } = useApi();
  const prefs = usePrefs();
  const res = useData((a) => a.settings.get());
  const [s, setS] = useState<S | null>(null);
  const [hook, setHook] = useState("");
  const [apiUrl, setApiUrl] = useState(prefs.apiUrl);
  useEffect(() => { if (res.data) setS(res.data); }, [res.data]);
  useEffect(() => { if (location.hash === "#backend") document.getElementById("backend")?.scrollIntoView(); }, []);

  const save = async (patch: Parameters<typeof api.settings.update>[0], msg = "Saved") => {
    try { setS(await api.settings.update(patch)); toast(msg, "ok"); refresh(); } catch (e) { toast((e as Error).message, "err"); }
  };
  const connectBackend = async () => {
    const url = apiUrl.trim().replace(/\/$/, "");
    try { await ping(url); setToken(null); setPrefs({ apiUrl: url }); setNeedsLogin(true); }
    catch { toast("Could not reach that backend (check the URL, that it's running, and its CORS_ORIGINS).", "err"); }
  };

  return (
    <div className="space-y-3 max-w-[960px]">
      <h1 className="text-[15px] font-medium">Settings</h1>

      <div id="backend" className="scroll-mt-16">
        <Panel title="Backend connection" right={api.mode === "live" ? <span className="tag ok">live</span> : <span className="tag demo">demo</span>}>
          <Row label="Backend URL" hint="Your own NameRadar server (see Documentation). Empty = demo mode.">
            <input className="input flex-1 min-w-[220px]" placeholder="https://nameradar-api.example.com" value={apiUrl} onChange={(e) => setApiUrl(e.target.value)} />
            <button className="btn btn-primary" onClick={connectBackend} disabled={!apiUrl.trim()}>Connect</button>
            {prefs.apiUrl && <button className="btn" onClick={() => { switchToDemo(); setApiUrl(""); }}>Disconnect · use demo</button>}
          </Row>
        </Panel>
      </div>

      {s && (
        <>
          <Panel title="Microsoft sign-in">
            <Row label="Application (client) ID" hint={<>Azure app registration used for Microsoft sign-in. It must be approved by Mojang for Minecraft API access. {s.msClientIdFromEnv && <span className="text-warn">Set by the server environment.</span>}</>}>
              <input className="input flex-1 min-w-[260px]" defaultValue={s.msClientId} key={s.msClientId} id="msid" placeholder="00000000-0000-0000-0000-000000000000" disabled={s.msClientIdFromEnv} />
              <button className="btn" disabled={s.msClientIdFromEnv} onClick={() => save({ msClientId: (document.getElementById("msid") as HTMLInputElement).value })}>Save</button>
              <span className={`tag ${s.msApproved ? "ok" : "warn"}`}>{s.msApproved ? "approved for Minecraft" : "approval not confirmed"}</span>
            </Row>
          </Panel>

          <Panel title="Discord notifications">
            <Row label="Webhook URL" hint="Stored encrypted on the server and never sent back to the browser. Only the last characters are shown.">
              <input className="input flex-1 min-w-[260px]" type="password" autoComplete="off" value={hook} onChange={(e) => setHook(e.target.value)} placeholder={s.webhookConfigured ? `configured · …${s.webhookPreview}` : "https://discord.com/api/webhooks/…"} />
              <button className="btn" disabled={!hook} onClick={() => { save({ webhookUrl: hook }, "Webhook saved"); setHook(""); }}>Save</button>
              {s.webhookConfigured && <button className="btn btn-danger" onClick={() => save({ webhookUrl: null }, "Webhook removed")}>Remove</button>}
            </Row>
            <Row label="Test notification" hint="Sends a clearly marked test embed, not a claim alert.">
              <button className="btn" onClick={async () => { const r = await api.settings.testWebhook(); toast(r.message, r.ok ? "ok" : "err"); }}>Send test</button>
            </Row>
          </Panel>

          <Panel title="Monitoring & rate limits">
            <Row label="Monitoring interval" hint={`How often active targets are checked. Minimum ${RATE_CEILING.minMonitorIntervalSec}s.`}>
              <input type="number" className="input w-[100px]" min={RATE_CEILING.minMonitorIntervalSec} value={s.monitorIntervalSec} onChange={(e) => setS({ ...s, monitorIntervalSec: +e.target.value })} /> <span className="text-faint">seconds</span>
            </Row>
            <Row label="Requests per minute" hint={`Shared budget for all Mojang requests. Hard ceiling ${RATE_CEILING.requestsPerMinute}.`}>
              <input type="number" className="input w-[100px]" min={1} max={RATE_CEILING.requestsPerMinute} value={s.rate.requestsPerMinute} onChange={(e) => setS({ ...s, rate: { ...s.rate, requestsPerMinute: +e.target.value } })} />
            </Row>
            <Row label="Claim attempts per release" hint={`Maximum name-change requests per target at release. Ceiling ${RATE_CEILING.maxClaimAttempts}.`}>
              <input type="number" className="input w-[100px]" min={1} max={RATE_CEILING.maxClaimAttempts} value={s.rate.maxClaimAttempts} onChange={(e) => setS({ ...s, rate: { ...s.rate, maxClaimAttempts: +e.target.value } })} />
            </Row>
            <Row label="Spacing between attempts" hint={`Minimum ${RATE_CEILING.minClaimSpacingMs} ms.`}>
              <input type="number" className="input w-[100px]" min={RATE_CEILING.minClaimSpacingMs} step={100} value={s.rate.claimSpacingMs} onChange={(e) => setS({ ...s, rate: { ...s.rate, claimSpacingMs: +e.target.value } })} /> <span className="text-faint">ms</span>
            </Row>
            <div className="px-3 py-2 flex justify-end"><button className="btn btn-primary" onClick={() => save({ monitorIntervalSec: s.monitorIntervalSec, rate: s.rate }, "Limits saved (values outside the allowed range were clamped)")}>Save limits</button></div>
          </Panel>

          <Panel title="Discovery filters">
            <Row label="Minimum rarity to keep" hint="Scan results below this heuristic score are not stored.">
              <input type="range" min={0} max={100} step={5} value={s.discovery.minScore} onChange={(e) => setS({ ...s, discovery: { ...s.discovery, minScore: +e.target.value } })} className="accent-[var(--accent)]" /> <span className="tabular-nums">{s.discovery.minScore}</span>
            </Row>
            <Row label="Maximum length"><input type="number" min={3} max={16} className="input w-[100px]" value={s.discovery.maxLength} onChange={(e) => setS({ ...s, discovery: { ...s.discovery, maxLength: +e.target.value } })} /></Row>
            <Row label="Names per scan" hint="Each scan checks this many candidates, inside the request budget."><input type="number" min={10} max={500} className="input w-[100px]" value={s.discovery.scanBatch} onChange={(e) => setS({ ...s, discovery: { ...s.discovery, scanBatch: +e.target.value } })} /></Row>
            <Row label="Categories" hint="None selected = all.">
              {(Object.keys(CATEGORY_LABEL) as Category[]).map((c) => {
                const on = s.discovery.categories.includes(c);
                return <button key={c} type="button" className={`tag ${on ? "ok" : ""} cursor-pointer`} onClick={() => setS({ ...s, discovery: { ...s.discovery, categories: on ? s.discovery.categories.filter((x) => x !== c) : [...s.discovery.categories, c] } })}>{on ? "■" : "□"} {CATEGORY_LABEL[c]}</button>;
              })}
            </Row>
            <div className="px-3 py-2 flex justify-end"><button className="btn btn-primary" onClick={() => save({ discovery: s.discovery })}>Save filters</button></div>
          </Panel>
        </>
      )}

      <Panel title="Interface (this browser)">
        <Row label="ASCII animation quality" hint="Higher = smaller characters, more detail, more GPU work.">
          <Seg<Quality> value={prefs.quality} options={["low", "medium", "high"]} onChange={(quality) => setPrefs({ quality })} />
        </Row>
        <Row label="Motion" hint="“system” follows your OS reduced-motion setting. Reduced shows still ASCII frames.">
          <Seg<Motion> value={prefs.motion} options={["system", "reduced", "full"]} onChange={(motion) => setPrefs({ motion })} />
        </Row>
        <Row label="Theme">
          <Seg<Theme> value={prefs.theme} options={["crimson", "phosphor", "amber", "ice", "mono"]} onChange={(theme) => setPrefs({ theme })} />
        </Row>
      </Panel>
    </div>
  );
}
