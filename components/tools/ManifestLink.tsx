"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

/**
 * Points <link rel="manifest"> at the right manifest for the current page:
 *   /tools/word-counter  -> /manifests/tools/word-counter.webmanifest  (installs as "Word Counter")
 *   /tools               -> /tools.webmanifest                         (installs as "AlloyPress Tools")
 * Also sets the iOS home-screen label.
 */
export default function ManifestLink() {
  const pathname = usePathname() || "/tools";
  const current = useRef<string | null>(null);

  useEffect(() => {
    const slug = pathname.split("/").filter(Boolean)[1]; // ["tools", "<slug>", ...]
    const href = slug ? `/manifests/tools/${slug}.webmanifest` : "/tools.webmanifest";

    // Switching tool without a page load: the browser's install event belongs to the old manifest,
    // so reload once. The next tool then opens fresh with its own install popup.
    if (current.current && current.current !== href) {
      window.location.reload();
      return;
    }
    current.current = href;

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