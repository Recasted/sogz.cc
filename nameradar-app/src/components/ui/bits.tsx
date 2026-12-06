"use client";
import { useEffect, useState } from "react";
import Link from "next/link";

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2 select-none">
      <svg width="18" height="18" viewBox="0 0 32 32" aria-hidden>
        <circle cx="16" cy="16" r="12" fill="none" stroke="var(--accent)" strokeWidth="1.6" opacity=".9" />
        <circle cx="16" cy="16" r="6.5" fill="none" stroke="var(--accent)" strokeWidth="1" opacity=".45" />
        <path d="M16 16 L26 9.5" stroke="var(--accent)" strokeWidth="1.8" className="origin-center" />
        <circle cx="16" cy="16" r="1.8" fill="var(--accent)" />
      </svg>
      <span className="text-[13px] font-semibold tracking-[.18em] uppercase">
        Name<span className="text-accent glow">Radar</span>
      </span>
      {!compact && <span className="text-[10px] tracking-[.2em] uppercase text-faint">by Sogz</span>}
    </span>
  );
}

export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}

export function Countdown({ to }: { to: string | null }) {
  const now = useNow(1000);
  if (!to) return <span className="text-faint">—</span>;
  let d = Math.round((Date.parse(to) - now) / 1000);
  if (d <= 0) return <span className="text-warn">released</span>;
  const days = Math.floor(d / 86400); d %= 86400;
  const h = Math.floor(d / 3600); d %= 3600;
  const m = Math.floor(d / 60); const s = d % 60;
  const p = (n: number) => String(n).padStart(2, "0");
  return <span className="tabular-nums text-accent">{days > 0 && `${days}d `}{p(h)}:{p(m)}:{p(s)}</span>;
}

export function ago(iso: string | null, now = Date.now()) {
  if (!iso) return "never";
  const s = Math.round((now - Date.parse(iso)) / 1000);
  if (s < 5) return "just now";
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}
export const fmtTime = (iso: string | null) => (iso ? new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "medium" }) : "—");

export function Panel({ title, right, children, className = "", bodyClass = "" }: { title?: React.ReactNode; right?: React.ReactNode; children: React.ReactNode; className?: string; bodyClass?: string }) {
  return (
    <section className={`panel ${className}`}>
      {(title || right) && (
        <header className="flex items-center justify-between gap-3 h-9 px-3 border-b border-line">
          <h2 className="label !text-dim">{title}</h2>
          <div className="flex items-center gap-2">{right}</div>
        </header>
      )}
      <div className={bodyClass}>{children}</div>
    </section>
  );
}

export function Stat({ label, value, hint, tone }: { label: string; value: React.ReactNode; hint?: React.ReactNode; tone?: "ok" | "warn" | "err" }) {
  const c = tone === "ok" ? "text-accent glow" : tone === "warn" ? "text-warn" : tone === "err" ? "text-danger" : "text-fg";
  return (
    <div className="panel px-3 py-3 min-w-0">
      <div className="label truncate">{label}</div>
      <div className={`mt-1 text-2xl font-medium tabular-nums ${c}`}>{value}</div>
      {hint && <div className="mt-0.5 text-[11px] text-faint truncate">{hint}</div>}
    </div>
  );
}

export function DemoBadge({ className = "" }: { className?: string }) {
  return <span className={`tag demo ${className}`} title="Sample data generated in your browser. Not real monitoring data.">▲ demo data</span>;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="px-4 py-10 text-center text-faint text-[12px]"><pre className="text-accent-dim mb-2 leading-none">{"  .-.\n ( · )\n  '-'"}</pre>{children}</div>;
}

export function ExtLink({ href, children }: { href: string; children: React.ReactNode }) {
  return <a href={href} target="_blank" rel="noreferrer noopener" className="text-accent underline decoration-accent-dim underline-offset-2 hover:decoration-accent">{children}</a>;
}

export function NavLink({ href, children, className = "" }: { href: string; children: React.ReactNode; className?: string }) {
  return <Link href={href} className={`text-dim hover:text-fg transition-colors ${className}`}>{children}</Link>;
}

export function Modal({ open, onClose, title, children, width = 460 }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; width?: number }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal aria-label={title} className="panel w-full bg-ink-2 shadow-[0_0_60px_-20px_rgba(var(--accent-rgb),.4)]" style={{ maxWidth: width }}>
        <header className="flex items-center justify-between h-9 px-3 border-b border-line">
          <h2 className="label !text-dim">{title}</h2>
          <button className="text-faint hover:text-fg" onClick={onClose} aria-label="Close">[esc]</button>
        </header>
        <div className="p-4">{children}</div>
      </div>
    </div>
  );
}
