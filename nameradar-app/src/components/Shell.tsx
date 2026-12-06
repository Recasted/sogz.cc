"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ApiProvider, useApi } from "@/lib/api/context";
import { login, ping } from "@/lib/api/http";
import { reducedMotion, setPrefs, usePrefs, type Theme } from "@/lib/prefs";
import { resetDemo } from "@/lib/api/demo";
import { Logo, Modal } from "./ui/bits";

export const NAV = [
  { href: "/dashboard/", key: "o", label: "Overview", glyph: "◎" },
  { href: "/dashboard/accounts/", key: "a", label: "Accounts", glyph: "◇" },
  { href: "/dashboard/targets/", key: "t", label: "Active Targets", glyph: "⌖" },
  { href: "/dashboard/discovery/", key: "d", label: "Discovery", glyph: "◌" },
  { href: "/dashboard/history/", key: "h", label: "Claim History", glyph: "≡" },
  { href: "/dashboard/settings/", key: "s", label: "Settings", glyph: "⚙" },
  { href: "/dashboard/docs/", key: "?", label: "Documentation", glyph: "¶" },
];

export function Shell({ children }: { children: React.ReactNode }) {
  return <ApiProvider><Inner>{children}</Inner></ApiProvider>;
}

function Inner({ children }: { children: React.ReactNode }) {
  const prefs = usePrefs();
  const path = usePathname();
  const router = useRouter();
  const { api, toasts, needsLogin } = useApi();
  const [palette, setPalette] = useState(false);
  const [boot, setBoot] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const collapsed = prefs.sidebarCollapsed;

  useEffect(() => {
    try { if (!sessionStorage.getItem("nameradar.booted")) { setBoot(true); sessionStorage.setItem("nameradar.booted", "1"); } } catch {}
  }, []);
  useEffect(() => setMobileNav(false), [path]);

  // keyboard: Ctrl/Cmd+K palette, "g x" navigation, "[" sidebar
  useEffect(() => {
    let g = 0;
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.closest("input, textarea, select, [contenteditable]");
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPalette((p) => !p); return; }
      if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "[") { setPrefs({ sidebarCollapsed: !collapsed }); return; }
      if (e.key === "g") { g = Date.now(); return; }
      if (Date.now() - g < 900) {
        const n = NAV.find((x) => x.key === e.key);
        if (n) { router.push(n.href); g = 0; }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, collapsed]);

  const active = (href: string) => (href === "/dashboard/" ? path === "/dashboard" || path === "/dashboard/" : path.startsWith(href.replace(/\/$/, "")));
  const current = NAV.find((n) => active(n.href));

  return (
    <div className="flex min-h-dvh">
      {/* sidebar */}
      <aside className={`fixed inset-y-0 left-0 z-40 flex flex-col border-r border-line bg-ink-2 transition-[width,transform] duration-200 ${collapsed ? "w-[52px]" : "w-[212px]"} ${mobileNav ? "translate-x-0 !w-[212px]" : "-translate-x-full"} md:translate-x-0`}>
        <div className="flex h-11 items-center gap-2 border-b border-line px-3 overflow-hidden">
          <Link href="/" title="NameRadar home">{collapsed && !mobileNav ? <span className="text-accent glow">◉</span> : <Logo compact />}</Link>
        </div>
        <nav className="flex-1 py-2" aria-label="Dashboard">
          {NAV.map((n) => {
            const on = active(n.href);
            return (
              <Link key={n.href} href={n.href} title={`${n.label}  (g ${n.key})`}
                className={`relative flex h-8 items-center gap-3 px-3 text-[12px] transition-colors ${on ? "text-fg bg-ink-3" : "text-dim hover:text-fg hover:bg-ink-3/60"}`}>
                {on && <motion.span layoutId="navbar" className="absolute left-0 top-0 h-full w-[2px] bg-accent shadow-[0_0_10px_var(--accent)]" />}
                <span className={`w-4 text-center ${on ? "text-accent" : "text-faint"}`}>{n.glyph}</span>
                {(!collapsed || mobileNav) && <span className="truncate">{n.label}</span>}
                {(!collapsed || mobileNav) && <span className="ml-auto text-[10px] text-faint">g {n.key}</span>}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-line p-2 space-y-1">
          <button className="btn btn-sm w-full justify-center" onClick={() => setPalette(true)} title="Command palette (Ctrl+K)">
            {collapsed && !mobileNav ? "⌘" : <>Commands <span className="text-faint ml-auto">Ctrl K</span></>}
          </button>
          <button className="btn btn-sm w-full justify-center hidden md:flex" onClick={() => setPrefs({ sidebarCollapsed: !collapsed })} title="Collapse sidebar ([)">
            {collapsed ? "»" : <>« Collapse <span className="text-faint ml-auto">[</span></>}
          </button>
        </div>
      </aside>
      {mobileNav && <div className="fixed inset-0 z-30 bg-black/60 md:hidden" onClick={() => setMobileNav(false)} />}

      {/* main */}
      <div className={`flex min-w-0 flex-1 flex-col transition-[padding] duration-200 ${collapsed ? "md:pl-[52px]" : "md:pl-[212px]"}`}>
        <header className="sticky top-0 z-30 flex h-11 items-center gap-3 border-b border-line bg-ink/90 px-3 sm:px-4 backdrop-blur">
          <button className="btn btn-sm md:hidden" onClick={() => setMobileNav(true)} aria-label="Open navigation">☰</button>
          <div className="text-[12px] text-dim truncate"><span className="text-faint">nameradar://</span>{current?.label.toLowerCase().replace(/ /g, "-") ?? ""}<span className="cursor-blink" /></div>
          <div className="ml-auto flex items-center gap-2">
            {api.mode === "demo"
              ? <Link href="/dashboard/settings/#backend" className="tag demo" title="Sample data in this browser. Connect a backend in Settings for real data.">▲ demo mode</Link>
              : <span className="tag ok"><span className="dot pulse" /> live backend</span>}
            <button className="btn btn-sm hidden sm:inline-flex" onClick={() => setPalette(true)}>Search… <span className="text-faint">Ctrl K</span></button>
          </div>
        </header>
        {api.mode === "demo" && (
          <div className="border-b border-[#6b5420] bg-[rgba(255,200,87,.05)] px-4 py-1.5 text-[11px] text-warn">
            DEMO MODE — sample data stored in this browser. No Microsoft, Mojang or Discord requests are made, and no claim can succeed. <Link href="/dashboard/settings/#backend" className="underline underline-offset-2">Connect a backend</Link>
          </div>
        )}
        <main className="flex-1 p-3 sm:p-4">
          <AnimatePresence mode="wait">
            <motion.div key={path} initial={reducedMotion() ? false : { opacity: 0, y: 6, filter: "blur(2px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} exit={reducedMotion() ? undefined : { opacity: 0 }} transition={{ duration: 0.22 }}>
              {children}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      <CommandPalette open={palette} onClose={() => setPalette(false)} />
      {boot && <BootSequence onDone={() => setBoot(false)} />}
      {needsLogin && <LoginModal />}
      <div className="fixed bottom-4 right-4 z-[70] flex flex-col gap-2" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`panel px-3 py-2 text-[12px] max-w-[340px] ${t.tone === "err" ? "text-danger" : t.tone === "ok" ? "text-accent" : "text-fg"}`}>{t.tone === "err" ? "✕ " : t.tone === "ok" ? "✓ " : "› "}{t.msg}</div>
        ))}
      </div>
    </div>
  );
}

// ── boot sequence ──────────────────────────────────────────────────
const BOOT = ["NAME RADAR // SOGZ SYSTEMS", "INITIALIZING DISCOVERY ENGINE...", "CONNECTING MONITORING SERVICES...", "CHECKING ACCOUNT SESSIONS...", "SYSTEM READY."];
function BootSequence({ onDone }: { onDone: () => void }) {
  const [n, setN] = useState(0);
  const [bar, setBar] = useState(0);
  useEffect(() => {
    if (reducedMotion()) { onDone(); return; }
    const skip = () => onDone();
    window.addEventListener("keydown", skip); window.addEventListener("pointerdown", skip);
    const timers = BOOT.map((_, i) => setTimeout(() => setN(i + 1), 120 + i * 380));
    const b = setInterval(() => setBar((x) => Math.min(24, x + 1)), 75);
    const end = setTimeout(onDone, 120 + BOOT.length * 380 + 450);
    return () => { timers.forEach(clearTimeout); clearInterval(b); clearTimeout(end); window.removeEventListener("keydown", skip); window.removeEventListener("pointerdown", skip); };
  }, [onDone]);
  return (
    <motion.div className="fixed inset-0 z-[80] grid place-items-center bg-ink" exit={{ opacity: 0 }}>
      <div className="w-[min(520px,90vw)] text-[12px]">
        <pre className="text-accent glow text-[10px] leading-[1.1] mb-4">{` _  _                 ___         _
| \\| |__ _ _ __  ___ | _ \\__ _ __| |__ _ _ _
| .\` / _\` | '  \\/ -_)|   / _\` / _\` / _\` | '_|
|_|\\_\\__,_|_|_|_\\___||_|_\\__,_\\__,_\\__,_|_|`}</pre>
        {BOOT.slice(0, n).map((l, i) => (
          <div key={l} className={i === BOOT.length - 1 ? "text-accent glow" : i === 0 ? "text-fg" : "text-dim"}>
            {i > 0 && i < BOOT.length - 1 && <span className="text-accent mr-2">[ok]</span>}{l}
          </div>
        ))}
        <div className="mt-3 text-accent-dim">[{"█".repeat(bar)}{"·".repeat(24 - bar)}] <span className="text-faint">press any key to skip</span></div>
      </div>
    </motion.div>
  );
}

// ── command palette ────────────────────────────────────────────────
interface Cmd { id: string; label: string; hint?: string; run: () => void }
function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const { api, toast, refresh } = useApi();
  const prefs = usePrefs();
  const [q, setQ] = useState("");
  const [i, setI] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  const cmds = useMemo<Cmd[]>(() => {
    const themes: Theme[] = ["crimson", "phosphor", "amber", "ice", "mono"];
    const list: Cmd[] = [
      ...NAV.map((n) => ({ id: "go-" + n.key, label: `Go to ${n.label}`, hint: `g ${n.key}`, run: () => router.push(n.href) })),
      { id: "scan", label: "Run discovery scan", run: async () => { try { const r = await api.discovery.scan(); toast(api.mode === "demo" ? "Demo: scored locally, availability not checked" : `Queued ${r.queued} names`, "ok"); refresh(); } catch (e) { toast((e as Error).message, "err"); } } },
      { id: "add-target", label: "Add target…", hint: "targets", run: () => router.push("/dashboard/targets/?new=1") },
      { id: "add-account", label: "Add account…", hint: "accounts", run: () => router.push("/dashboard/accounts/?new=1") },
      { id: "sidebar", label: prefs.sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar", hint: "[", run: () => setPrefs({ sidebarCollapsed: !prefs.sidebarCollapsed }) },
      { id: "motion", label: prefs.motion === "reduced" ? "Turn animations back on" : "Reduce motion", run: () => setPrefs({ motion: prefs.motion === "reduced" ? "system" : "reduced" }) },
      ...themes.map((t) => ({ id: "theme-" + t, label: `Theme: ${t}`, run: () => setPrefs({ theme: t }) })),
      { id: "home", label: "Open landing page", run: () => router.push("/") },
    ];
    if (api.mode === "demo") list.push({ id: "reset", label: "Reset demo data", run: () => { resetDemo(); location.reload(); } });
    return list;
  }, [api, router, prefs, toast, refresh]);

  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const filtered = cmds.filter((c) => words.every((w) => c.label.toLowerCase().includes(w)));
  useEffect(() => { if (open) { setQ(""); setI(0); setTimeout(() => input.current?.focus(), 10); } }, [open]);
  useEffect(() => setI(0), [q]);
  const run = useCallback((c?: Cmd) => { if (!c) return; onClose(); c.run(); }, [onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[75] bg-black/60 pt-[14vh] px-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="panel mx-auto w-full max-w-[560px] bg-ink-2 shadow-[0_0_80px_-20px_rgba(var(--accent-rgb),.45)]" role="dialog" aria-label="Command palette">
        <div className="flex items-center gap-2 border-b border-line px-3">
          <span className="text-accent">›</span>
          <input ref={input} autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type a command or page…" aria-label="Command"
            className="h-11 flex-1 bg-transparent outline-none text-[13px] placeholder:text-faint"
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setI((x) => Math.min(filtered.length - 1, x + 1)); }
              else if (e.key === "ArrowUp") { e.preventDefault(); setI((x) => Math.max(0, x - 1)); }
              else if (e.key === "Enter") run(filtered[i]);
              else if (e.key === "Escape") onClose();
            }} />
          <span className="text-[10px] text-faint">esc</span>
        </div>
        <ul className="max-h-[50vh] overflow-y-auto py-1">
          {filtered.map((c, k) => (
            <li key={c.id}>
              <button onMouseEnter={() => setI(k)} onClick={() => run(c)} className={`flex w-full items-center gap-3 px-3 h-8 text-left text-[12px] ${k === i ? "bg-ink-3 text-fg" : "text-dim"}`}>
                <span className={k === i ? "text-accent" : "text-faint"}>{k === i ? "▸" : "·"}</span>{c.label}
                {c.hint && <span className="ml-auto text-[10px] text-faint">{c.hint}</span>}
              </button>
            </li>
          ))}
          {!filtered.length && <li className="px-3 py-4 text-faint text-[12px]">No command matches “{q}”.</li>}
        </ul>
        <div className="border-t border-line px-3 py-1.5 text-[10px] text-faint">↑↓ select · enter run · g + key jumps to a page · [ toggles the sidebar</div>
      </div>
    </div>
  );
}

// ── backend sign-in ────────────────────────────────────────────────
function LoginModal() {
  const prefs = usePrefs();
  const { connected, switchToDemo } = useApi();
  const [pw, setPw] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(null);
    try { await ping(prefs.apiUrl); await login(prefs.apiUrl, pw); connected(); }
    catch (x) { setErr((x as Error).message === "Failed to fetch" ? "Cannot reach the backend. Is it running, and does CORS_ORIGINS include this page?" : (x as Error).message); }
    finally { setBusy(false); }
  };
  return (
    <Modal open onClose={switchToDemo} title="Sign in to your NameRadar backend">
      <form onSubmit={submit} className="space-y-3 text-[12px]">
        <p className="text-dim">Backend: <span className="text-fg break-all">{prefs.apiUrl}</span></p>
        <label className="block">
          <span className="label">Admin passphrase (from the server's .env)</span>
          <input type="password" autoComplete="current-password" className="input mt-1 w-full" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
        </label>
        {err && <p className="text-danger">{err}</p>}
        <div className="flex gap-2 justify-end">
          <button type="button" className="btn" onClick={switchToDemo}>Use demo mode</button>
          <button className="btn btn-primary" disabled={busy || !pw}>{busy ? "Connecting…" : "Sign in"}</button>
        </div>
      </form>
    </Modal>
  );
}
