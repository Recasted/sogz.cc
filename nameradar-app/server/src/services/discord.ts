// Discord notification service. The webhook URL is read server-side only.
import { webhookUrl } from "./settings";

const GREEN = 0x3dff8f;
const FOOTER = { text: "NameRadar by Sogz · Discover. Track. Claim." };

async function post(payload: unknown) {
  const url = webhookUrl();
  if (!url) return { ok: false, status: null as number | null, message: "No Discord webhook configured." };
  try {
    const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload), signal: AbortSignal.timeout(10000) });
    return { ok: r.ok, status: r.status, message: r.ok ? "Discord accepted the message." : `Discord answered HTTP ${r.status}.` };
  } catch (e) {
    return { ok: false, status: null, message: `Could not reach Discord: ${(e as Error).message}` };
  }
}

/** Only called after Mojang confirmed the name change (HTTP 200). */
export function sendSniped(p: { name: string; accountLabel: string; latencyMs: number; at: string }) {
  const profile = `https://namemc.com/profile/${encodeURIComponent(p.name)}`;
  return post({
    username: "NameRadar",
    embeds: [{
      title: "▄︻芫═───💥 SNIPED!",
      url: profile,
      color: GREEN,
      description: `**[${p.name}](${profile})** is yours.`,
      fields: [
        { name: "Username", value: `[${p.name}](${profile})`, inline: true },
        { name: "Account", value: p.accountLabel, inline: true },
        { name: "Latency", value: `${p.latencyMs} ms`, inline: true },
        { name: "Claimed at", value: `<t:${Math.floor(Date.parse(p.at) / 1000)}:F>`, inline: true },
        { name: "Status", value: "✅ Success (confirmed by Mojang)", inline: true },
        { name: "NameMC", value: `[View profile](${profile})`, inline: true },
      ],
      footer: FOOTER,
      timestamp: p.at,
    }],
  });
}

export function sendTest() {
  return post({
    username: "NameRadar",
    embeds: [{ title: "NameRadar · test notification", color: GREEN, description: "Your webhook works. This is a test, not a claim.", footer: FOOTER, timestamp: new Date().toISOString() }],
  });
}
