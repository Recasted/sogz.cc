"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { AsciiCanvas } from "@/components/ascii/AsciiCanvas";
import { cubeLogo, threeEyes, towerShaft } from "@/components/ascii/scenes";
import { DemoBadge, Logo } from "@/components/ui/bits";
import { scoreName, CATEGORY_LABEL, rarityTier } from "@/lib/shared/score";
import { COMMON_WORDS, MINECRAFT_TERMS, RECOGNIZABLE } from "@/lib/shared/words";

const FALLBACK = String.raw`
   _.-=*#%%#*=-._             _.-=*#%%#*=-._
 .=%@%*=:.   .:=*%@%=.     .=%@%*=:.   .:=*%@%=.
=@%=:  .-*%@@%*-.  :=%@= =@%=:  .-*%@@%*-.  :=%@=
 '=%@%*=:.'*@@*'.:=*%@%=' '=%@%*=:.'*@@*'.:=*%@%='
    '-=*#%%%##%%%#*=-'       '-=*#%%%##%%%#*=-'
       |   |                       |   |`;

const HERO_NAMES = ["ember", "Quill", "vex", "frost", "Orbit", "nova", "Kelp", "jade", "warden", "Lynx", "echo", "Rune", "sable", "tuff", "Axo", "pyre"];

type FeedRow = { id: number; name: string; score: number; cat: string; status: string };
const STATUSES = ["unclaimed · demo", "taken · demo", "dropping soon · demo", "watching · demo"];

