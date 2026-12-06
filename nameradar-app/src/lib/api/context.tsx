"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Api } from "./types";
import type { ServerEvent } from "../shared/types";
import { createDemoApi } from "./demo";
import { createHttpApi, getToken, setToken } from "./http";
import { setPrefs, usePrefs } from "../prefs";

interface Ctx {
  api: Api;
  /** bumps whenever server data may have changed; views refetch on change */
  rev: number;
  refresh: () => void;
  liveConfigured: boolean;
  needsLogin: boolean;
  setNeedsLogin: (v: boolean) => void;
  switchToDemo: () => void;
  connected: () => void;
  toast: (msg: string, tone?: "ok" | "err" | "info") => void;
  toasts: { id: number; msg: string; tone: string }[];
}
const C = createContext<Ctx | null>(null);

let demoSingleton: Api | null = null;

export function ApiProvider({ children }: { children: React.ReactNode }) {
  const prefs = usePrefs();
  const [needsLogin, setNeedsLogin] = useState(false);
  const [authed, setAuthed] = useState(false);
  const [rev, setRev] = useState(0);
  const [toasts, setToasts] = useState<Ctx["toasts"]>([]);
  const nextId = useRef(1);
  const refresh = useCallback(() => setRev((r) => r + 1), []);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  useEffect(() => { setAuthed(!!getToken()); }, [prefs.apiUrl]);
  useEffect(() => { if (prefs.apiUrl && !getToken()) setNeedsLogin(true); }, [prefs.apiUrl]);

  const api = useMemo<Api>(() => {
    if (prefs.apiUrl && authed) return createHttpApi(prefs.apiUrl, () => { setAuthed(false); setNeedsLogin(true); });
    if (!mounted) return null as unknown as Api; // render nothing until hydrated (static export)
    return (demoSingleton ??= createDemoApi());
  }, [prefs.apiUrl, authed, mounted]);

  useEffect(() => {
    if (!api) return;
    let t: ReturnType<typeof setTimeout> | null = null;
    const off = api.subscribe((_e: ServerEvent) => { if (!t) t = setTimeout(() => { t = null; refresh(); }, 250); });
    const poll = setInterval(refresh, api.mode === "live" ? 15000 : 5000);
    return () => { off(); clearInterval(poll); if (t) clearTimeout(t); };
  }, [api, refresh]);

  const toast = useCallback((msg: string, tone: "ok" | "err" | "info" = "info") => {
    const id = nextId.current++;
    setToasts((x) => [...x, { id, msg, tone }]);
    setTimeout(() => setToasts((x) => x.filter((y) => y.id !== id)), 4200);
  }, []);

  const value: Ctx = {
    api, rev, refresh, toasts, toast,
    liveConfigured: !!prefs.apiUrl,
    needsLogin, setNeedsLogin,
    switchToDemo: () => { setToken(null); setPrefs({ apiUrl: "" }); setAuthed(false); setNeedsLogin(false); },
    connected: () => { setAuthed(true); setNeedsLogin(false); refresh(); },
  };
  if (!api) return null;
  return <C.Provider value={value}>{children}</C.Provider>;
}

export function useApi() {
  const c = useContext(C);
  if (!c) throw new Error("useApi outside ApiProvider");
  return c;
}

/** Fetch helper that re-runs whenever the provider's revision changes. */
export function useData<T>(fn: (api: Api) => Promise<T>, deps: unknown[] = []): { data: T | null; error: string | null; loading: boolean } {
  const { api, rev } = useApi();
  const [state, setState] = useState<{ data: T | null; error: string | null; loading: boolean }>({ data: null, error: null, loading: true });
  useEffect(() => {
    let live = true;
    fn(api).then((data) => live && setState({ data, error: null, loading: false }))
      .catch((e: Error) => live && setState((s) => ({ data: s.data, error: e.message, loading: false })));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, rev, ...deps]);
  return state;
}
