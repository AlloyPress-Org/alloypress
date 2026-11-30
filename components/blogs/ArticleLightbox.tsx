"use client";

import { useEffect } from "react";
import Lightbox from "yet-another-react-lightbox";
import Zoom from "yet-another-react-lightbox/plugins/zoom";
import Counter from "yet-another-react-lightbox/plugins/counter";
import Captions from "yet-another-react-lightbox/plugins/captions";

import "yet-another-react-lightbox/styles.css";
import "yet-another-react-lightbox/plugins/counter.css";
import "yet-another-react-lightbox/plugins/captions.css";

export type LightboxSlide = { src: string; alt: string; description?: string };

export default function ArticleLightbox({
  slides,
  index,
  onClose,
}: {
  slides: LightboxSlide[];
  index: number;
  onClose: () => void;
}) {
  const single = slides.length <= 1;

  // Hide site floating buttons (bell, back-to-top) while the lightbox is open
  useEffect(() => {
    document.body.classList.add("ap-lightbox-open");
    return () => document.body.classList.remove("ap-lightbox-open");
  }, []);

  return (
    <Lightbox
      open
      close={onClose}
      index={index}
      slides={slides}
      plugins={single ? [Zoom, Captions] : [Zoom, Counter, Captions]}
      zoom={{ maxZoomPixelRatio: 3, scrollToZoom: true }}
      carousel={{ finite: single, padding: "56px" }}
      captions={{ descriptionTextAlign: "center" }}
      controller={{ closeOnBackdropClick: true }}
      render={
        single
          ? { buttonPrev: () => null, buttonNext: () => null }
          : undefined
      }
      className="ap-lightbox"
    />
  );
}