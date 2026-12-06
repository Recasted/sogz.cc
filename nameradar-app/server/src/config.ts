// Environment configuration. Secrets live only in the server environment.
import { resolve } from "node:path";

const req = (k: string) => {
  const v = process.env[k];
  if (!v) throw new Error(`Missing required environment variable ${k}. See server/.env.example.`);
  return v;
};

export const config = {
  port: Number(process.env.PORT || 8787),
  publicUrl: (process.env.PUBLIC_URL || "http://localhost:8787").replace(/\/$/, ""),
  dashboardUrl: (process.env.DASHBOARD_URL || "http://localhost:3000/dashboard").replace(/\/$/, ""),
  corsOrigins: (process.env.CORS_ORIGINS || "http://localhost:3000").split(",").map((s) => s.trim()).filter(Boolean),
  secret: req("NAMERADAR_SECRET"),
  adminPasswordHash: req("ADMIN_PASSWORD_HASH"),
  dbPath: resolve(process.env.DATABASE_PATH || "./data/nameradar.db"),
  msClientId: process.env.MS_CLIENT_ID || "",
  msClientSecret: process.env.MS_CLIENT_SECRET || "",
  msApproved: process.env.MS_APP_APPROVED === "true",
  discordWebhookEnv: process.env.DISCORD_WEBHOOK_URL || "",
  version: "1.0.0",
};
if (config.secret.length < 32) throw new Error("NAMERADAR_SECRET must be at least 32 characters.");
