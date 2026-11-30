"use client";

import "./AdSenseSidebar.css";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

type AdsWindow = Window & { adsbygoogle?: unknown[] };

type AdProps = { client: string; slot: string; className: string };

/** One AdSense unit. Size comes from `className` CSS. Never pushes while hidden (display:none → offsetWidth 0). */
function AdUnit({ client, slot, className }: AdProps) {
  const adRef = useRef<HTMLModElement>(null);
  const [unfilled, setUnfilled] = useState(false);

  useEffect(() => {
    const ad = adRef.current;
    if (!ad) return;

    let inView = false;
    let done = false;

    const statusObs = new MutationObserver(() => {
      setUnfilled(ad.dataset.adStatus === "unfilled");
    });
    statusObs.observe(ad, { attributes: true, attributeFilter: ["data-ad-status"] });

    const tryInit = () => {
      if (done || !inView || ad.offsetWidth === 0) return;
      done = true;
      intersectObs.disconnect();
      resizeObs.disconnect();
      if (ad.dataset.adsbygoogleStatus) return;
      try {
        const w = window as AdsWindow;
        (w.adsbygoogle = w.adsbygoogle || []).push({});
      } catch (error) {
        console.error("AdSense init failed:", error);
      }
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
      statusObs.disconnect();
      intersectObs.disconnect();
      resizeObs.disconnect();
    };
  }, []);

  return (
    <div className={`ad-card ${className}`} hidden={unfilled}>
      <ins
        ref={adRef}
        className="adsbygoogle ad-unit"
        data-ad-client={client}
        data-ad-slot={slot}
      />
    </div>
  );
}

/** Generic slot used by blog + tools. Remounts on every route change so each page gets a fresh ad. */
export function AdSlot({ slot, className }: { slot: string; className: string }) {
  const pathname = usePathname();
  const client = process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID;
  if (!client || !slot) return null;
  return <AdUnit key={pathname} client={client} slot={slot} className={className} />;
}

/** Blog sidebar: desktop only. */
export default function AdSenseSidebar({ slot: slotProp }: { slot?: string }) {
  const slot = slotProp ?? process.env.NEXT_PUBLIC_ADSENSE_SIDEBAR_SLOT_ID;
  if (!slot) return null;
  return <AdSlot slot={slot} className="ad--blog-sidebar" />;
}