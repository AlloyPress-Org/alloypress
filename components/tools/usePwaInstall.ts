"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

/* Capture the browser's install event as early as possible (before React mounts). */
let deferred: InstallEvent | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function appId() {
  return location.pathname.split("/").filter(Boolean)[1] || "hub";
}
function readFlag() {
  try {
    return localStorage.getItem(`ap-pwa-installed:${appId()}`) === "1";
  } catch {
    return false;
  }
}
function setFlag(on: boolean) {
  try {
    const key = `ap-pwa-installed:${appId()}`;
    if (on) localStorage.setItem(key, "1");
    else localStorage.removeItem(key);
  } catch {}
}

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as InstallEvent;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    setFlag(true);
    emit();
  });
}

/**
 * Shared install logic for the "Add shortcut" button.
 *  installed : running as the installed app, or already installed on this device
 *  ios       : iPhone/iPad Safari (no install prompt, user must use Share > Add to Home Screen)
 *  install() : opens the browser's install dialog; returns "manual" when it can't (show help instead)
 */
export function usePwaInstall() {
  const pathname = usePathname();
  const [ready, setReady] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [ios, setIos] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (standalone) setFlag(true);

    const ua = navigator.userAgent;
    setIos(/iPad|iPhone|iPod/.test(ua) || (ua.includes("Mac") && navigator.maxTouchPoints > 1));

    // The browser only fires the install event when the app is NOT installed,
    // so it also corrects a stale "installed" flag (e.g. the app was uninstalled).
    const sync = () => {
      if (deferred) {
        setFlag(false);
        setInstalled(false);
      } else {
        setInstalled(standalone || readFlag());
      }
    };
    listeners.add(sync);
    sync();
    setReady(true);
    return () => {
      listeners.delete(sync);
    };
  }, [pathname]);

  const install = useCallback(async (): Promise<"accepted" | "dismissed" | "manual"> => {
    const evt = deferred;
    if (!evt) return "manual";
    await evt.prompt();
    const { outcome } = await evt.userChoice;
    deferred = null;
    if (outcome === "accepted") setFlag(true);
    emit();
    return outcome;
  }, []);

  return { ready, installed, ios, install };
}