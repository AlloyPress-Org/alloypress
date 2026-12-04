"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

/** Small native-style confirm sheet used by the app shell and Settings. */
export default function ConfirmDialog({
  title,
  message,
  confirmLabel = "OK",
  danger = false,
  onConfirm,
  onCancel,
}: {
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  return createPortal(
    <div className="apx-confirm" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onCancel()}>
      <div className="apx-confirm-box" role="alertdialog" aria-modal="true" aria-labelledby="apx-confirm-t" aria-describedby="apx-confirm-m">
        <h2 id="apx-confirm-t">{title}</h2>
        <p id="apx-confirm-m">{message}</p>
        <div className="apx-confirm-actions">
          <button ref={cancelRef} type="button" className="apx-btn" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className={`apx-btn ${danger ? "apx-btn--danger" : "apx-btn--primary"}`} onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}