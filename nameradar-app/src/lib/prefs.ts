"use client";
// Per-browser UI preferences (animation quality, motion, theme). Not synced to the server.
import { useSyncExternalStore } from "react";

export type Quality = "low" | "medium" | "high";
export type Motion = "system" | "reduced" | "full";
export type Theme = "crimson" | "phosphor" | "amber" | "ice" | "mono";
export interface Prefs { quality: Quality; motion: Motion; theme: Theme; sidebarCollapsed: boolean; apiUrl: string }

const KEY = "nameradar.prefs.v2"; // v2: crimson became the default theme
const DEFAULTS: Prefs = { quality: "medium", motion: "system", theme: "crimson", sidebarCollapsed: false, apiUrl: process.env.NEXT_PUBLIC_API_URL || "" };

let current: Prefs = DEFAULTS;
let loaded = false;
const subs = new Set<() => void>();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try { current = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch {}
  apply();
}
function apply() {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.theme = current.theme;
  document.documentElement.dataset.motion = reducedMotion() ? "reduced" : "full";
}
export function getPrefs(): Prefs { load(); return current; }
export function setPrefs(patch: Partial<Prefs>) {
  load();
  current = { ...current, ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(current)); } catch {}
  apply();
  subs.forEach((f) => f());
}
export function reducedMotion(): boolean {
  if (current.motion === "reduced") return true;
  if (current.motion === "full") return false;
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
export function usePrefs(): Prefs {
  return useSyncExternalStore(
    (f) => { subs.add(f); return () => subs.delete(f); },
    getPrefs,
    () => DEFAULTS,
  );
}
export const CELL_PX: Record<Quality, number> = { low: 14, medium: 11, high: 8 };
