"use client";

import { useState, useSyncExternalStore } from "react";

import "@/components/css-style/install-prompt.css";
import FeedbackDialog from "@/components/tools/FeedbackDialog";

const HIDDEN_KEY = "ap-fbtab-hidden";
const listeners = new Set<() => void>();

function readHidden() {
  try {
    return sessionStorage.getItem(HIDDEN_KEY) === "1";
  } catch {
    return false;
  }
}
function writeHidden(on: boolean) {
  try {
    if (on) sessionStorage.setItem(HIDDEN_KEY, "1");
    else sessionStorage.removeItem(HIDDEN_KEY);
  } catch { }
  listeners.forEach((l) => l());
}
function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

/**
 * Sticky "Feedback" tab on the right edge of /tools and every tool page.
 * The x tucks it away into a small handle (remembered for this visit); the handle brings it back.
 * `inline` is kept so existing callers compile; the tab is always on the right edge now.
 */
export default function FeedbackButton({ name }: { name: string; inline?: boolean }) {
  const [open, setOpen] = useState(false);
  const hidden = useSyncExternalStore(subscribe, readHidden, () => false);

  return (
    <>
      <div className={`ap-ftab${hidden ? " is-hidden" : ""}`}>
        {hidden ? (
          <button type="button" className="ap-ftab-handle" onClick={() => writeHidden(false)} aria-label="Show feedback tab" title="Show feedback">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </button>
        ) : (
          <>
            <button type="button" className="ap-ftab-x" onClick={() => writeHidden(true)} aria-label="Hide feedback tab" title="Hide">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true">
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            </button>
            <button type="button" className="ap-ftab-btn" onClick={() => setOpen(true)} aria-haspopup="dialog">
              <span>Feedback</span>
            </button>
          </>
        )}
      </div>
      {open && <FeedbackDialog tool={name} onClose={() => setOpen(false)} />}
    </>
  );
}