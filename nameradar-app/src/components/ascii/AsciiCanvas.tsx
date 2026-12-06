"use client";
import { useEffect, useRef, useState } from "react";
import { AsciiEngine, AsciiScene } from "./engine";
import { CELL_PX, reducedMotion, usePrefs } from "@/lib/prefs";

interface Props {
  build: () => AsciiScene;
  className?: string;
  /** character height multiplier vs. the quality setting */
  scale?: number;
  fallback?: string;
  label: string;
}

/** Mounts a live ASCII scene. Falls back to static text if WebGL is unavailable. */
export function AsciiCanvas({ build, className, scale = 1, fallback, label }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const engine = useRef<AsciiEngine | null>(null);
  const prefs = usePrefs();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!ref.current) return;
    try {
      const e = new AsciiEngine(ref.current, build(), { cell: Math.round(CELL_PX[prefs.quality] * scale), reduced: reducedMotion() });
      engine.current = e;
      e.start();
      return () => { e.dispose(); engine.current = null; };
    } catch (err) {
      console.warn("[NameRadar] ASCII renderer unavailable:", err);
      setFailed(true);
    }
    // the scene is built once per mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    engine.current?.setOptions({ cell: Math.round(CELL_PX[prefs.quality] * scale), reduced: reducedMotion() });
  }, [prefs.quality, prefs.motion, prefs.theme, scale]);

  if (failed) {
    return <pre aria-label={label} className={`${className ?? ""} text-accent-dim text-[10px] leading-none overflow-hidden`}>{fallback ?? ""}</pre>;
  }
  return <canvas ref={ref} role="img" aria-label={label} className={`ascii-canvas font-mono ${className ?? ""}`} />;
}
