"use client";
import { useCallback, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import Image from "next/image";
import cfLoader from "@/lib/imageLoader";
import ZoomViewer from "./ZoomViewer";
import styles from "./ImageSlider.module.css";

type Slide = { url: string; alt: string; caption: string; width: number; height: number };

/* Click-ku munnadi itha vida adhigama move aanaa, adhu swipe/drag, zoom open aagaadhu */
const DRAG_THRESHOLD = 6;

export default function ImageSlider({ slides }: { slides: Slide[] }) {
  const track = useRef<HTMLDivElement>(null);
  const down = useRef<{ x: number; y: number; scroll: number } | null>(null);
  const [index, setIndex] = useState(0);
  /* zoom la ethana vathu slide-nu (null = zoom close) */
  const [zoomIndex, setZoomIndex] = useState<number | null>(null);
  const closeZoom = useCallback(() => setZoomIndex(null), []);
  const many = slides.length > 1;

  const go = (next: number) => {
    const el = track.current;
    if (!el) return;
    const i = (next + slides.length) % slides.length;
    el.scrollTo({ left: i * el.clientWidth, behavior: "smooth" });
  };

  /* Zoom la slide maarumbodhu background slider-um adhe slide ku udane jump aagum, close pannumbodhu sync la irukkum */
  const showInZoom = (next: number) => {
    const i = (next + slides.length) % slides.length;
    const el = track.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: "auto" });
    setZoomIndex(i);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    /* Zoom open-la irukkum bodhu arrow keys-a ZoomViewer handle pannum, rendu thadava move aagakoodathu */
    if (zoomIndex !== null) return;
    if (e.key === "Enter" && e.target === track.current) {
      e.preventDefault();
      setZoomIndex(index);
      return;
    }
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    go(index + (e.key === "ArrowRight" ? 1 : -1));
  };

  const onPointerDown = (e: PointerEvent) => {
    down.current = { x: e.clientX, y: e.clientY, scroll: track.current?.scrollLeft ?? 0 };
  };

  /* Swipe / scroll aana apram vara click-a ignore pannum, nijamaana tap mattum open aagum */
  const onSlideClick = (e: React.MouseEvent, i: number) => {
    const start = down.current;
    down.current = null;
    if (start) {
      const moved = Math.hypot(e.clientX - start.x, e.clientY - start.y);
      const scrolled = Math.abs((track.current?.scrollLeft ?? 0) - start.scroll);
      if (moved > DRAG_THRESHOLD || scrolled > DRAG_THRESHOLD) return;
    }
    setZoomIndex(i);
  };

  const zoomSlide = zoomIndex !== null ? slides[zoomIndex] : null;

  return (
    <figure className={styles.slider} aria-roledescription="carousel" onKeyDown={onKeyDown}>
      <div className={styles.stage}>
        <div
          ref={track}
          className={styles.track}
          tabIndex={0}
          style={{ aspectRatio: `${slides[0].width} / ${slides[0].height}` }}
          onPointerDown={onPointerDown}
          onScroll={(e) => {
            const el = e.currentTarget;
            setIndex(Math.round(el.scrollLeft / el.clientWidth));
          }}
        >
          {slides.map((slide, i) => (
            <div
              className={styles.slide}
              key={`${slide.url}-${i}`}
              style={{ cursor: "zoom-in" }}
              onClick={(e) => onSlideClick(e, i)}
            >
              <Image
                src={slide.url}
                loader={cfLoader}
                alt={slide.alt}
                width={slide.width}
                height={slide.height}
                sizes="(max-width: 820px) 100vw, 720px"
              />
            </div>
          ))}
        </div>

        {many && (
          <>
            <button type="button" className={`${styles.arrow} ${styles.prev}`} onClick={() => go(index - 1)} aria-label="Previous image">
              ‹
            </button>
            <button type="button" className={`${styles.arrow} ${styles.next}`} onClick={() => go(index + 1)} aria-label="Next image">
              ›
            </button>
          </>
        )}

          {many && (
            <span className={styles.dots}>
              {slides.map((_, i) => (
                <button
                  type="button"
                  key={i}
                  className={styles.dot}
                  aria-label={`Show image ${i + 1}`}
                  aria-current={i === index}
                  onClick={() => go(i)}
                />
              ))}
            </span>
          )}
      </div>

      <figcaption className={styles.bar}>
        {slides[index]?.caption && <span>{slides[index].caption}</span>}
      </figcaption>

      {zoomSlide && zoomIndex !== null ? (
        <ZoomViewer
          src={zoomSlide.url}
          alt={zoomSlide.alt}
          onClose={closeZoom}
          onPrev={many ? () => showInZoom(zoomIndex - 1) : undefined}
          onNext={many ? () => showInZoom(zoomIndex + 1) : undefined}
          counter={many ? `${zoomIndex + 1} / ${slides.length}` : undefined}
        />
      ) : null}
    </figure>
  );
}