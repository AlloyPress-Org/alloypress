"use client";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { createPortal } from "react-dom";

/*
 * origin: where the image already is on screen (a lightbox image). The viewer opens with the image in exactly that
 *         place and size, and zooms from there. Without it the image fills the screen (slider, other lightboxes).
 * start:  open already zoomed a little (mouse wheel). px, py = cursor position on the screen.
 * onPrev / onNext / counter: optional, slider-ku mattum. Illana arrows, swipe, arrow keys ellam varaadhu (munnadi maari).
 */
type Origin = { left: number; top: number; width: number; height: number; radius?: number };
type Props = {
  src: string;
  alt: string;
  onClose: () => void;
  origin?: Origin;
  start?: { s: number; px: number; py: number };
  onPrev?: () => void;
  onNext?: () => void;
  counter?: string;
};

const MAX = 5;
const SWIPE_MIN = 60;
const btn = { width: 40, height: 40, border: 0, borderRadius: "50%", background: "rgba(255,255,255,.15)", color: "#fff", fontSize: 22, cursor: "pointer" } as const;
const navBtn = { ...btn, position: "absolute", top: "50%", transform: "translateY(-50%)", width: 48, height: 48, fontSize: 28, lineHeight: 1 } as const;

/* the point the image zooms around = the center of the image box */
function centerOf(origin?: Origin) {
  return origin
    ? ([origin.left + origin.width / 2, origin.top + origin.height / 2] as const)
    : ([window.innerWidth / 2, window.innerHeight / 2] as const);
}

export default function ZoomViewer({ src, alt, onClose, origin, start, onPrev, onNext, counter }: Props) {
  const [view, setView] = useState(() => {
    if (!start) return { s: 1, x: 0, y: 0 };
    const [mx, my] = centerOf(origin);
    return { s: start.s, x: (start.px - mx) * (1 - start.s), y: (start.py - my) * (1 - start.s) };
  });
  const stage = useRef<HTMLDivElement>(null);
  const points = useRef(new Map<number, { x: number; y: number }>());
  /* one-finger swipe start (slider-ku). Rendu viral vandha cancel aagum */
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const navRef = useRef({ onPrev, onNext });
  navRef.current = { onPrev, onNext };
  const firstSrc = useRef(src);

  /* slide maariche -> zoom reset, pudhu image fit-la thaan open aagum */
  useEffect(() => {
    if (firstSrc.current === src) return;
    setView({ s: 1, x: 0, y: 0 });
  }, [src]);

  /* cx, cy = screen center-la irunthu cursor evlo thooram */
  const zoom = (factor: number, cx = 0, cy = 0) =>
    setView((v) => {
      const s = Math.min(MAX, Math.max(1, v.s * factor));
      const k = s / v.s;
      return s === 1 ? { s, x: 0, y: 0 } : { s, x: cx - (cx - v.x) * k, y: cy - (cy - v.y) * k };
    });

  const offset = (x: number, y: number) => {
    const [mx, my] = centerOf(origin);
    return [x - mx, y - my] as const;
  };

  useEffect(() => {
    const el = stage.current;
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = "hidden";
    /* ads-oda fallback bar, back-to-top, bell ellam hide aaga (ArticleLightbox maari) */
    document.body.classList.add("ap-lightbox-open");

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2, ...offset(e.clientX, e.clientY));
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft") navRef.current.onPrev?.();
      else if (e.key === "ArrowRight") navRef.current.onNext?.();
    };

    el?.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("keydown", onKey);
    return () => {
      root.style.overflow = previous;
      document.body.classList.remove("ap-lightbox-open");
      el?.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const onDown = (e: PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    /* first viral mattum swipe-ku, rendavathu viral = pinch, swipe illa */
    swipe.current = points.current.size === 0 ? { x: e.clientX, y: e.clientY } : null;
    points.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };

  /* 1 finger/mouse = drag, 2 fingers = pinch zoom */
  const onMove = (e: PointerEvent) => {
    const last = points.current.get(e.pointerId);
    if (!last) return;
    const now = { x: e.clientX, y: e.clientY };
    const other = [...points.current].find(([id]) => id !== e.pointerId)?.[1];
    points.current.set(e.pointerId, now);

    if (other) {
      const before = Math.hypot(last.x - other.x, last.y - other.y);
      const after = Math.hypot(now.x - other.x, now.y - other.y);
      if (before) zoom(after / before, ...offset((now.x + other.x) / 2, (now.y + other.y) / 2));
    } else {
      setView((v) => (v.s === 1 ? v : { ...v, x: v.x + now.x - last.x, y: v.y + now.y - last.y }));
    }
  };

  const onUp = (e: PointerEvent) => {
    const from = swipe.current;
    swipe.current = null;
    points.current.delete(e.pointerId);

    /* zoom aagaama irukkum bodhu mattum swipe = previous / next */
    if (!from || view.s > 1 || e.type === "pointercancel") return;
    const dx = e.clientX - from.x;
    const dy = e.clientY - from.y;
    if (Math.abs(dx) < SWIPE_MIN || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    if (dx < 0) onNext?.();
    else onPrev?.();
  };

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={alt || "Image zoom view"} style={{ position: "fixed", inset: 0, zIndex: 2147483647, background: "rgba(0,0,0,.95)" }}>
      <div
        ref={stage}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onDoubleClick={(e) => (view.s > 1 ? setView({ s: 1, x: 0, y: 0 }) : zoom(2.5, ...offset(e.clientX, e.clientY)))}
        style={{ width: "100%", height: "100%", overflow: "hidden", touchAction: "none", cursor: view.s > 1 ? "grab" : "zoom-in" }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={alt}
          draggable={false}
          style={{
            ...(origin
              ? { position: "absolute", left: origin.left, top: origin.top, width: origin.width, height: origin.height, borderRadius: origin.radius || 0 }
              : { width: "100%", height: "100%" }),
            objectFit: "contain",
            margin: 0,
            transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})`,
          }}
        />
      </div>

      {onPrev ? (
        <button type="button" style={{ ...navBtn, left: 12 }} onClick={onPrev} aria-label="Previous image">
          ‹
        </button>
      ) : null}
      {onNext ? (
        <button type="button" style={{ ...navBtn, right: 12 }} onClick={onNext} aria-label="Next image">
          ›
        </button>
      ) : null}

      {counter ? (
        <div
          style={{
            position: "absolute",
            bottom: 16,
            left: "50%",
            transform: "translateX(-50%)",
            padding: "4px 12px",
            borderRadius: 999,
            background: "rgba(255,255,255,.15)",
            color: "#fff",
            fontSize: 14,
            pointerEvents: "none",
          }}
        >
          {counter}
        </div>
      ) : null}

      <div style={{ position: "absolute", top: 12, right: 12, display: "flex", gap: 8 }}>
        <button type="button" style={btn} onClick={() => zoom(1 / 1.4)} aria-label="Zoom out">−</button>
        <button type="button" style={btn} onClick={() => zoom(1.4)} aria-label="Zoom in">+</button>
        <button type="button" style={btn} onClick={onClose} aria-label="Close" autoFocus>×</button>
      </div>
    </div>,
    document.body
  );
}