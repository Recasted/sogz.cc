// AES-256-GCM for secrets at rest, scrypt for the admin passphrase.
import { createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

let key: Buffer | null = null;
export function initCrypto(secret: string) { key = createHash("sha256").update("nameradar:" + secret).digest(); }

export function encrypt(plain: string): string {
  if (!key) throw new Error("crypto not initialised");
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64"), c.getAuthTag().toString("base64"), data.toString("base64")].join(":");
}
export function decrypt(blob: string | null): string | null {
  if (!blob || !key) return null;
  const [v, iv, tag, data] = blob.split(":");
  if (v !== "v1") return null;
  try {
    const d = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64"));
    d.setAuthTag(Buffer.from(tag, "base64"));
    return Buffer.concat([d.update(Buffer.from(data, "base64")), d.final()]).toString("utf8");
  } catch { return null; }
}

export function hashPassword(pw: string): string {
  const salt = randomBytes(16);
  const h = scryptSync(pw, salt, 32, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString("base64")}$${h.toString("base64")}`;
}
export function verifyPassword(pw: string, stored: string): boolean {
  const [alg, salt, hash] = stored.split("$");
  if (alg !== "scrypt" || !salt || !hash) return false;
  const want = Buffer.from(hash, "base64");
  const got = scryptSync(pw, Buffer.from(salt, "base64"), want.length, { N: 16384, r: 8, p: 1 });
  return got.length === want.length && timingSafeEqual(got, want);
}
export const randomToken = (n = 32) => randomBytes(n).toString("base64url");
export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export const uid = () => randomBytes(9).toString("base64url");
