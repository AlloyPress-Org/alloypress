"use client";

import "./MobileAnchorFallback.css";
import SlotAdBadge from "@/components/blogs/SlotAdBadge";

import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { buildLinkAttrs } from "@/lib/linkRel";
import type { FallbackAd } from "@/lib/fallback-ads";
import { pickWeighted } from "./AdSenseSidebar";

const WAIT_MS = 6000;
const MOBILE = "(max-width: 820px)";

const googleAnchorShown = () =>
  !!document.querySelector(
    'ins[data-anchor-status="displayed"], ins[data-anchor-status="ready-to-display"], ins[data-anchor-shown="true"]'
  );

export default function MobileAnchorFallback({ ads }: { ads: FallbackAd[] }) {
  const [ad, setAd] = useState<FallbackAd | null>(null);
  const [show, setShow] = useState(false);
  // Close hides the bar for this page view only. Refresh / new page shows it again.
  const dismissed = useRef(false);

  useEffect(() => {
    if (!ads.length || !window.matchMedia(MOBILE).matches) return;

    let timedOut = false;

    // Google always wins: its anchor hides ours, ours shows only after the wait.
    const sync = () => {
      if (dismissed.current || googleAnchorShown()) setShow(false);
      else if (timedOut) setShow(true);
    };

    const observer = new MutationObserver(sync);
    observer.observe(document.body, { childList: true });
    observer.observe(document.body, {
      attributes: true,
      subtree: true,
      attributeFilter: ["data-anchor-status", "data-anchor-shown"],
    });

    const timer = window.setTimeout(() => {
      timedOut = true;
      setAd(pickWeighted(ads));
      sync();
    }, WAIT_MS);

    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
    };
  }, [ads]);

  // push page content up + lift floating buttons while the bar is visible
  useEffect(() => {
    document.body.classList.toggle("ap-anchor-fallback-on", show);
    return () => document.body.classList.remove("ap-anchor-fallback-on");
  }, [show]);

  function close() {
    dismissed.current = true;
    setShow(false);
  }

  if (!show || !ad?.mobileImg) return null;

  return (
    <aside className="ap-anchor-fallback" aria-label="Sponsored">
      <button type="button" className="ap-anchor-fallback-close" onClick={close} aria-label="Close ad">
        <X size={14} aria-hidden="true" />
        <span>Close</span>
      </button>
            <div className="ap-anchor-fallback-label">
        <SlotAdBadge />
      </div>
      <a
        {...buildLinkAttrs({ url: ad.url, newTab: ad.newTab, followMode: ad.followMode })}
        aria-label={ad.alt}
      >
        <img src={ad.mobileImg} alt={ad.alt} width={640} height={100} decoding="async" />
      </a>
    </aside>
  );
}