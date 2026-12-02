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
      statusObs.disconnect();
      intersectObs.disconnect();
      resizeObs.disconnect();
    };
  }, [fallbacks, fallbackMedia]);

  const showFallback = mode === "fallback" && fallback;

  return (
    <div className={`ad-card ${className}${showFallback ? " is-fallback" : ""}`} hidden={mode === "hidden"}>
      <ins
        ref={adRef}
        className="adsbygoogle ad-unit"
        data-ad-client={client}
        data-ad-slot={slot}
      />
      {showFallback && (
        <div className="ad-fallback-wrap">
          <div className="ad-fallback-group">
            <div className="ad-fallback-bar">
              <SlotAdBadge />
            </div>
            <a
              {...buildLinkAttrs({
                url: fallback.url,
                newTab: fallback.newTab,
                followMode: fallback.followMode,
              })}
              className="ad-fallback"
              aria-label={fallback.alt}
            >
              <picture>
                {fallback.laptopImg && (
                  <source
                    media="(max-height: 1100px), (max-width: 1099px)"
                    srcSet={fallback.laptopImg}
                  />
                )}
                <img
                  src={fallback.img}
                  alt={fallback.alt}
                  width={228}
                  height={855}
                  loading="lazy"
                  decoding="async"
                />
              </picture>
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
    <AdSlot slot={slot} className="ad--blog-sidebar" fallbacks={fallbacks} fallbackMedia="(min-width: 821px)" />
  );
}