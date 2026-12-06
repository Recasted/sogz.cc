// Minecraft authentication service (separate from discovery).
// Microsoft OAuth 2.0 authorization code + PKCE → Xbox Live → XSTS → Minecraft.
// The user signs in on Microsoft's own page; NameRadar never sees a password.
// Requires an Azure app that Mojang has approved for the Minecraft services API.
import { createHash } from "node:crypto";
import { config } from "../config";
import { randomToken } from "../crypto";
import { msClientId } from "./settings";

const AUTHORIZE = "https://login.microsoftonline.com/consumers/oauth2/v2.0/authorize";
const TOKEN = "https://login.microsoftonline.com/consumers/oauth2/v2.0/token";
const SCOPE = "XboxLive.signin offline_access";
export const redirectUri = () => `${config.publicUrl}/auth/microsoft/callback`;

export class AuthError extends Error { constructor(msg: string, public step: string) { super(msg); } }

export function buildAuthorizeUrl(state: string) {
  const clientId = msClientId();
  if (!clientId) throw new AuthError("No Microsoft client ID configured. Set MS_CLIENT_ID (see Documentation).", "config");
  const verifier = randomToken(48);
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const u = new URL(AUTHORIZE);
  u.search = new URLSearchParams({
    client_id: clientId, response_type: "code", redirect_uri: redirectUri(), response_mode: "query",
    scope: SCOPE, state, code_challenge: challenge, code_challenge_method: "S256", prompt: "select_account",
  }).toString();
  return { url: u.toString(), verifier };
}

async function msToken(params: Record<string, string>) {
  const body = new URLSearchParams({ client_id: msClientId(), scope: SCOPE, ...params });
  if (config.msClientSecret) body.set("client_secret", config.msClientSecret);
  const r = await fetch(TOKEN, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body, signal: AbortSignal.timeout(15000) });
  const j = (await r.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; error?: string; error_description?: string };
  if (!r.ok || !j.access_token) {
    const expired = j.error === "invalid_grant";
    throw new AuthError(expired ? "Microsoft session expired. Reconnect the account." : `Microsoft sign-in failed: ${j.error_description?.split("\r\n")[0] || j.error || r.status}`, expired ? "expired" : "microsoft");
  }
  return { access: j.access_token, refresh: j.refresh_token ?? params.refresh_token };
}
export const exchangeCode = (code: string, verifier: string) => msToken({ grant_type: "authorization_code", code, redirect_uri: redirectUri(), code_verifier: verifier });
export const refreshMs = (refresh: string) => msToken({ grant_type: "refresh_token", refresh_token: refresh });

const XERR: Record<number, string> = {
  2148916233: "This Microsoft account has no Xbox profile. Sign in at minecraft.net once, then retry.",
  2148916235: "Xbox Live is not available in this account's country.",
  2148916236: "This account needs adult verification on xbox.com.",
  2148916237: "This account needs adult verification on xbox.com.",
  2148916238: "This is a child account; it must be added to a Microsoft family by an adult.",
};

async function postJson<T>(url: string, body: unknown, step: string): Promise<T> {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json", accept: "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
  const j = (await r.json().catch(() => ({}))) as T & { XErr?: number; errorMessage?: string; error?: string };
  if (!r.ok) {
    if (j.XErr && XERR[j.XErr]) throw new AuthError(XERR[j.XErr], step);
    if (step === "minecraft" && (r.status === 403 || r.status === 401))
      throw new AuthError("Minecraft rejected this app (HTTP " + r.status + "). The Azure client ID must be approved by Mojang for the Minecraft API. See Documentation → Microsoft app.", step);
    throw new AuthError(`${step} step failed (HTTP ${r.status}${j.errorMessage ? `: ${j.errorMessage}` : ""})`, step);
  }
  return j;
}

/** Microsoft access token → Minecraft access token (valid ~24h). */
export async function minecraftLogin(msAccess: string) {
  const xbl = await postJson<{ Token: string; DisplayClaims: { xui: { uhs: string }[] } }>("https://user.auth.xboxlive.com/user/authenticate", {
    Properties: { AuthMethod: "RPS", SiteName: "user.auth.xboxlive.com", RpsTicket: `d=${msAccess}` }, RelyingParty: "http://auth.xboxlive.com", TokenType: "JWT",
  }, "xbox");
  const xsts = await postJson<{ Token: string; DisplayClaims: { xui: { uhs: string }[] } }>("https://xsts.auth.xboxlive.com/xsts/authorize", {
    Properties: { SandboxId: "RETAIL", UserTokens: [xbl.Token] }, RelyingParty: "rp://api.minecraftservices.com/", TokenType: "JWT",
  }, "xsts");
  const uhs = xsts.DisplayClaims.xui[0].uhs;
  const mc = await postJson<{ access_token: string; expires_in: number }>("https://api.minecraftservices.com/authentication/login_with_xbox", { identityToken: `XBL3.0 x=${uhs};${xsts.Token}` }, "minecraft");
  return { token: mc.access_token, expiresAt: new Date(Date.now() + (mc.expires_in - 120) * 1000).toISOString() };
}
