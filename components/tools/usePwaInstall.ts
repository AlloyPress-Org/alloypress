"use client";

import { useCallback, useSyncExternalStore } from "react";

import { trackToolEvent } from "@/lib/tools/track";

type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

/* Capture the browser's install event as early as possible (before React mounts). */
let deferred: InstallEvent | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as InstallEvent;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    emit();
    // Which tool page the app was installed from (/tools/<slug>), else the hub
    const m = location.pathname.match(/^\/tools\/([a-z0-9-]+)/);
    trackToolEvent(m ? m[1] : "tools-hub", "pwa", "install");
  });
}

function isStandalone() {
  return (
    ["standalone", "minimal-ui", "window-controls-overlay", "fullscreen"].some(
      (m) => window.matchMedia(`(display-mode: ${m})`).matches,
    ) || (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIos() {
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) || (ua.includes("Mac") && navigator.maxTouchPoints > 1);
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  const mq = window.matchMedia("(display-mode: standalone)");
  mq.addEventListener("change", onChange);
  return () => {
    listeners.delete(onChange);
    mq.removeEventListener("change", onChange);
  };
}

/**
 * show : true only when this app can really be installed right now.
 *        Chrome/Edge/Android: the browser fired its install event (it never does once the app is installed).
 *        iPhone/iPad Safari: not running from the home screen (Safari has no install event).
 *        Inside the installed app: always false.
 * ios  : iPhone/iPad (show "Share > Add to Home Screen" help)
 * install() : opens the browser's install dialog; returns "manual" when it can't (show help instead)
 */
export function usePwaInstall() {
  const show = useSyncExternalStore(
    subscribe,
    () => !isStandalone() && (deferred !== null || isIos()),
    () => false,
  );
  const ios = useSyncExternalStore(subscribe, isIos, () => false);

  const install = useCallback(async (): Promise<"accepted" | "dismissed" | "manual"> => {
    const evt = deferred;
    if (!evt) return "manual";
    await evt.prompt();
    const { outcome } = await evt.userChoice;
    deferred = null;
    emit();
    return outcome;
  }, []);

  return { show, ios, install };
}