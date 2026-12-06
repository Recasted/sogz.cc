import type {
  Account, Activity, ClaimRecord, DiscoveryItem, DiscoveryQuery, Overview, ServerEvent, Settings, Target,
} from "../shared/types";

export type Mode = "demo" | "live";

export interface SettingsPatch {
  msClientId?: string;
  webhookUrl?: string | null; // write-only; null clears
  monitorIntervalSec?: number;
  discovery?: Partial<Settings["discovery"]>;
  rate?: Partial<Settings["rate"]>;
}

export interface Api {
  mode: Mode;
  overview(): Promise<Overview>;
  accounts: {
    list(): Promise<Account[]>;
    add(label: string): Promise<Account>;
    remove(id: string): Promise<void>;
    rename(id: string, label: string): Promise<Account>;
    /** Returns a Microsoft sign-in URL (live) or null when handled in place (demo). */
    connect(id: string): Promise<string | null>;
    refresh(id: string): Promise<Account>;
  };
  targets: {
    list(): Promise<Target[]>;
    add(input: { name: string; releaseAt?: string | null; accountId?: string | null; note?: string | null }): Promise<Target>;
    update(id: string, patch: { accountId?: string | null; releaseAt?: string | null; note?: string | null }): Promise<Target>;
    action(id: string, action: "approve" | "pause" | "resume" | "check"): Promise<Target>;
    remove(id: string): Promise<void>;
  };
  discovery: {
    search(q: DiscoveryQuery): Promise<DiscoveryItem[]>;
    scan(): Promise<{ queued: number }>;
    importList(text: string): Promise<{ added: number }>;
  };
  history(q: string): Promise<ClaimRecord[]>;
  activity(): Promise<Activity[]>;
  settings: {
    get(): Promise<Settings>;
    update(p: SettingsPatch): Promise<Settings>;
    testWebhook(): Promise<{ ok: boolean; status: number | null; message: string }>;
  };
  subscribe(cb: (e: ServerEvent) => void): () => void;
}
