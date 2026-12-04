"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";

const TYPES = [
  { id: "idea", label: "Idea" },
  { id: "problem", label: "Problem" },
  { id: "praise", label: "Praise" },
] as const;

const MAX = 1000;

type Status = "idle" | "sending" | "sent" | "error";

export default function FeedbackDialog({ tool, onClose }: { tool: string; onClose: () => void }) {
  const [type, setType] = useState<(typeof TYPES)[number]["id"]>("idea");
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState("");
  const honeypot = useRef<HTMLInputElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    area.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (status === "sending") return;
    if (message.trim().length < 5) {
      setError("Please write a few words so we can help.");
      setStatus("error");
      return;
    }
    setStatus("sending");
    setError("");
    try {
      const res = await fetch("/api/pwa-feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          message: message.trim(),
          tool,
          page: location.pathname,
          website: honeypot.current?.value || "",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "Could not send. Please try again.");
      setStatus("sent");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send. Please try again.");
      setStatus("error");
    }
  }

  return createPortal(
    <div className="ap-fb" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="ap-fb-panel" role="dialog" aria-modal="true" aria-labelledby="ap-fb-title">
        <button type="button" className="ap-fb-x" aria-label="Close" onClick={onClose}>
          ×
        </button>

        {status === "sent" ? (
          <div className="ap-fb-done">
            <span className="ap-fb-check" aria-hidden="true">✓</span>
            <h2 id="ap-fb-title">Thanks for the feedback</h2>
            <p>We read every message. It helps us improve {tool}.</p>
            <button type="button" className="ap-fb-send" onClick={onClose}>Close</button>
          </div>
        ) : (
          <form onSubmit={submit} noValidate>
            <h2 id="ap-fb-title" className="ap-fb-title">Send feedback</h2>
            <p className="ap-fb-sub">About <strong>{tool}</strong>. No email needed.</p>

            <div className="ap-fb-chips" role="group" aria-label="Feedback type">
              {TYPES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className="ap-fb-chip"
                  aria-pressed={type === t.id}
                  onClick={() => setType(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <textarea
              ref={area}
              className="ap-fb-text"
              value={message}
              maxLength={MAX}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="What would you like us to know?"
              aria-label="Your feedback"
              rows={5}
            />
            <div className="ap-fb-meta">
              <span>{message.length}/{MAX}</span>
            </div>

            {/* bots fill this, people never see it */}
            <input ref={honeypot} className="ap-fb-hp" type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" />

            {status === "error" && error && <p className="ap-fb-error" role="alert">{error}</p>}

            <button type="submit" className="ap-fb-send" disabled={status === "sending"}>
              {status === "sending" ? "Sending…" : "Send feedback"}
            </button>
          </form>
        )}
      </div>
    </div>,
    document.body,
  );
}