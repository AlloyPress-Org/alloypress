"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

import { manifestPathFor } from "@/components/tools/pwaManifest";

/*
 * Points <link rel="manifest"> at the right manifest for the current page:
 *   /tools/word-counter -> /manifests/tools/word-counter.webmanifest  (installs as "Word Counter")
 *   /tools              -> /tools.webmanifest                         (installs as "AlloyPress Tools")
 * Also sets the iOS home-screen label.
 *
 * On the website, the browser's install event belongs to the manifest that was active when it fired,
 * so moving to a different tool without a page load would offer the WRONG app. We reload once.
 * Inside the installed app there is nothing to install, so there we just swap the link (no reload).
 */
let lastInjected: string | null = null;

function inInstalledApp() {
  if (document.documentElement.hasAttribute("data-ap-app")) return true;
  return (
    ["standalone", "minimal-ui", "window-controls-overlay", "fullscreen"].some(
      (m) => window.matchMedia(`(display-mode: ${m})`).matches,
    ) || (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/** The manifest the browser saw when this document first loaded. */
function bootManifest(): string | null {
  try {
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    return manifestPathFor(new URL(nav?.name || location.href).pathname);
  } catch {
    return null;
  }
}

function reloadOnce() {
  try {
    const last = Number(sessionStorage.getItem("ap-manifest-reload") || 0);
    if (Date.now() - last < 5000) return; // loop guard
    sessionStorage.setItem("ap-manifest-reload", String(Date.now()));
  } catch {}
  window.location.reload();
}

export default function ManifestLink() {
  const pathname = usePathname() || "/tools";

  useEffect(() => {
    const href = manifestPathFor(pathname);
    if (!href) return;

    const previous = lastInjected ?? bootManifest();
    if (previous && previous !== href && !inInstalledApp()) {
      reloadOnce();
      return;
    }
    lastInjected = href;

    document.querySelectorAll('link[rel="manifest"]').forEach((el) => el.remove());
    const link = document.createElement("link");
    link.rel = "manifest";
    link.href = href;
    document.head.appendChild(link);

    let cancelled = false;
    fetch(href)
      .then((r) => (r.ok ? r.json() : null))
      .then((m) => {
        if (cancelled || !m) return;
        let meta = document.querySelector<HTMLMetaElement>('meta[name="apple-mobile-web-app-title"]');
        if (!meta) {
          meta = document.createElement("meta");
          meta.name = "apple-mobile-web-app-title";
          document.head.appendChild(meta);
        }
        meta.content = m.short_name || m.name;
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [pathname]);

  return null;
}