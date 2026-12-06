// API contract shared by the frontend and the backend.
import type { Category, ScoreBreakdown } from "./score";

export type AccountStatus = "pending" | "connected" | "expired" | "error";
export interface Account {
  id: string;
  label: string;
  username: string | null;
  uuid: string | null;
  status: AccountStatus;
  /** Owns Minecraft and is allowed to change name right now. null = unknown. */
  eligible: boolean | null;
  cooldownEndsAt: string | null;
  lastError: string | null;
  createdAt: string;
  demo?: boolean;
}

export type TargetStatus = "pending_approval" | "approved" | "paused" | "claimed" | "failed" | "removed";
export type Availability = "unknown" | "taken" | "unclaimed_public" | "available" | "not_allowed";
export type ClaimStatus = "none" | "scheduled" | "attempting" | "claimed" | "failed";

export interface Target {
  id: string;
  name: string;
  accountId: string | null;
  releaseAt: string | null;
  status: TargetStatus;
  availability: Availability;
  monitoring: "active" | "paused" | "idle";
  lastCheckedAt: string | null;
  latencyMs: number | null;
  claimStatus: ClaimStatus;
  note: string | null;
  createdAt: string;
  demo?: boolean;
}

export interface DiscoveryItem {
  name: string;
  score: number;
  breakdown: ScoreBreakdown;
  categories: Category[];
  availability: Availability;
  releaseAt: string | null;
  source: string;
  searches: number | null;
  checkedAt: string | null;
  demo?: boolean;
}

export interface DiscoveryQuery {
  q?: string;
  category?: Category | "";
  minLen?: number;
  maxLen?: number;
  minScore?: number;
  availability?: Availability | "";
  releaseWithinDays?: number | null;
}

export interface ClaimRecord {
  id: string;
  at: string;
  accountId: string | null;
  accountLabel: string;
  name: string;
  ok: boolean;
  latencyMs: number | null;
  httpStatus: number | null;
  message: string;
  /** Demo-mode dry runs. These are never successes. */
  dryRun?: boolean;
}

export type ActivityLevel = "info" | "warn" | "error" | "success";
export interface Activity {
  id: string;
  at: string;
  level: ActivityLevel;
  kind: string;
  message: string;
}

export interface Settings {
  msClientId: string;
  msClientIdFromEnv: boolean;
  msApproved: boolean;
  webhookConfigured: boolean;
  webhookPreview: string | null;
  monitorIntervalSec: number;
  discovery: { minScore: number; maxLength: number; categories: Category[]; scanBatch: number };
  rate: { requestsPerMinute: number; maxClaimAttempts: number; claimSpacingMs: number };
}
export const RATE_CEILING = { requestsPerMinute: 60, maxClaimAttempts: 10, minClaimSpacingMs: 500, minMonitorIntervalSec: 30 };

export interface Overview {
  accounts: number;
  eligible: number;
  activeTargets: number;
  upcoming: number;
  claimed: number;
  avgLatencyMs: number | null;
  monitor: { state: "running" | "stopped" | "demo"; lastTickAt: string | null; detail: string };
  activity: Activity[];
}

export type ServerEvent =
  | { type: "activity"; data: Activity }
  | { type: "target"; data: Target }
  | { type: "account"; data: Account }
  | { type: "claim"; data: ClaimRecord }
  | { type: "discovery"; data: DiscoveryItem }
  | { type: "monitor"; data: Overview["monitor"] };
