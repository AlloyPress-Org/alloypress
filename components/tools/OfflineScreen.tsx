"use client";

import { useSyncExternalStore } from "react";

import "@/components/css-style/offline.css";

function subscribe(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/**
 * Full-screen "You're offline" screen for /tools pages.
 * Shows when the connection drops while a page is open, and hides by itself when it comes back.
 * (A page opened while offline gets public/tools-offline.html from the service worker instead.)
 */
export default function OfflineScreen() {
  const offline = useSyncExternalStore(subscribe, () => !navigator.onLine, () => false);
  if (!offline) return null;

  return (
    <div className="ap-off" role="alertdialog" aria-modal="true" aria-labelledby="ap-off-t" aria-describedby="ap-off-m">
      <div className="ap-off-box">
        <span className="ap-off-ic" aria-hidden="true">
          <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 20h.01M8.5 16.4a5 5 0 0 1 7 0M2 8.8a15 15 0 0 1 4.2-2.6M22 8.8a15 15 0 0 0-11.3-3.6M5 12.9a10 10 0 0 1 5.2-2.7M19 12.9a10 10 0 0 0-2.4-1.7M2 2l20 20" />
          </svg>
        </span>
        <h2 id="ap-off-t">You&apos;re offline</h2>
        <p id="ap-off-m">AlloyPress Tools needs an internet connection. Check your Wi-Fi or mobile data, and this page will come back on its own.</p>
        <button type="button" className="ap-off-btn" onClick={() => location.reload()}>
          Try again
        </button>
      </div>
    </div>
  );
}