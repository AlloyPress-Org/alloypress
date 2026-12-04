"use client";

import { useState } from "react";

import "@/components/css-style/install-prompt.css";
import FeedbackDialog from "@/components/tools/FeedbackDialog";

/** Separate "Feedback" button for tool pages. Opens the feedback dialog (no email needed). */
export default function FeedbackButton({ name, inline = false }: { name: string; inline?: boolean }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <div className={`ap-fbtn-wrap${inline ? " ap-fbtn-wrap--inline" : ""}`}>
        <button type="button" className="ap-fbtn" onClick={() => setOpen(true)} aria-haspopup="dialog">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />
            <path d="M8.5 12h.01M12 12h.01M15.5 12h.01" strokeWidth="2.8" />
          </svg>
          Feedback
          <svg className="ap-fbtn-spark" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M2 10.5L.5 9M8 5.5V2M13 8l2.5-1.5" />
          </svg>
        </button>
      </div>
      {open && <FeedbackDialog tool={name} onClose={() => setOpen(false)} />}
    </>
  );
}