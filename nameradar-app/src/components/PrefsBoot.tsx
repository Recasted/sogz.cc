"use client";
import { useEffect } from "react";
import { getPrefs } from "@/lib/prefs";

/** Applies the saved theme / motion preference to <html> on load. */
export function PrefsBoot() {
  useEffect(() => { getPrefs(); }, []);
  return null;
}
