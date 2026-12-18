"use client";

import "./AdSenseSidebar.css";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { buildLinkAttrs } from "@/lib/linkRel";

import type { FallbackAd } from "@/lib/fallback-ads";
import SlotAdBadge from "@/components/blogs/SlotAdBadge";

type AdsWindow = Window & { adsbygoogle?: unknown[] & { loaded?: boolean } };
type Mode = "pending" | "filled" | "fallback" | "hidden";

type AdProps = {
  client: string;
  slot: string;
  className: string;
  fallbacks: FallbackAd[];
  /** Fallback shows only when this media query matches (desktop). */
  fallbackMedia: string;
};

/** How long to wait for the AdSense script before treating it as blocked. */
const BLOCKED_AFTER_MS = 5000;

export function pickWeighted(list: FallbackAd[]) {
  const total = list.reduce((sum, a) => sum + a.weight, 0);
  let r = Math.random() * total;
  for (const a of list) {
    r -= a.weight;
    if (r < 0) return a;
  }
  return list[0];
}

function AdUnit({ client, slot, className, fallbacks, fallbackMedia }: AdProps) {
  const adRef = useRef<HTMLModElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<Mode>("pending");
  const [fallback, setFallback] = useState<FallbackAd | null>(null);

  useEffect(() => {
    const ad = adRef.current;
    if (!ad) return;

    let inView = false;
    let done = false;
    let timer: number | undefined;

    // No AdSense ad → show a fallback on desktop, otherwise collapse the slot.
    const noAd = () => {
      if (ad.dataset.adStatus === "filled") return;
      if (fallbacks.length > 0 && window.matchMedia(fallbackMedia).matches) {
        setFallback((f) => f ?? pickWeighted(fallbacks));
        setMode("fallback");
      } else {
        setMode("hidden");
      }
    };

    // AdSense always wins: "filled" at any time replaces the fallback.
    const statusObs = new MutationObserver(() => {
      const status = ad.dataset.adStatus;
      if (status === "filled") {
        window.clearTimeout(timer);
        setMode("filled");
      } else if (status === "unfilled") {
        window.clearTimeout(timer);
        noAd();
      }
    });
    statusObs.observe(ad, { attributes: true, attributeFilter: ["data-ad-status"] });

    const tryInit = () => {
      if (done || !inView || ad.offsetWidth === 0) return;
      done = true;
      intersectObs.disconnect();
      resizeObs.disconnect();
      if (ad.dataset.adsbygoogleStatus) return;

      const w = window as AdsWindow;
      try {
        (w.adsbygoogle = w.adsbygoogle || []).push({});
      } catch (error) {
        console.error("AdSense init failed:", error);
      }

      // Script never loaded (ad blocker / blocked DNS) → fallback.
      // Script loaded but slow → keep waiting for AdSense.
      timer = window.setTimeout(() => {
        if (!ad.dataset.adStatus && !w.adsbygoogle?.loaded) noAd();
      }, BLOCKED_AFTER_MS);
    };

    // Ad blocker hid the <ins> with a CSS rule (display:none) while our wrapper is on screen.
    // A hidden <ins> never intersects and has no width, so the checks above would wait forever
    // and the slot would stay blank. Treat it as blocked and show the fallback.
    const wrap = wrapRef.current;
    const hiddenByBlocker = () =>
      !!wrap && wrap.getClientRects().length > 0 && getComputedStyle(ad).display === "none";

    const checkBlocked = () => {
      if (done || !hiddenByBlocker()) return;
      done = true;
      window.clearTimeout(timer);
      noAd();
    };

    const blockedTimers = [400, 1500, 3500].map((ms) => window.setTimeout(checkBlocked, ms));

    const intersectObs = new IntersectionObserver(
      (entries) => {
        inView = entries.some((e) => e.isIntersecting);
        tryInit();
      },
      { rootMargin: "300px 0px" }
    );
    intersectObs.observe(ad);

    const resizeObs = new ResizeObserver(tryInit);
    resizeObs.observe(ad);

    return () => {
      window.clearTimeout(timer);
      blockedTimers.forEach(window.clearTimeout);
      statusObs.disconnect();
      intersectObs.disconnect();
      resizeObs.disconnect();
    };
  }, [fallbacks, fallbackMedia]);

  const showFallback = mode === "fallback" && fallback;

  return (
    <div
      ref={wrapRef}
      className={`ap-promo ${className}${showFallback ? " is-fallback" : ""}`}
      hidden={mode === "hidden"}
    >
      <ins
        ref={adRef}
        className="adsbygoogle ap-promo-unit"
        data-ad-client={client}
        data-ad-slot={slot}
      />
      {showFallback && (
        <div className="ap-promo-wrap">
          <div className="ap-promo-group">
            <div className="ap-promo-bar">
              <SlotAdBadge />
            </div>
            <a
              {...buildLinkAttrs({
                url: fallback.url,
                newTab: fallback.newTab,
                followMode: fallback.followMode,
              })}
              className="ap-promo-link"
              aria-label={fallback.alt}
            >
              <img
                src={fallback.img}
                alt={fallback.alt}
                width={160}
                height={600}
                loading="lazy"
                decoding="async"
              />
            </a>
          </div>
        </div>
      )}
    </div>
  );
}

/** Generic slot used by blog + tools. Remounts on every route change so each page gets a fresh ad. */
export function AdSlot({
  slot,
  className,
  fallbacks = [],
  fallbackMedia = "(min-width: 1100px)",
}: {
  slot: string;
  className: string;
  fallbacks?: FallbackAd[];
  fallbackMedia?: string;
}) {
  const pathname = usePathname();
  const client = process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID;
  if (!client || !slot) return null;
  return (
    <AdUnit
      key={pathname}
      client={client}
      slot={slot}
      className={className}
      fallbacks={fallbacks}
      fallbackMedia={fallbackMedia}
    />
  );
}

/** Blog sidebar: desktop only. */
export default function AdSenseSidebar({
  slot: slotProp,
  fallbacks = [],
}: {
  slot?: string;
  fallbacks?: FallbackAd[];
}) {
  const slot = slotProp ?? process.env.NEXT_PUBLIC_ADSENSE_SIDEBAR_SLOT_ID;
  if (!slot) return null;
  return (
    <AdSlot slot={slot} className="ap-promo--blog" fallbacks={fallbacks} fallbackMedia="(min-width: 821px)" />
  );
}