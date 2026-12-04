"use client";

import { useEffect, useState } from "react";

/* =========================================================
   AlloyPress Tools app: settings shared by the app shell.
   Theme uses the site's own key ("alloypress-theme"), so the
   website and the app stay in sync. Everything else lives in
   one small JSON object under SETTINGS_KEY.
========================================================= */

export const APP_VERSION = "1.0.0";
export const THEME_KEY = "alloypress-theme";
export const SETTINGS_KEY = "ap-app-settings:v1";
/** Prefix every tool uses for its saved text/options (see app/tools/<slug>/*.tsx). */
export const TOOL_DATA_PREFIX = "ap-tool:";
const PREVIEW_KEY = "ap-app-preview";

export type ThemeMode = "light" | "dark" | "system";
export type AppSettings = {
  /** Ask before a tool's Clear button wipes the text */
  clearConfirm: boolean;
  /** Keep tool text + options between visits */
  remember: boolean;
};

export const DEFAULT_SETTINGS: AppSettings = { clearConfirm: false, remember: true };

/* ---------- App mode detection ---------- */

/**
 * Inline script for the tools layout. Runs before paint so the website chrome
 * never flashes inside the installed app. `?app=1` previews the app UI in a normal
 * browser tab (kept for the tab session), `?app=0` turns the preview off.
 */
export const APP_MODE_INIT = `(function(){try{var d=document.documentElement,q=new URLSearchParams(location.search),s=sessionStorage;if(q.get("app")==="0")s.removeItem("${PREVIEW_KEY}");if(q.get("app")==="1")s.setItem("${PREVIEW_KEY}","1");var on=matchMedia("(display-mode: standalone)").matches||matchMedia("(display-mode: window-controls-overlay)").matches||navigator.standalone===true||s.getItem("${PREVIEW_KEY}")==="1";if(on)d.setAttribute("data-ap-app","1")}catch(e){}})();`;

export function detectAppMode(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const q = new URLSearchParams(location.search);
    if (q.get("app") === "0") sessionStorage.removeItem(PREVIEW_KEY);
    if (q.get("app") === "1") sessionStorage.setItem(PREVIEW_KEY, "1");
    return (
      matchMedia("(display-mode: standalone)").matches ||
      matchMedia("(display-mode: window-controls-overlay)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true ||
      sessionStorage.getItem(PREVIEW_KEY) === "1"
    );
  } catch {
    return false;
  }
}

/* ---------- Settings store (tiny, no library) ---------- */

const listeners = new Set<() => void>();
let cache: AppSettings | null = null;

export function readSettings(): AppSettings {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    cache = { ...DEFAULT_SETTINGS, ...(raw ? JSON.parse(raw) : {}) };
  } catch {
    cache = { ...DEFAULT_SETTINGS };
  }
  return cache as AppSettings;
}

export function writeSettings(patch: Partial<AppSettings>) {
  cache = { ...readSettings(), ...patch };
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(cache));
  } catch {}
  listeners.forEach((l) => l());
}

export function resetSettings() {
  cache = { ...DEFAULT_SETTINGS };
  try {
    localStorage.removeItem(SETTINGS_KEY);
  } catch {}
  setTheme("system");
  listeners.forEach((l) => l());
}

export function useAppSettings(): AppSettings {
  const [s, setS] = useState<AppSettings>(DEFAULT_SETTINGS);
  useEffect(() => {
    const sync = () => setS(readSettings());
    sync();
    listeners.add(sync);
    return () => {
      listeners.delete(sync);
    };
  }, []);
  return s;
}

/* ---------- Theme ---------- */

export function readTheme(): ThemeMode {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === "light" || v === "dark" ? v : "system";
  } catch {
    return "system";
  }
}

export function resolvedTheme(mode: ThemeMode): "light" | "dark" {
  if (mode !== "system") return mode;
  return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

/** Status bar / title bar colour follows the theme, like a native app. */
export function syncThemeColor() {
  const dark = document.documentElement.getAttribute("data-theme") !== "light";
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", dark ? "#080d0a" : "#ffffff"));
}

export function setTheme(mode: ThemeMode) {
  try {
    if (mode === "system") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, mode);
  } catch {}
  document.documentElement.setAttribute("data-theme", resolvedTheme(mode));
  syncThemeColor();
  listeners.forEach((l) => l());
}

export function useThemeMode(): ThemeMode {
  const [mode, setMode] = useState<ThemeMode>("system");
  useEffect(() => {
    const sync = () => setMode(readTheme());
    sync();
    listeners.add(sync);
    return () => {
      listeners.delete(sync);
    };
  }, []);
  return mode;
}

/* ---------- Local tool data ---------- */

export function toolDataKeys(): string[] {
  const out: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(TOOL_DATA_PREFIX)) out.push(k);
    }
  } catch {}
  return out;
}

export function toolDataSize(): { tools: number; bytes: number } {
  const keys = toolDataKeys();
  let bytes = 0;
  try {
    keys.forEach((k) => (bytes += (k.length + (localStorage.getItem(k)?.length ?? 0)) * 2));
  } catch {}
  return { tools: keys.length, bytes };
}

export function clearToolData() {
  try {
    toolDataKeys().forEach((k) => localStorage.removeItem(k));
  } catch {}
}

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

/* ---------- Installed ("downloaded") tools ----------
   The app sidebar shows only the tools the user added. The tool the app was
   installed from is added on first launch; others come from "More tools". */

export const INSTALLED_TOOLS_KEY = "ap-app-tools:v1";
const toolListeners = new Set<() => void>();
let toolCache: string[] | null = null;

export function readInstalledTools(): string[] {
  if (toolCache) return toolCache;
  try {
    const raw = localStorage.getItem(INSTALLED_TOOLS_KEY);
    const list = raw ? JSON.parse(raw) : [];
    toolCache = Array.isArray(list) ? list.filter((s) => typeof s === "string") : [];
  } catch {
    toolCache = [];
  }
  return toolCache as string[];
}

function writeInstalledTools(list: string[]) {
  toolCache = list;
  try {
    localStorage.setItem(INSTALLED_TOOLS_KEY, JSON.stringify(list));
  } catch {}
  toolListeners.forEach((l) => l());
}

export function addInstalledTool(slug: string) {
  const list = readInstalledTools();
  if (!slug || list.includes(slug)) return;
  writeInstalledTools([...list, slug]);
}

/** First launch: the tool whose app was installed goes into the list. */
export function seedInstalledTool(slug: string) {
  let seen = false;
  try {
    seen = localStorage.getItem(INSTALLED_TOOLS_KEY) !== null;
  } catch {}
  const launched = new URLSearchParams(location.search).get("source") === "pwa";
  if (slug && (!seen || launched)) addInstalledTool(slug);
}

/** "Download": save the tool page for offline use, then add it to the list. */
export async function downloadTool(slug: string) {
  try {
    if ("caches" in window) {
      const name = (await caches.keys()).find((n) => n.startsWith("ap-tools-pages-")) ?? "ap-tools-pages-v1";
      const url = `/tools/${slug}`;
      const res = await fetch(url, { cache: "reload", signal: AbortSignal.timeout(8000) });
      if (res.ok) await (await caches.open(name)).put(url, res);
    }
  } catch {
    // Offline or cache blocked: still add it; the service worker caches it on first open.
  }
  addInstalledTool(slug);
}

export function useInstalledTools(): string[] {
  const [list, setList] = useState<string[]>([]);
  useEffect(() => {
    const sync = () => setList(readInstalledTools());
    sync();
    toolListeners.add(sync);
    return () => {
      toolListeners.delete(sync);
    };
  }, []);
  return list;
}