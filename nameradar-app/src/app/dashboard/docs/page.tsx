"use client";
import { ExtLink, Panel } from "@/components/ui/bits";

const Code = ({ children }: { children: string }) => <pre className="my-2 overflow-x-auto border border-line bg-ink px-3 py-2 text-[11.5px] text-fg leading-relaxed">{children}</pre>;
const H = ({ id, children }: { id: string; children: React.ReactNode }) => <h2 id={id} className="scroll-mt-16 mt-8 mb-2 text-[14px] text-fg"><span className="text-accent">#</span> {children}</h2>;

const TOC = [["modes", "Demo vs live"], ["setup", "Run your own backend"], ["microsoft", "Microsoft app & Mojang approval"], ["accounts", "Accounts"], ["targets", "Targets & claiming"], ["discovery", "Discovery & rarity"], ["discord", "Discord alerts"], ["limits", "Limits & rules"], ["keys", "Keyboard"]];

export default function Docs() {
  return (
    <div className="grid gap-4 lg:grid-cols-[200px_minmax(0,1fr)] max-w-[1100px]">
      <nav className="hidden lg:block sticky top-16 self-start text-[12px]">
        <div className="label mb-2">contents</div>
        {TOC.map(([id, t]) => <a key={id} href={`#${id}`} className="block py-0.5 text-dim hover:text-accent">{t}</a>)}
      </nav>
      <Panel bodyClass="px-5 py-4 text-[12.5px] text-dim leading-relaxed">
        <h1 className="text-[18px] text-fg">NameRadar documentation</h1>
        <p className="mt-1">Discover. Track. Claim. — Minecraft username discovery, monitoring and claiming by Sogz.</p>

        <H id="modes">Demo vs live</H>
        <p><span className="text-warn">Demo mode</span> runs entirely in your browser with sample data. It makes no requests to Microsoft, Mojang, NameMC or Discord, availability shows as “unknown”, and claims are recorded only as <em>dry runs</em>. Demo mode can never report a successful claim.</p>
        <p className="mt-2"><span className="text-accent">Live mode</span> starts when you connect your own NameRadar backend in Settings → Backend connection and sign in with the admin passphrase. All monitoring data then comes from real requests.</p>

        <H id="setup">Run your own backend</H>
        <p>The public site (sogz.cc/nameradar) is a static frontend. Real monitoring and claiming need the Node backend in <span className="text-fg">server/</span>, running on a machine you control (a VPS, a home server, or your PC).</p>
        <Code>{`# Node 22.13 or newer
cd nameradar-app/server
npm install
cp .env.example .env        # then fill it in (see below)
npm run hash-password       # prints ADMIN_PASSWORD_HASH for .env
npm start                   # listens on PORT (default 8787)`}</Code>
        <p>Required <span className="text-fg">.env</span> values: <span className="text-fg">NAMERADAR_SECRET</span> (32+ random characters; encrypts tokens and the webhook), <span className="text-fg">ADMIN_PASSWORD_HASH</span>, <span className="text-fg">PUBLIC_URL</span> (the backend's own URL), <span className="text-fg">DASHBOARD_URL</span> (where the dashboard lives) and <span className="text-fg">CORS_ORIGINS</span>. Then open the dashboard → Settings → enter the backend URL → Connect.</p>
        <p className="mt-2">Use HTTPS for any backend reachable from the internet (for example behind Caddy or nginx). A browser page on https://sogz.cc can only call an https backend, or http://localhost.</p>

        <H id="microsoft">Microsoft app & Mojang approval</H>
        <ol className="list-decimal pl-5 space-y-1">
          <li>Create an app registration in the <ExtLink href="https://portal.azure.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade">Azure portal</ExtLink>. Supported accounts: <span className="text-fg">Personal Microsoft accounts</span>.</li>
          <li>Add a <span className="text-fg">Web</span> redirect URI: <span className="text-fg">{"{PUBLIC_URL}"}/auth/microsoft/callback</span>, and create a client secret.</li>
          <li>Put the IDs in the server's .env as <span className="text-fg">MS_CLIENT_ID</span> and <span className="text-fg">MS_CLIENT_SECRET</span>.</li>
          <li><span className="text-warn">Required:</span> new Azure apps cannot use the Minecraft services API until Mojang approves them. Apply through Mojang/Microsoft's app review form (see <ExtLink href="https://aka.ms/mce-reviewappid">aka.ms/mce-reviewappid</ExtLink>). Until then sign-in stops at the Minecraft step with a clear error, and accounts stay “error”. Set <span className="text-fg">MS_APP_APPROVED=true</span> once approved.</li>
        </ol>
        <p className="mt-2">Sign-in runs on Microsoft's own page. NameRadar never asks for your Microsoft password; the server stores only encrypted refresh and access tokens.</p>

        <H id="accounts">Accounts</H>
        <p>Add as many accounts as you own. Each shows its current Minecraft username, whether it can change name now (eligibility), and the remaining name-change cooldown. Expired sessions show <span className="text-warn">expired</span>; press Reconnect to sign in again. Rename labels by clicking them.</p>

        <H id="targets">Targets & claiming</H>
        <ul className="list-disc pl-5 space-y-1">
          <li>New targets start as <span className="text-warn">needs approval</span>. Discovery results never become approved targets by themselves.</li>
          <li>Approve requires an assigned account. Changing the account later removes the approval.</li>
          <li>With a release time: the scheduler refreshes the account session a few minutes before, then at the release time sends at most <em>N</em> name-change requests (Settings → claim attempts), spaced by your spacing value, and stops on the first success or a definitive refusal.</li>
          <li>Without a release time: the monitor checks availability every interval and attempts once Mojang reports the name as available.</li>
          <li>Every attempt, success or failure, is written to Claim History with latency and Mojang's HTTP status.</li>
        </ul>

        <H id="discovery">Discovery & rarity</H>
        <p>The discovery service builds candidates from built-in word lists (dictionary words with frequency rank, Minecraft terms, recognizable names), clean 3-character combinations and names you import. It checks them in batches with Mojang's public bulk profile lookup, which tells whether a name is currently used by a profile. “Not in use” does not guarantee a name is claimable; Mojang's authenticated availability check (used for your targets) is the final word.</p>
        <p className="mt-2"><span className="text-fg">NameMC</span> has no public API and its terms do not allow automated scraping, so the NameMC adapter is included but disabled. NameRadar links to NameMC profiles and you can import drop lists you collected yourself (name, optional release time). If NameMC offers an API you are permitted to use, implement it in <span className="text-fg">server/src/services/sources/namemc.ts</span>.</p>
        <p className="mt-2">The rarity score (0–100) adds: length (up to 30), dictionary word (22), word frequency (up to 12), character composition (−8 to +21), recognizability (up to 12) and search interest (up to 10, only when a permitted source supplies it). It estimates how sought-after a name looks. It is not a valuation.</p>

        <H id="discord">Discord alerts</H>
        <p>Paste a webhook URL in Settings. It is encrypted on the server and never returned to the browser. After a claim that Mojang confirms (HTTP 200), NameRadar posts a green embed titled <span className="text-fg">▄︻芫═───💥 SNIPED!</span> with the username, account label, measured latency, timestamp, status and a NameMC link. The test button sends a separate, clearly labelled test embed.</p>

        <H id="limits">Limits & rules</H>
        <ul className="list-disc pl-5 space-y-1">
          <li>All Mojang requests share one rate budget (default 20/min, ceiling 60/min). On HTTP 429 NameRadar backs off.</li>
          <li>Claim attempts per release: default 3, ceiling 10; spacing at least 500 ms. Monitoring interval at least 30 s.</li>
          <li>Only accounts you signed in yourself, only approved targets. No authentication step is bypassed.</li>
          <li>Follow the Minecraft EULA and Mojang's usage guidelines. NameRadar is not affiliated with Mojang, Microsoft or NameMC.</li>
        </ul>

        <H id="keys">Keyboard</H>
        <Code>{`Ctrl/⌘ + K   command palette
g o / g a / g t / g d / g h / g s / g ?   jump to a page
[            collapse / expand the sidebar
Esc          close dialogs`}</Code>
      </Panel>
    </div>
  );
}