function Section({ id, kicker, title, children }: { id?: string; kicker: string; title: string; children: React.ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <motion.section id={id} className="relative mx-auto max-w-[1180px] px-4 sm:px-6 py-20 scroll-mt-16"
      initial={reduce ? false : { opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-80px" }} transition={{ duration: 0.6, ease: [0.2, 0.7, 0.2, 1] }}>
      <div className="label mb-2"><span className="text-accent">//</span> {kicker}</div>
      <h2 className="text-[22px] sm:text-[26px] font-medium tracking-tight mb-8 max-w-[680px]">{title}</h2>
      {children}
    </motion.section>
  );
}

export default function Landing() {
  const [feed, setFeed] = useState<FeedRow[]>([]);
  const idRef = useRef(1);
  const reduce = useReducedMotion();

  const push = useCallback((name: string) => {
    const s = scoreName(name);
    setFeed((f) => [{ id: idRef.current++, name, score: s.score, cat: s.categories[0] ? CATEGORY_LABEL[s.categories[0]] : "Short", status: STATUSES[(name.length + idRef.current) % STATUSES.length] }, ...f].slice(0, 9));
  }, []);

  // keep the feed moving even when the radar is offscreen / reduced motion
  useEffect(() => {
    const pool = [...COMMON_WORDS.filter((w) => w.length <= 5), ...MINECRAFT_TERMS.filter((w) => w.length <= 6), ...RECOGNIZABLE];
    for (let i = 0; i < 6; i++) push(pool[(i * 37) % pool.length]);
    if (reduce) return;
    const t = setInterval(() => push(pool[Math.floor(Math.random() * pool.length)]), 2600);
    return () => clearInterval(t);
  }, [push, reduce]);

  const buildEyes = useCallback(() => threeEyes({ names: HERO_NAMES, onDetect: push }), [push]);
  const buildShaft = useCallback(() => towerShaft(), []);
  const buildCube = useCallback(() => cubeLogo(), []);

  return (
    <div className="relative min-h-dvh">
      {/* 3D ASCII tower shaft behind everything */}
      <div className="pointer-events-none fixed inset-0 -z-0 opacity-[.28] [mask-image:radial-gradient(ellipse_at_center,black_35%,transparent_85%)]" aria-hidden>
        <AsciiCanvas build={buildShaft} label="" className="absolute inset-0" scale={1.25} />
      </div>
      <div className="relative z-10">
      {/* ── nav ── */}
      <header className="sticky top-0 z-40 border-b border-line bg-ink/85 backdrop-blur-md">
        <nav className="mx-auto flex h-12 max-w-[1180px] items-center gap-6 px-4 sm:px-6">
          <Link href="/" aria-label="NameRadar home"><Logo /></Link>
          <div className="ml-auto hidden md:flex items-center gap-5 text-[12px]">
            <a href="#features" className="text-dim hover:text-fg">Features</a>
            <a href="#discovery" className="text-dim hover:text-fg">Live Discovery</a>
            <Link href="/dashboard/docs/" className="text-dim hover:text-fg">Documentation</Link>
          </div>
          <Link href="/dashboard/" className="btn btn-primary ml-auto md:ml-0">Launch Dashboard <span aria-hidden>→</span></Link>
        </nav>
      </header>

      {/* ── hero ── */}
      <section className="relative mx-auto grid max-w-[1180px] gap-6 px-4 sm:px-6 pt-14 pb-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-center lg:pt-20">
        <motion.div initial={reduce ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7 }}>
          <div className="mb-5 inline-flex items-center gap-2 border border-line px-2 py-1 text-[11px] text-dim">
            <span className="dot pulse" /> NAME RADAR // SOGZ SYSTEMS <span className="text-faint">v1.0</span>
          </div>
          <h1 className="text-[34px] leading-[1.08] sm:text-[44px] font-medium tracking-tight">
            Find the names<br />others <span className="text-accent glow">miss.</span><span className="cursor-blink" aria-hidden />
          </h1>
          <p className="mt-5 max-w-[480px] text-[14px] text-dim leading-relaxed">
            Discover rare Minecraft usernames, monitor upcoming releases and manage your collection from one powerful platform.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href="/dashboard/" className="btn btn-primary h-9 px-4">▶ Launch NameRadar</Link>
            <Link href="/dashboard/discovery/" className="btn h-9 px-4">Explore Discovery</Link>
          </div>
          <dl className="mt-10 grid max-w-[480px] grid-cols-3 border border-line text-[11px]">
            {[["Discover", "dictionary · 3-char · semi-OG"], ["Track", "countdowns · availability"], ["Claim", "approved targets only"]].map(([k, v]) => (
              <div key={k} className="border-r border-line last:border-r-0 px-3 py-2.5">
                <dt className="text-accent">{k}.</dt><dd className="mt-0.5 text-faint leading-snug">{v}</dd>
              </div>
            ))}
          </dl>
        </motion.div>

        <div className="relative aspect-[4/3] w-full border border-line bg-ink/70 backdrop-blur-[2px]">
          <div className="absolute left-2 top-1.5 z-10 label">the.eyes // live render</div>
          <div className="absolute right-2 top-1.5 z-10 label hidden sm:block">move cursor ↯ particles</div>
          <AsciiCanvas build={buildEyes} label="Three animated ASCII eyes that follow the cursor and spot usernames" fallback={FALLBACK} className="absolute inset-0" />
          <div className="absolute bottom-1.5 left-2 z-10 label">usernames shown are demo samples</div>
        </div>
      </section>

      {/* ── live discovery feed ── */}
      <Section id="discovery" kicker="Live discovery" title="A discovery feed that never stops scanning.">
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <div className="panel">
            <header className="flex items-center justify-between h-9 px-3 border-b border-line">
              <span className="label !text-dim flex items-center gap-2"><span className="dot pulse warn" /> discovery.feed</span>
              <DemoBadge />
            </header>
            <table className="tbl">
              <thead><tr><th>Username</th><th>Category</th><th className="text-right">Rarity</th><th className="hidden sm:table-cell">Status</th></tr></thead>
              <tbody>
                {feed.map((r, i) => (
                  <motion.tr key={r.id} initial={reduce ? false : { opacity: 0, backgroundColor: "rgba(255,51,68,.14)" }} animate={{ opacity: 1 - i * 0.07, backgroundColor: "rgba(0,0,0,0)" }} transition={{ duration: 0.9 }}>
                    <td className="text-fg">{i === 0 && <span className="text-accent mr-1">›</span>}{r.name}</td>
                    <td className="text-dim">{r.cat}</td>
                    <td className="text-right tabular-nums"><span className="text-accent">{r.score}</span><span className="text-faint"> /100 · {rarityTier(r.score)}</span></td>
                    <td className="hidden sm:table-cell text-warn">{r.status}</td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
            <p className="px-3 py-2 border-t border-line text-[11px] text-faint">
              This feed on the public page is a demonstration: names and statuses are generated in your browser.
              Real availability only appears in the dashboard once a backend is connected.
            </p>
          </div>
          <div className="panel p-4 text-[12px] text-dim leading-relaxed">
            <div className="label mb-3">rarity score · 0–100</div>
            <pre className="text-[11px] leading-[1.45] text-fg overflow-x-auto">{`length          ████████████░  up to 30
dictionary      █████████░░░░  22
word frequency  █████░░░░░░░░  up to 12
composition     █████░░░░░░░░  −8 … +21
recognizable    █████░░░░░░░░  up to 12
search interest ████░░░░░░░░░  up to 10*`}</pre>
            <p className="mt-3">A heuristic that estimates how sought-after a name looks. <span className="text-fg">It is not a valuation</span> and says nothing about what a name is worth.</p>
            <p className="mt-2 text-faint">* only where a permitted source supplies search counts.</p>
          </div>
        </div>
      </Section>

      {/* ── features ── */}
      <Section id="features" kicker="Features" title="Everything between spotting a name and owning it.">
        <div className="grid gap-px bg-line border border-line sm:grid-cols-2 lg:grid-cols-3">
          {[
            ["01", "Discovery engine", "Scores dictionary words, clean 3-chars, semi-OGs, Minecraft terms and recognizable names. Filter by category, length, rarity and release date."],
            ["02", "Release monitoring", "Live countdowns for upcoming releases, scheduled availability checks and request latency, inside the rate limits you set."],
            ["03", "Multi-account", "Connect as many accounts as you own through Microsoft sign-in. See eligibility and name-change cooldowns at a glance."],
            ["04", "Approval first", "Discovered names never become claim targets on their own. Only targets you approve, on accounts you authorized, are ever attempted."],
            ["05", "Discord alerts", "A green ▄︻芫═───💥 SNIPED! embed with the name, account, latency and NameMC link after a confirmed claim."],
            ["06", "Terminal UI", "Ctrl+K command palette, keyboard navigation, a live ASCII radar and reduced-motion support."],
          ].map(([n, t, d]) => (
            <div key={n} className="group bg-ink-2 p-5 transition-colors hover:bg-ink-3">
              <div className="flex items-center justify-between"><span className="text-accent text-[11px]">{n}</span><span className="text-faint group-hover:text-accent transition-colors">+</span></div>
              <h3 className="mt-6 text-[14px] text-fg">{t}</h3>
              <p className="mt-2 text-[12px] text-dim leading-relaxed">{d}</p>
            </div>
          ))}
        </div>
      </Section>

      {/* ── how it works + cube ── */}
      <Section id="how" kicker="How it works" title="Four steps. You stay in control of every claim.">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,.9fr)] lg:items-center">
          <ol className="border border-line">
            {[
              ["CONNECT", "Sign in each Minecraft account with Microsoft. NameRadar never sees your password; it stores encrypted session tokens on your own server."],
              ["DISCOVER", "The discovery service checks candidate names against Mojang's public profile lookup and scores them."],
              ["APPROVE", "Pick a name, assign an account, set the expected release time and approve it. Nothing runs without that approval."],
              ["CLAIM", "At release time the scheduler makes a small, rate-limited number of name-change requests. Success triggers your Discord alert."],
            ].map(([k, d], i) => (
              <li key={k} className="flex gap-4 border-b border-line last:border-b-0 p-4">
                <span className="text-accent tabular-nums">[{i + 1}]</span>
                <div><div className="text-[12px] tracking-[.16em] text-fg">{k}</div><p className="mt-1 text-[12px] text-dim leading-relaxed">{d}</p></div>
              </li>
            ))}
          </ol>
          <div className="relative aspect-square w-full max-w-[460px] justify-self-center border border-line bg-ink/60">
            <div className="absolute left-2 top-1.5 z-10 label">object.morph // cube → logo</div>
            <AsciiCanvas build={buildCube} label="ASCII cube that turns into the NameRadar logo" className="absolute inset-0" scale={0.9} fallback={"  +------+\n /      /|\n+------+ |\n|  NR  | +\n|      |/\n+------+"} />
          </div>
        </div>
      </Section>

      {/* ── CTA ── */}
      <section className="mx-auto max-w-[1180px] px-4 sm:px-6 pb-20">
        <div className="panel flex flex-col items-start gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="label mb-1">ready</div>
            <p className="text-[15px]">Try the dashboard now in demo mode, no sign-in needed.</p>
            <p className="text-[12px] text-faint mt-1">Real monitoring and claims need your own backend and an approved Microsoft app. <Link className="text-accent underline underline-offset-2" href="/dashboard/docs/">Read the setup</Link>.</p>
          </div>
          <Link href="/dashboard/" className="btn btn-primary h-9 px-4">▶ Launch NameRadar</Link>
        </div>
      </section>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-[1180px] flex-wrap items-center gap-4 px-4 sm:px-6 py-6 text-[11px] text-faint">
          <Logo />
          <span>Discover. Track. Claim.</span>
          <span className="ml-auto">Not affiliated with Mojang, Microsoft or NameMC. <a className="hover:text-fg" href="https://sogz.cc/">sogz.cc</a></span>
        </div>
      </footer>
      </div>
    </div>
  );
}
