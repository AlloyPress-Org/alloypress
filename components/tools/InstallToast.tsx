"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import "@/components/css-style/install-toast.css";
import { usePwaInstall } from "@/components/tools/usePwaInstall";

/**
 * Small "Install AlloyPress Tools" banner (like Chrome's install infobar).
 * Slides in at the top a moment after EVERY /tools page load, refresh or tool change,
 * stays a few seconds, then leaves on its own.
 *
 * Shown only when the app can really be installed (usePwaInstall().show), so people who already
 * installed it never see it. The X only closes it for the current page.
 */

const SHOW_DELAY_MS = 1000; // wait after the page is ready
const VISIBLE_MS = 5500; // how long it stays (iPhone gets a bit longer, it has to be read)
const VISIBLE_MS_IOS = 7000;

export default function InstallToast() {
  const pathname = usePathname();
  const { show, ios, install } = usePwaInstall();
  const [open, setOpen] = useState(false);
  const [paused, setPaused] = useState(false);

  // 1) open a moment after each page load / tool change (once the app is installable)
  useEffect(() => {
    if (!show) return;
    const t = setTimeout(() => setOpen(true), SHOW_DELAY_MS);
    return () => clearTimeout(t);
  }, [show, pathname]);

  // 2) close by itself (waits while the user hovers / touches / the install dialog is open).
  //    The timer restarts when the user moves to another tool.
  useEffect(() => {
    if (!open || paused) return;
    const t = setTimeout(() => setOpen(false), ios ? VISIBLE_MS_IOS : VISIBLE_MS);
    return () => clearTimeout(t);
  }, [open, paused, ios, pathname]);

  // installed from elsewhere (address bar / menu) -> disappear
  useEffect(() => {
    if (!show) setOpen(false);
  }, [show]);

  const close = useCallback(() => setOpen(false), []);

  async function onInstall() {
    setPaused(true); // keep the banner while the browser dialog is open
    await install();
    setPaused(false);
    close();
  }

  return (
    <div
      className="ap-it"
      data-open={open ? "true" : "false"}
      role="status"
      aria-live="polite"
      aria-hidden={!open}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onTouchStart={() => setPaused(true)}
      onTouchEnd={() => setPaused(false)}
    >
      <img className="ap-it-icon" src="/icons/icon-192.png" alt="" width={40} height={40} />

      <div className="ap-it-text">
        <strong>
          <span className="ap-it-full">Install AlloyPress Tools</span>
          <span className="ap-it-short">Install AP Tools</span>
        </strong>
        <span>{ios ? "Tap Share, then Add to Home Screen" : "alloypress.com"}</span>
      </div>

      {!ios && (
        <button type="button" className="ap-it-btn" onClick={onInstall} tabIndex={open ? 0 : -1}>
          Install
        </button>
      )}

      <button type="button" className="ap-it-x" onClick={close} aria-label="Close" tabIndex={open ? 0 : -1}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
    </div>
  );
}