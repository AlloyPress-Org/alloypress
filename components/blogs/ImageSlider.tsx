"use client";
import { useRef, useState, type KeyboardEvent } from "react";
import Image from "next/image";
import cfLoader from "@/lib/imageLoader";
import styles from "./ImageSlider.module.css";

type Slide = { url: string; alt: string; caption: string; width: number; height: number };

export default function ImageSlider({ slides }: { slides: Slide[] }) {
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const many = slides.length > 1;

  const go = (next: number) => {
    const el = track.current;
    if (!el) return;
    const i = (next + slides.length) % slides.length;
    el.scrollTo({ left: i * el.clientWidth, behavior: "smooth" });
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    go(index + (e.key === "ArrowRight" ? 1 : -1));
  };

  return (
    <figure className={styles.slider} aria-roledescription="carousel" onKeyDown={onKeyDown}>
      <div className={styles.stage}>
        <div
          ref={track}
          className={styles.track}
          tabIndex={0}
          style={{ aspectRatio: `${slides[0].width} / ${slides[0].height}` }}
          onScroll={(e) => {
            const el = e.currentTarget;
            setIndex(Math.round(el.scrollLeft / el.clientWidth));
          }}
        >
          {slides.map((slide, i) => (
            <div className={styles.slide} key={`${slide.url}-${i}`}>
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
    </figure>
  );
}