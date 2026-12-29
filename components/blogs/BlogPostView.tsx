"use client";
import Image from "next/image";
import cfLoader from '@/lib/imageLoader'
import Link from "next/link";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, useId, type ReactNode } from "react";
import {
  Check,
  Copy,
  FileText,
  ChevronDown,
  Share2,
  Sparkles,
  Send,
  CalendarDays,
  Clock3,
  Headphones,
  Pause,
  Play,
  ThumbsUp,
  ThumbsDown,
  ArrowUp,
  ArrowUpRight,
  X as LucideX,
} from "lucide-react";
import FaqAccordion from './FaqAccordion'
import ImageSlider from './ImageSlider'
import ZoomViewer from './ZoomViewer'
import { extractFaqs } from '@/lib/faq-from-html'
import AdSenseSidebar from "@/components/ads/AdSenseSidebar";
import AdSenseInArticle from "@/components/ads/AdSenseInArticle";
import { buildLinkAttrs, isInternalUrl } from "@/lib/linkRel";
import { addUtm, addUtmToHtml } from "@/lib/utm";
import PostImageSlot from "@/components/blogs/PostImageSlot";
import type { ImageSlot } from "@/lib/api/imageSlots";
import type { FallbackAd } from "@/lib/fallback-ads";

import "./BlogPostView.css";
import dynamic from "next/dynamic";
import type { LightboxSlide } from "./ArticleLightbox";

const ArticleLightbox = dynamic(() => import("./ArticleLightbox"), { ssr: false });
/** One partner card (text only). Comes from the CMS "Partner picks" collection. */
export type PartnerPick = {
  id: string | number;
  /** max 20 characters */
  heading: string;
  /** max 50 characters */
  body: string;
  /** square, shown at 32x32. Without it the first letter of the heading is shown. */
  logoUrl?: string | null;
  /** https only */
  href: string;
  /** sponsored (default) or nofollow */
  linkType?: "sponsored" | "nofollow";
};

type Props = {
  post: any;
  related: any[];
  articleImage: string | null;
  category?: string;
  categoryLabel?: string;
  subcategory?: { slug: string; label: string } | null;
  imageSlot?: ImageSlot | null;
  fallbackAds?: FallbackAd[];
  partnerPicks?: PartnerPick[];
};

/* -------------------------------------------------------------------------- */
/* Interactive HTML handling                                                  */
/* -------------------------------------------------------------------------- */

const INTERACTIVE_RE = /<script\b|\son[a-z]+\s*=/i;

/*
 * Real legacy widgets. These are driven by the delegated click listener in
 * ArticleRenderer, so they stay inline (scripts stripped) exactly as before.
 */
const LEGACY_STRICT_RE =
  /apx-bike-widget|apx-prompt-challenge|apx-reference-gallery/i;

/*
 * The old `.prompt-box` widget. Matches ONLY the exact class token
 * "prompt-box" (start of class list or after whitespace), so new class names
 * like "ap-prompt-box" are NOT treated as legacy and can use their own
 * script / onclick inside the sandboxed iframe.
 */
const LEGACY_PROMPTBOX_RE = /class=["'](?:[^"']*\s)?prompt-box(?=[\s"'])/i;

// Existing widgets that are driven by the delegated listener in ArticleRenderer
const LEGACY_WIDGET_RE = new RegExp(
  `${LEGACY_STRICT_RE.source}|${LEGACY_PROMPTBOX_RE.source}`,
  "i"
);

const FAQ_RE = /ai-faq-question|ai-faq-answer/i;

/*
 * Script-free widgets that use data attributes (data-copy, data-toggle...).
 * They render inline (SEO friendly) and are handled by ArticleRenderer.
 */
const DATA_ACTION_RE = /\sdata-(copy|copy-target|copy-scope|toggle)\b/i;

function isLegacyWidget(code: string): boolean {
  return LEGACY_WIDGET_RE.test(code);
}

function isInteractiveHtml(code: string): boolean {
  if (FAQ_RE.test(code)) return false;
  return INTERACTIVE_RE.test(code) && !LEGACY_WIDGET_RE.test(code);
}

/* -------------------------------------------------------------------------- */
/* Sandboxed iframe (auto-height + theme aware)                               */
/* -------------------------------------------------------------------------- */

/*
 * Theme tokens the site can define on :root / [data-theme="dark"].
 * Authors can use var(--apx-bg), var(--apx-text) ... inside iframe HTML.
 * Tokens that the site does not define are skipped, so var() fallbacks work.
 */
const THEME_TOKENS = [
  "--apx-bg",
  "--apx-surface",
  "--apx-text",
  "--apx-muted",
  "--apx-border",
  "--apx-accent",
];

/*
 * `height:100vh` / `min-height:100vh` inside an iframe is relative to the
 * iframe itself, which creates a resize feedback loop and blank space.
 * Neutralize them so the content decides its own height.
 */
function neutralizeViewportUnits(html: string): string {
  return html.replace(
    /(^|[;{\s"'])((?:min-)?height)\s*:\s*[\d.]+(?:d|s|l)?vh/gi,
    (_m, pre: string, prop: string) =>
      prop.toLowerCase() === "min-height"
        ? `${pre}min-height:0`
        : `${pre}height:auto`
  );
}

function cssPreviewHtml(code: string): string {
  const safe = code.replace(/<\/style/gi, "<\\/style");
  return `<style>${safe}</style><div class="alloypress-css-preview">CSS Preview</div>`;
}

function jsPreviewHtml(code: string): string {
  const safe = code.replace(/<\/script/gi, "<\\/script");
  return `<div id="app"></div>
<script>
try {
${safe}
} catch (error) {
  document.body.innerHTML = '<pre style="color:red;white-space:pre-wrap;">' + String((error && error.stack) || error) + '</pre>';
}
</script>`;
}

function detectColorScheme(): "light" | "dark" {
  const root = document.documentElement;
  const explicit = getComputedStyle(root).colorScheme || "";

  if (/\bdark\b/.test(explicit) && !/\blight\b/.test(explicit)) return "dark";
  if (/\blight\b/.test(explicit) && !/\bdark\b/.test(explicit)) return "light";

  const attr = (root.getAttribute("data-theme") || "").toLowerCase();
  if (attr === "dark") return "dark";
  if (attr === "light") return "light";

  if (root.classList.contains("dark")) return "dark";
  if (root.classList.contains("light")) return "light";

  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function SandboxedHtml({ html, title }: { html: string; title: string }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const id = useId();
  const [height, setHeight] = useState(60);
  /* Iframe kulla lightbox open aana, iframe-a full screen aakkanum */
  const [fullscreen, setFullscreen] = useState(false);
  /* Lightbox image click -> zoom viewer (zoom in / out / drag), opened in the page, not in the iframe */
  const [zoomed, setZoomed] = useState<{
    src: string;
    alt: string;
    origin?: { left: number; top: number; width: number; height: number; radius: number };
    start?: { s: number; px: number; py: number };
  } | null>(null);
  const closeZoom = useCallback(() => setZoomed(null), []);

  const srcDoc = useMemo(
    () => `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<base target="_blank" />
<script>
(function () {
  var SID = ${JSON.stringify(id)};
  function legacyCopy(t) {
    var ta = document.createElement("textarea");
    ta.value = t;
    ta.setAttribute("readonly", "");
    ta.style.cssText = "position:fixed;top:-9999px;left:-9999px;opacity:0";
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand("copy"); } catch (e) {}
    ta.remove();
    return ok;
  }
  var shim = {
    writeText: function (t) {
      t = String(t);
      if (!legacyCopy(t)) {
        parent.postMessage({ type: "apx-copy", id: SID, text: t.slice(0, 200000) }, "*");
      }
      return Promise.resolve();
    }
  };
  try {
    Object.defineProperty(navigator, "clipboard", { value: shim, configurable: true });
  } catch (e) {}

  window.addEventListener("message", function (e) {
    if (e.data && e.data.type === "apx-theme" && e.data.id === SID) {
      var el = document.getElementById("apx-theme");
      if (el) el.textContent = e.data.css;
    }
  });
})();
</script>
<style>
  html, body {
    margin: 0 !important;
    padding: 0 !important;
    background: transparent !important;
    height: auto !important;
    min-height: 0 !important;
    overflow: hidden;
  }
  body { color: var(--apx-text, CanvasText); font-family: system-ui, sans-serif; }
  #apx-root { position: absolute; top: 0; left: 0; right: 0; display: flow-root; }
  *, *::before, *::after { box-sizing: border-box; }
</style>
<style id="apx-theme"></style>
</head>
<body>
<div id="apx-root">${neutralizeViewportUnits(html)}</div>
<script>
(function () {
  var id = ${JSON.stringify(id)};
  var root = document.getElementById("apx-root");
  var last = -1;

  function send() {
    var r = root.getBoundingClientRect();
    var h = Math.ceil(Math.max(r.height, root.scrollHeight, root.offsetHeight));
    if (h === last) return;
    last = h;
    parent.postMessage({ type: "apx-height", id: id, height: h }, "*");
  }

  // Parent asks for the height (fixes the hydration race)
  window.addEventListener("message", function (e) {
    if (e.data && e.data.type === "apx-ping" && e.data.id === id) {
      last = -1;
      send();
    }
  });

  // Lightbox open/close aagurathai parent-ku sollum (saved HTML maatha vendaam)
  var lbOpen = false;
  new MutationObserver(function () {
    var open = !!document.querySelector(".apcmp-lb.is-open, .apcar-lb.is-open");
    if (open === lbOpen) return;
    lbOpen = open;
    parent.postMessage({ type: "apx-fullscreen", id: id, open: open }, "*");
  }).observe(document.body, {
    subtree: true, childList: true, attributes: true, attributeFilter: ["class"]
  });

  // Click / mouse wheel up on a lightbox image -> ask the page to open the zoom viewer
  // (the viewer opens exactly where this image is, same size, then zooms from there)
  var LB_IMG = ".apcmp-lb img, .apcar-lb img";
  var zoomCss = document.createElement("style");
  zoomCss.textContent = LB_IMG + "{cursor:zoom-in}";
  document.head.appendChild(zoomCss);
  function zoomMsg(img, e, zoom) {
    var r = img.getBoundingClientRect();
    var m = {
      type: "apx-zoom", id: id, src: img.currentSrc || img.src, alt: img.alt || "",
      rect: { left: r.left, top: r.top, width: r.width, height: r.height,
              radius: parseFloat(getComputedStyle(img).borderTopLeftRadius) || 0 },
      px: e.clientX, py: e.clientY
    };
    if (zoom) m.zoom = zoom;
    parent.postMessage(m, "*");
  }
  document.addEventListener("wheel", function (e) {
    var img = e.target && e.target.closest ? e.target.closest(LB_IMG) : null;
    if (!img || !(img.currentSrc || img.src) || e.deltaY >= 0) return;
    e.preventDefault();
    zoomMsg(img, e, 1.25);
  }, { passive: false });
  document.addEventListener("click", function (e) {
    var img = e.target && e.target.closest ? e.target.closest(LB_IMG) : null;
    if (!img || !(img.currentSrc || img.src)) return;
    zoomMsg(img, e, 0);
  });

  window.addEventListener("load", send);
  window.addEventListener("resize", send);
  document.addEventListener("DOMContentLoaded", send);

  if (document.fonts && document.fonts.ready) document.fonts.ready.then(send);
  if (window.ResizeObserver) new ResizeObserver(send).observe(root);
  new MutationObserver(send).observe(root, {
    subtree: true, childList: true, attributes: true, characterData: true
  });

  Array.prototype.forEach.call(root.querySelectorAll("img"), function (img) {
    if (!img.complete) {
      img.addEventListener("load", send);
      img.addEventListener("error", send);
    }
  });

  // Safety net: re-measure for the first ~5 seconds
  var n = 0;
  var t = setInterval(function () {
    send();
    if (++n > 20) clearInterval(t);
  }, 250);

  send();
})();
</script>
</body>
</html>`,
    [html, id]
  );

  /* Receive height + clipboard messages from the iframe */
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.source !== ref.current?.contentWindow) return;
      if (e.data?.id !== id) return;

      if (e.data.type === "apx-height") {
        setHeight(Math.max(0, Math.ceil(e.data.height)));
        return;
      }

      if (e.data.type === "apx-fullscreen") {
        setFullscreen(e.data.open === true);
        return;
      }

      if (e.data.type === "apx-zoom") {
        const src = String(e.data.src || "");
        if (/^(https?:|data:image\/)/i.test(src)) {
          const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
          const r = e.data.rect || {};
          const zoom = num(e.data.zoom);
          const next = {
            src,
            alt: String(e.data.alt || "").slice(0, 300),
            origin:
              num(r.width) > 20 && num(r.height) > 20
                ? {
                  left: num(r.left),
                  top: num(r.top),
                  width: num(r.width),
                  height: num(r.height),
                  radius: Math.min(40, Math.max(0, num(r.radius))),
                }
                : undefined,
            start: zoom > 1 && zoom <= 5 ? { s: zoom, px: num(e.data.px), py: num(e.data.py) } : undefined,
          };
          // fast wheel = many messages: the first one decides where the viewer opens
          setZoomed((current) => current ?? next);
          // keyboard focus must leave the iframe, otherwise Esc would not reach the viewer
          ref.current?.blur();
          window.focus();
        }
        return;
      }

      if (e.data.type === "apx-copy" && typeof e.data.text === "string") {
        void copyText(e.data.text);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [id]);

  /*
   * Hydration race fix: the iframe may send its first height before React
   * attaches the listener above. Ask it to resend, several times.
   */
  useEffect(() => {
    const iframe = ref.current;
    if (!iframe) return;

    const ping = () =>
      iframe.contentWindow?.postMessage({ type: "apx-ping", id }, "*");

    ping();
    const timers = [50, 150, 400, 900, 1800, 3500].map((ms) =>
      window.setTimeout(ping, ms)
    );
    iframe.addEventListener("load", ping);

    return () => {
      timers.forEach(window.clearTimeout);
      iframe.removeEventListener("load", ping);
    };
  }, [id]);

  /* Theme sync (tokens + color-scheme) without reloading the iframe */
  useEffect(() => {
    const iframe = ref.current;
    if (!iframe) return;

    const push = () => {
      const cs = getComputedStyle(document.documentElement);
      const scheme = detectColorScheme();

      iframe.style.colorScheme = scheme;

      const vars = THEME_TOKENS.map((t) => [t, cs.getPropertyValue(t).trim()])
        .filter(([, v]) => v)
        .map(([t, v]) => `${t}:${v}`)
        .join(";");

      iframe.contentWindow?.postMessage(
        {
          type: "apx-theme",
          id,
          css: `:root{${vars}${vars ? ";" : ""}color-scheme:${scheme}}`,
        },
        "*"
      );
    };

    const mo = new MutationObserver(push);
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-theme", "style"],
    });

    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", push);

    iframe.addEventListener("load", push);
    push();
    const themeTimers = [150, 500, 1500].map((ms) =>
      window.setTimeout(push, ms)
    );

    return () => {
      themeTimers.forEach(window.clearTimeout);
      mo.disconnect();
      mq.removeEventListener("change", push);
      iframe.removeEventListener("load", push);
    };
  }, [id]);

  /* Lightbox open-la irukkum bodhu page scroll aaga koodathu */
  useEffect(() => {
    if (!fullscreen) return;
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = previous;
    };
  }, [fullscreen]);

  return (
    /* minHeight: iframe fixed aagum bodhu page jump aagaama irukka */
    <div
      className="post-live-code"
      style={fullscreen ? { minHeight: ref.current?.offsetHeight } : undefined}
    >
      <iframe
        ref={ref}
        title={title}
        srcDoc={srcDoc}
        loading="lazy"
        sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
        allow="clipboard-write"
        className="post-live-code-frame"
        style={{
          width: "100%",
          height,
          border: 0,
          display: "block",
          background: "transparent",
          ...(fullscreen && {
            position: "fixed",
            inset: 0,
            width: "100vw",
            height: "100dvh",
            maxWidth: "none",
            margin: 0,
            borderRadius: 0,
            zIndex: 2147483647,
          }),
        }}
      />

      {zoomed ? <ZoomViewer src={zoomed.src} alt={zoomed.alt} origin={zoomed.origin} start={zoomed.start} onClose={closeZoom} /> : null}
    </div>
  );
}

/* next.config.ts remotePatterns la irukkura hostnames mattum */
const OPTIMIZABLE_HOSTS = [
  "media.alloypress.com",
  "pub-c555bbd45f8b41b3bd6910202b4ee75d.r2.dev",
];

function isOptimizable(url: string): boolean {
  if (url.startsWith("/") && !url.startsWith("//")) {
    return true;
  }

  try {
    return OPTIMIZABLE_HOSTS.includes(new URL(url).hostname);
  } catch {
    return false;
  }
}

type SmartImageProps = {
  src: string;
  alt: string;
  width: number;
  height: number;
  sizes?: string;
  className?: string;
  preload?: boolean;
};

function SmartImage({
  src,
  alt,
  width,
  height,
  sizes,
  className,
  preload = false,
}: SmartImageProps) {
  if (isOptimizable(src)) {
    return (
      <Image
        src={src}
        loader={cfLoader}
        quality={preload ? 75 : 90}
        alt={alt}
        width={width}
        height={height}
        sizes={sizes}
        className={className}
        preload={preload}
        fetchPriority={preload ? "high" : undefined}
      />
    );
  }

  // Only use native img for genuinely unsupported legacy URLs.
  // Do not use this path for the current R2 production images.
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      width={width}
      height={height}
      className={className}
      loading={preload ? "eager" : "lazy"}
      decoding="async"
      fetchPriority={preload ? "high" : undefined}
    />
  );
}

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

function textFromNodes(nodes: any[] = []): string {
  return nodes
    .map((node) => {
      if (node?.text) return node.text;
      if (node?.children) return textFromNodes(node.children);
      if (node?.fields?.text) return node.fields.text;
      return "";
    })
    .join("");
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 80);
}

function getMedia(value: any): any | null {
  if (!value) return null;

  if (typeof value === "object") {
    if (value.media && typeof value.media === "object") return value.media;
    if (value.value && typeof value.value === "object") return value.value;
    return value;
  }

  return null;
}

function mediaUrl(value: any): string | null {
  const media = getMedia(value);

  if (!media) return null;

  return (
    media.url ||
    media.src ||
    media.publicUrl ||
    media.path ||
    media.filename ||
    media.fields?.url ||
    null
  );
}
function getYouTubeVideoId(url: string): string | null {
  try {
    const parsed = new URL(url);

    const hostname = parsed.hostname.replace(/^www\./, "").toLowerCase();

    if (hostname === "youtu.be") {
      return parsed.pathname.slice(1).split("/")[0] || null;
    }

    if (
      hostname === "youtube.com" ||
      hostname === "m.youtube.com" ||
      hostname === "youtube-nocookie.com"
    ) {
      const watchId = parsed.searchParams.get("v");

      if (watchId) {
        return watchId;
      }

      const pathMatch = parsed.pathname.match(
        /^\/(?:embed|shorts|live)\/([^/?#]+)/
      );

      return pathMatch?.[1] || null;
    }

    return null;
  } catch {
    return null;
  }
}

function LiteYouTubeEmbed({
  url,
  title,
}: {
  url: string;
  title: string;
}) {
  const [activated, setActivated] = useState(false);

  const videoId = getYouTubeVideoId(url);

  if (!videoId) {
    return (
      <iframe
        src={url}
        title={title}
        loading="lazy"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        allowFullScreen
      />
    );
  }

  if (activated) {
    return (
      <iframe
        src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(
          videoId
        )}?autoplay=1&rel=0`}
        title={title}
        loading="eager"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        allowFullScreen
      />
    );
  }

  return (
    <button
      type="button"
      className="lite-youtube"
      onClick={() => setActivated(true)}
      aria-label={`Play ${title}`}
    >
      <img
        src={`https://i.ytimg.com/vi/${encodeURIComponent(
          videoId
        )}/hqdefault.jpg`}
        alt=""
        className="lite-youtube-thumbnail"
        loading="lazy"
        decoding="async"
      />

      <span
        className="lite-youtube-play"
        aria-hidden="true"
      >
        <span />
      </span>

      <span className="lite-youtube-label">
        Play video
      </span>
    </button>
  );
}
const BLOCK_NODE_TYPES = new Set([
  "upload",
  "image",
  "block",
  "quote",
  "blockquote",
  "table",
  "list",
  "listitem",
  "list-item",
  "code",
  "codeBlock",
  "horizontalrule",
  "horizontalRule",
  "hr",
  "video",
  "videoEmbed",
  "videoFile",
  "audio",
]);

function isBlockNode(node: any): boolean {
  if (!node) return false;

  if (BLOCK_NODE_TYPES.has(node.type)) {
    return true;
  }

  /*
   * Some custom migrated blocks may be represented as a generic node
   * containing fields.blockType.
   */
  if (node.fields?.blockType) {
    return true;
  }

  return false;
}

function paragraphContainsBlockNode(children: any[]): boolean {
  return children.some((child) => isBlockNode(child));
}

function buildHeadingIndex(
  nodes: any[] = []
): {
  headings: { id: string; text: string; level: 2 }[];
  idsByNode: Map<any, string>;
} {
  const headings: { id: string; text: string; level: 2 }[] = [];
  const idsByNode = new Map<any, string>();
  const usedIds = new Set<string>();

  function walk(items: any[]): void {
    items.forEach((node) => {
      if (!node || typeof node !== "object") return;

      if (node.type === "heading") {
        const rawTag = node.tag || "h2";
        const tag =
          ["h1", "h2", "h3", "h4", "h5", "h6"].includes(rawTag)
            ? rawTag
            : "h2";

        const text = textFromNodes(node.children || []).trim();

        if (text) {
          const baseId = slugify(text) || "section";
          let id = baseId;
          let suffix = 2;

          while (usedIds.has(id)) {
            id = `${baseId}-${suffix}`;
            suffix += 1;
          }

          usedIds.add(id);
          idsByNode.set(node, id);

          // Keep the generated TOC clean: migrated WordPress posts often
          // contain a literal "Table of Contents" H2 that is only an editor
          // artefact. The real TOC is rendered by this page.
          const isGeneratedTocHeading = /^(table\s+of\s+contents|contents)$/i.test(
            text.replace(/[:：]/g, "").trim()
          );

          if (tag === "h2" && !isGeneratedTocHeading) {
            headings.push({
              id,
              text,
              level: 2,
            });
          }
        }
      }

      if (Array.isArray(node.children)) {
        walk(node.children);
      }
    });
  }

  walk(nodes);

  return { headings, idsByNode };
}

function isTldrNode(node: any): boolean {
  return (
    node?.type === "block" &&
    node?.fields?.blockType === "styledBox" &&
    /t[lI];?dr/i.test(node?.fields?.heading || "")
  );
}

function extractSummary(
  nodes: any[] = [],
  excerpt = ""
): string {
  for (const node of nodes) {
    if (
      node?.type === "block" &&
      node?.fields?.blockType === "styledBox"
    ) {
      const heading = node.fields.heading || "";

      if (/t[lI];?dr/i.test(heading)) {
        const richText = Array.isArray(node.fields.bodyRich?.root?.children)
          ? node.fields.bodyRich.root.children
            .map((p: any) => textFromNodes(p?.children || []))
            .join(" ")
            .trim()
          : "";

        return richText || node.fields.text || excerpt;
      }
    }

    if (Array.isArray(node?.children)) {
      const found = extractSummary(node.children, "");

      if (found) {
        return found;
      }
    }
  }

  return excerpt || "A practical AlloyPress breakdown of this article.";
}

function cleanEditorialText(value: unknown): string {
  if (typeof value !== "string") return "";

  let text = value
    // Remove WordPress/editor headings completely before stripping
    // the remaining HTML tags.
    .replace(/<h[1-6][^>]*>[\s\S]*?<\/h[1-6]>/gi, " ")

    // Remove remaining HTML tags.
    .replace(/<[^>]*>/g, " ")

    // Decode common WordPress HTML entities.
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&apos;/gi, "'")
    .replace(/&hellip;/gi, "…")
    .replace(/&#038;/gi, "&")
    .replace(/&#38;/gi, "&")
    .replace(/&#8230;/gi, "…")
    .replace(/&#x26;/gi, "&")
    .replace(/&#x27;/gi, "'")
    .replace(/&#x22;/gi, '"')

    // Normalize whitespace.
    .replace(/\s+/g, " ")
    .trim();

  // Remove migrated WordPress / AI toolbar artifacts.
  text = text.replace(
    /Ask AI which software may suit your team[\s\S]*?(?=TL;DR\s*:|$)/i,
    ""
  );

  text = text.replace(
    /📋\s*Copied!.*?(?:Copy again\s*[✕×x]?|$)/i,
    ""
  );

  // Remove TL;DR label and migrated excerpt markers.
  text = text.replace(/^TL;DR\s*:\s*/i, "");
  text = text.replace(/\s*\[…\]\s*$/i, "");
  text = text.replace(/\s*\[\.\.\.\]\s*$/i, "");
  text = text.replace(/…\s*$/i, "");

  // Clean leading punctuation / whitespace.
  text = text.replace(/^[-–—•\s]+/, "");

  return text.replace(/\s+/g, " ").trim();
}
async function copyText(text: string): Promise<boolean> {
  const value = text.trim();
  if (!value) return false;

  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      // Continue to the legacy fallback below.
    }
  }

  const ta = document.createElement("textarea");
  ta.value = value;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed";
  ta.style.top = "-9999px";
  ta.style.left = "-9999px";
  ta.style.opacity = "0";
  ta.style.pointerEvents = "none";

  document.body.appendChild(ta);

  try {
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, ta.value.length);
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    ta.remove();
  }
}
/* -------------------------------------------------------------------------- */
/* Inline renderer                                                            */
/* -------------------------------------------------------------------------- */

function InlineText({ node }: { node: any }) {
  if (!node) return null;

  if (node.type === "link") {
    const f = node.fields || {};
    const url: string = f.url || node.url || "#";

    const internal = isInternalUrl(url);

    let href = url;

    try {
      if (
        url.includes("staging1.alloypress.com/blogs/") ||
        url.includes("alloypress.com/blogs/")
      ) {
        href = new URL(url).pathname;
      }
    } catch {
      // Keep original URL if parsing fails.
    }

    const attrs = buildLinkAttrs({
      url: addUtm(href),
      linkType: f.linkType,
      newTab: Boolean(f.newTab) || !internal,
      followMode: f.followMode,
      legacyNofollow: f.nofollow,
      sponsored: f.sponsored,
      noopener: f.noopener,
      noreferrer: Boolean(f.noreferrer) || !internal,
    });

    return (
      <a {...attrs} className="post-link">
        {(node.children || []).map((child: any, i: number) => (
          <InlineText key={i} node={child} />
        ))}
      </a>
    );
  }

  if (node.type === "text") {
    const value = node.text || "";
    const format = Number(node.format || 0);

    let content: any = value;

    if (format & 1) {
      content = <strong>{content}</strong>;
    }

    if (format & 2) {
      content = <em>{content}</em>;
    }

    if (format & 4) {
      content = <s>{content}</s>;
    }

    if (format & 8) {
      content = <u>{content}</u>;
    }

    if (format & 16) {
      content = (
        <code className="inline-code">
          {content}
        </code>
      );
    }

    if (format & 32) {
      content = <sub>{content}</sub>;
    }

    if (format & 64) {
      content = <sup>{content}</sup>;
    }
    return <span>{content}</span>;
  }

  return null;
}

function hasRichBody(value: any): boolean {
  return (
    Array.isArray(value?.root?.children) &&
    textFromNodes(value.root.children).trim().length > 0
  );
}

function renderRichNode(node: any, key: number): ReactNode {
  if (!node) return null;

  if (node.type === "linebreak") return <br key={key} />;

  if (node.type === "list") {
    const Tag = node.listType === "number" ? "ol" : "ul";

    return (
      <Tag key={key}>
        {(node.children || []).map((item: any, i: number) => {
          // Nested list irundha extra bullet-a hide pannum
          const nestedOnly = item.children?.[0]?.type === "list";

          return (
            <li key={i} style={nestedOnly ? { listStyle: "none" } : undefined}>
              {(item.children || []).map(renderRichNode)}
            </li>
          );
        })}
      </Tag>
    );
  }

  return <InlineText key={key} node={node} />;
}

function StyledBoxRichBody({ value }: { value: any }) {
  const blocks = Array.isArray(value?.root?.children)
    ? value.root.children
    : [];

  return (
    <>
      {blocks.map((block: any, i: number) =>
        block.type === "list" ? (
          renderRichNode(block, i)
        ) : (
          <p key={i}>{(block.children || []).map(renderRichNode)}</p>
        )
      )}
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Main Lexical renderer                                                      */
/* -------------------------------------------------------------------------- */

function isArticleHtml(code: string): boolean {
  const html = code.trim();

  if (!html) return false;

  const articleTags = [
    /<table\b/i,
    /<h[1-6]\b/i,
    /<p\b/i,
    /<ul\b/i,
    /<ol\b/i,
    /<blockquote\b/i,
    /<figure\b/i,
    /<section\b/i,
    /<article\b/i,
  ];

  const matches = articleTags.filter((pattern) =>
    pattern.test(html)
  ).length;

  return matches >= 2 || /<table\b/i.test(html);
}

function cleanArticleHtmlBase(code: string): string {
  return code
    // Never allow executable JavaScript from migrated article HTML.
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, "")
    .replace(/<object\b[^>]*>[\s\S]*?<\/object>/gi, "")
    .replace(/<embed\b[^>]*>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(['"])[\s\S]*?\1/gi, "")
    .replace(/\son[a-z]+\s*=\s*[^\s>]+/gi, "")
    .replace(/javascript\s*:/gi, "")
    .replace(/<img\b(?![^>]*\sloading\s*=)/gi, '<img loading="lazy" decoding="async"');
}

function cleanArticleHtml(code: string): string {
  return addUtmToHtml(cleanArticleHtmlBase(code));
}

/*
 * Single decision point for ALL html coming from Payload
 * (Lexical code node, Code block, htmlContent block).
 */
function HtmlBlock({
  code,
  title = "HTML preview",
}: {
  code: string;
  title?: string;
}) {
  if (!code.trim()) return null;

  // 1. Real FAQ markup -> native accordion
  if (FAQ_RE.test(code)) {
    const faqs = extractFaqs(code);
    if (faqs.length > 0) {
      return <FaqAccordion faqs={faqs} />;
    }
  }

  // 2. Legacy widgets -> inline (site CSS + delegated listener handle them)
  if (isLegacyWidget(code)) {
    return (
      <div
        className="post-html-content"
        dangerouslySetInnerHTML={{ __html: cleanArticleHtml(code) }}
      />
    );
  }

  // 2b. Script-free data-copy / data-toggle widgets -> inline
  //     (handled by the delegated listener in ArticleRenderer)
  if (DATA_ACTION_RE.test(code) && !INTERACTIVE_RE.test(code)) {
    return (
      <div
        className="post-html-content"
        dangerouslySetInnerHTML={{ __html: cleanArticleHtml(code) }}
      />
    );
  }

  // 3. Script / inline handlers -> isolated sandboxed iframe
  if (isInteractiveHtml(code)) {
    return <SandboxedHtml html={code} title="Interactive widget" />;
  }

  // 4. Normal article HTML (tables, paragraphs...) -> inline for SEO
  if (isArticleHtml(code)) {
    return (
      <div
        className="post-html-content"
        dangerouslySetInnerHTML={{ __html: cleanArticleHtml(code) }}
      />
    );
  }

  // 5. Everything else (HTML demos) -> sandboxed iframe
  return <SandboxedHtml html={code} title={title} />;
}

function isInlineArticleTocList(node: any): boolean {
  if (!node || node.type !== "list") return false;

  const items = Array.isArray(node.children) ? node.children : [];
  if (!items.length) return false;

  let linkedItems = 0;
  let totalItems = 0;

  for (const item of items) {
    if (!item || !Array.isArray(item.children)) continue;
    totalItems += 1;

    const hasInternalAnchor = item.children.some((child: any) => {
      const href = child?.fields?.url || child?.url || "";
      return child?.type === "link" && typeof href === "string" && href.startsWith("#");
    });

    if (hasInternalAnchor) linkedItems += 1;
  }

  return totalItems > 0 && linkedItems === totalItems;
}

function RenderNode({
  node,
  index,
  headingIds,
}: {
  node: any;
  index: number;
  headingIds?: Map<any, string>;
}) {
  if (!node) return null;

  const type = node.type;

  /* ---------------------------------------------------------------------- */
  /* Inline nodes                                                            */
  /* ---------------------------------------------------------------------- */

  if (type === "text" || type === "link") {
    return <InlineText node={node} />;
  }

  /* ---------------------------------------------------------------------- */
  /* Paragraph                                                               */
  /* ---------------------------------------------------------------------- */

  if (type === "paragraph") {
    const children = Array.isArray(node.children)
      ? node.children
      : [];

    const text = textFromNodes(children).trim();

    if (!text && !children.some(isBlockNode)) {
      return null;
    }

    if (/^📋\s*Copied!/i.test(text)) {
      return null;
    }

    if (/^Table of Contents/i.test(text)) {
      return null;
    }

    if (paragraphContainsBlockNode(children)) {
      return (
        <>
          {children.map((child: any, i: number) => (
            <RenderNode
              key={`${index}-${i}`}
              node={child}
              index={i}
              headingIds={headingIds}
            />
          ))}
        </>
      );
    }

    const format = node.format;
    const isFaqQuestion = node.__faqQuestion === true;

    return (
      <p
        className={`post-p${isFaqQuestion ? " post-faq-question" : ""}`}
        style={
          format && format !== ""
            ? { textAlign: format as any }
            : undefined
        }
      >
        {children.map((child: any, i: number) => (
          <RenderNode
            key={`${index}-${i}`}
            node={child}
            index={i}
            headingIds={headingIds}
          />
        ))}
      </p>
    );
  }

  /* ---------------------------------------------------------------------- */
  /* Heading                                                                 */
  /* ---------------------------------------------------------------------- */

  if (type === "heading") {
    const text = textFromNodes(
      node.children || []
    ).trim();

    if (!text) return null;

    const id =
      headingIds?.get(node) ||
      slugify(text) ||
      "section";

    const tag =
      ["h1", "h2", "h3", "h4", "h5", "h6"].includes(
        node.tag
      )
        ? node.tag
        : "h2";

    const Tag = tag === "h1" ? "h2" : tag;

    return (
      <Tag
        id={id}
        className={`post-${Tag}`}
      >
        {(node.children || []).map(
          (child: any, i: number) => (
            <RenderNode
              key={i}
              node={child}
              index={i}
              headingIds={headingIds}
            />
          )
        )}
      </Tag>
    );
  }

  /* ---------------------------------------------------------------------- */
  /* Lists                                                                   */
  /* ---------------------------------------------------------------------- */

  if (type === "list") {
    const Tag =
      node.listType === "number" ||
        node.tag === "ol"
        ? "ol"
        : "ul";

    const items = node.children || [];

    const isToc = isInlineArticleTocList(node);

    return (
      <Tag className={`post-list${isToc ? " post-inline-toc" : ""}`}>
        {items.map(
          (item: any, i: number) => (
            <li key={i}>
              {(item.children || []).map(
                (child: any, j: number) => (
                  <RenderNode
                    key={j}
                    node={child}
                    index={j}
                    headingIds={headingIds}
                  />
                )
              )}
            </li>
          )
        )}
      </Tag>
    );
  }

  if (
    type === "listitem" ||
    type === "list-item"
  ) {
    return (
      <li>
        {(node.children || []).map(
          (child: any, i: number) => (
            <RenderNode
              key={i}
              node={child}
              index={i}
              headingIds={headingIds}
            />
          )
        )}
      </li>
    );
  }

  /* ---------------------------------------------------------------------- */
  /* Images / uploads                                                        */
  /* ---------------------------------------------------------------------- */

  if (
    type === "upload" ||
    type === "image"
  ) {
    const media = getMedia(
      node.value ||
      node.fields?.media ||
      node.fields?.value ||
      node.media ||
      node.fields?.image ||
      node.image
    );

    const url = mediaUrl(media);

    if (!url) return null;

    const f = node.fields || {};

    const imageEl = (
      <SmartImage
        src={url}
        alt={
          media?.alt ||
          media?.title ||
          "AlloyPress article image"
        }
        width={media?.width || 1200}
        height={media?.height || 800}
        sizes="(max-width: 820px) 100vw, 720px"
      />
    );

    return (
      <figure className="post-figure">
        <div
          className="post-image-frame"
          data-zoom-src={f.linkUrl ? undefined : url}
        >
          {f.linkUrl ? (
            <a
              {...buildLinkAttrs({
                url: addUtm(f.linkUrl),
                newTab: f.openInNewTab !== false,
                followMode: f.followMode,
                sponsored: f.sponsored,
              })}
              title={f.linkUrl}
              className="post-image-link"
            >
              {imageEl}
            </a>
          ) : (
            imageEl
          )}
        </div>

        {media?.caption ? (
          <figcaption
            dangerouslySetInnerHTML={{
              __html: cleanArticleHtml(String(media.caption)),
            }}
          />
        ) : null}
      </figure>
    );
  }

  /* ---------------------------------------------------------------------- */
  /* Quote                                                                   */
  /* ---------------------------------------------------------------------- */

  if (
    type === "quote" ||
    type === "blockquote"
  ) {
    return (
      <blockquote className="post-quote">
        {(node.children || []).map(
          (child: any, i: number) => (
            <RenderNode
              key={i}
              node={child}
              index={i}
              headingIds={headingIds}
            />
          )
        )}
      </blockquote>
    );
  }

  /* ---------------------------------------------------------------------- */
  /* Executable Code (native Lexical code node)                              */
  /* ---------------------------------------------------------------------- */

  if (
    type === "code" ||
    type === "codeBlock"
  ) {
    const fields = node.fields || node;

    const code =
      typeof fields.code === "string"
        ? fields.code
        : textFromNodes(node.children || []);

    const language = String(
      fields.language ||
      node.language ||
      fields.lang ||
      node.lang ||
      "plaintext"
    ).toLowerCase();

    if (!code.trim()) {
      return null;
    }

    const normalizedLanguage =
      language === "html5"
        ? "html"
        : language === "htmlmixed"
          ? "html"
          : language === "javascript"
            ? "js"
            : language === "ecmascript"
              ? "js"
              : language === "typescript"
                ? "ts"
                : language;

    if (normalizedLanguage === "html") {
      return <HtmlBlock code={code} />;
    }

    if (normalizedLanguage === "css") {
      return <SandboxedHtml html={cssPreviewHtml(code)} title="CSS preview" />;
    }

    if (normalizedLanguage === "js") {
      return (
        <SandboxedHtml html={jsPreviewHtml(code)} title="JavaScript preview" />
      );
    }

    return (
      <div className="post-code">
        <pre>
          <code>{code}</code>
        </pre>
      </div>
    );
  }

  /* ---------------------------------------------------------------------- */
  /* Table                                                                   */
  /* ---------------------------------------------------------------------- */

  if (type === "table") {
    const rows = Array.isArray(node.children) ? node.children : [];
    const columnCount = rows.reduce(
      (max: number, row: any) =>
        Math.max(max, Array.isArray(row?.children) ? row.children.length : 0),
      0
    );

    return (
      <div className="table-scroll">
        <table className="post-table">
          {columnCount > 0 ? (
            <colgroup>
              <col className="table-label-col" />
              {Array.from({ length: Math.max(columnCount - 1, 0) }).map((_, i) => (
                <col key={i} />
              ))}
            </colgroup>
          ) : null}
          <tbody>
            {rows.map(
              (row: any, r: number) => (
                <tr key={r}>
                  {(row.children || []).map(
                    (cell: any, c: number) => {
                      const Cell =
                        cell.headerState || r === 0
                          ? "th"
                          : "td";

                      return (
                        <Cell
                          key={c}
                          className={`${cell.headerState ? "table-head" : ""}${c === 0 ? " table-label-cell" : ""}`.trim()}
                        >
                          {(cell.children || []).map(
                            (
                              child: any,
                              i: number
                            ) => (
                              <RenderNode
                                key={i}
                                node={child}
                                index={i}
                                headingIds={headingIds}
                              />
                            )
                          )}
                        </Cell>
                      );
                    }
                  )}
                </tr>
              )
            )}
          </tbody>
        </table>
      </div>
    );
  }

  /* ---------------------------------------------------------------------- */
  /* Horizontal rule                                                         */
  /* ---------------------------------------------------------------------- */

  if (
    type === "horizontalrule" ||
    type === "horizontalRule" ||
    type === "hr"
  ) {
    return (
      <hr className="post-rule" />
    );
  }

  /* ---------------------------------------------------------------------- */
  /* Line break                                                              */
  /* ---------------------------------------------------------------------- */

  if (
    type === "linebreak" ||
    type === "lineBreak"
  ) {
    return <br />;
  }

  /* ---------------------------------------------------------------------- */
  /* Custom blocks                                                           */
  /* ---------------------------------------------------------------------- */

  if (type === "block") {
    const fields = node.fields || {};
    const blockType =
      fields.blockType ||
      node.blockType;

    if (blockType === "htmlContent") {
      const html =
        typeof fields.html === "string"
          ? fields.html
          : "";

      if (!html.trim()) {
        return null;
      }

      return <HtmlBlock code={html} title="HTML content" />;
    }

    /* Styled box */
    if (blockType === "styledBox") {
      const heading =
        fields.heading || "";

      const body =
        fields.text || "";

      const richBody = hasRichBody(fields.bodyRich);

      return (
        <aside className="styled-box">
          {heading ? (
            <div className="styled-box-label">
              {heading}
            </div>
          ) : null}

          {(richBody || body) ? (
            <div className="styled-box-body">
              {body ? <p>{body}</p> : null}
              {richBody ? <StyledBoxRichBody value={fields.bodyRich} /> : null}
            </div>
          ) : null}
        </aside>
      );
    }

    /* FAQ block */
    if (blockType === "faq") {
      const items = Array.isArray(fields.items) ? fields.items : [];

      const faqs = items
        .map((it: any) => {
          const q = String(it?.question || "").trim();
          const rich = hasRichBody(it?.answerRich);

          // plain text (for filtering / fallback)
          const a = rich
            ? it.answerRich.root.children
              .map((p: any) => textFromNodes(p?.children || []))
              .join(" ")
              .trim()
            : String(it?.answer || "").trim();

          return {
            q,
            a,
            aNode: rich ? <StyledBoxRichBody value={it.answerRich} /> : undefined,
          };
        })
        .filter((f: { q: string; a: string }) => f.q && f.a);

      if (!faqs.length) return null;

      return <FaqAccordion faqs={faqs} />;
    }

    /* Raw code / HTML / CSS / JS block
       (Payload's built-in CodeBlock saves blockType as "Code") */
    if (String(blockType).toLowerCase() === "code") {
      const code =
        typeof fields.code === "string"
          ? fields.code
          : typeof node.code === "string"
            ? node.code
            : textFromNodes(node.children || []);

      const rawLanguage =
        fields.language ||
        node.language ||
        fields.lang ||
        node.lang ||
        "plaintext";

      const language = String(rawLanguage)
        .toLowerCase()
        .trim();

      if (!code.trim()) {
        return null;
      }

      /* HTML */
      if (
        language === "html" ||
        language === "html5" ||
        language === "htmlmixed"
      ) {
        return <HtmlBlock code={code} />;
      }

      /* CSS */
      if (language === "css") {
        return (
          <SandboxedHtml html={cssPreviewHtml(code)} title="CSS preview" />
        );
      }

      /* JavaScript */
      if (
        language === "js" ||
        language === "javascript" ||
        language === "ecmascript"
      ) {
        return (
          <SandboxedHtml
            html={jsPreviewHtml(code)}
            title="JavaScript preview"
          />
        );
      }

      /* Other languages -> normal code display */
      return (
        <div className="post-code">
          <pre>
            <code>{code}</code>
          </pre>
        </div>
      );
    }

    /* CTA */
    if (blockType === "ctaButton") {
      const href = addUtm(fields.url || "#");

      const external = /^https?:\/\//i.test(href);

      const alignment =
        fields.alignment === "center"
          ? "center"
          : fields.alignment === "right"
            ? "flex-end"
            : "flex-start";

      return (
        <div
          className="cta-wrap"
          style={{
            display: "flex",
            justifyContent: alignment,
            width: "100%",
          }}
        >
          <a
            href={href}
            className="article-cta"
            target={fields.openInNewTab || external ? "_blank" : undefined}
            rel={fields.openInNewTab || external ? "noopener noreferrer" : undefined}
            style={{
              background: fields.backgroundColor,
              color: fields.textColor,
              borderColor: fields.borderColor,
              borderWidth: fields.borderWidth,
              borderStyle: fields.borderStyle,
              borderRadius: fields.borderRadius,
              fontSize: fields.fontSize,
              fontWeight: fields.fontWeight,
              fontStyle: fields.italic ? "italic" : undefined,
              textDecoration: fields.underline ? "underline" : undefined,
              textTransform: fields.textTransform,
              letterSpacing: fields.letterSpacing,
              padding: fields.padding,
              minWidth: fields.minWidth,
              ["--cta-hover-bg" as any]: fields.hoverBackgroundColor,
              ["--cta-hover-color" as any]: fields.hoverTextColor,
            }}
          >
            {fields.label || "Try this tool →"}
          </a>
        </div>
      );
    }

    /* YouTube / video embed */
    if (blockType === "videoEmbed") {
      const url =
        typeof fields.url === "string"
          ? fields.url.trim()
          : "";

      if (!url) return null;

      const title =
        fields.caption ||
        "AlloyPress article video";

      return (
        <figure className="post-video">
          <div className="post-video-frame">
            <LiteYouTubeEmbed
              url={url}
              title={title}
            />
          </div>

          {fields.caption ? (
            <figcaption>
              {fields.caption}
            </figcaption>
          ) : null}
        </figure>
      );
    }

    /* Image slider */
    if (blockType === "imageSlider") {
      const slides = (Array.isArray(fields.images) ? fields.images : [])
        .map((item: any) => {
          const media = getMedia(item);
          const url = mediaUrl(media);
          return url
            ? {
              url,
              alt: media.alt || "",
              caption: media.alt || fields.caption || "",
              width: media.width || 1200,
              height: media.height || 1200,
            }
            : null;
        })
        .filter(Boolean);

      return slides.length ? <ImageSlider slides={slides as any} /> : null;
    }

    /* Uploaded video */
    if (blockType === "videoFile") {
      const media = getMedia(fields.video);

      const url = mediaUrl(media);

      if (!url) return null;

      return (
        <figure className="post-video">
          <div className="post-video-frame">
            <video
              controls
              preload="metadata"
              playsInline
              src={url}
            >
              Your browser does not support
              the video element.
            </video>
          </div>

          {fields.caption ? (
            <figcaption>
              {fields.caption}
            </figcaption>
          ) : null}
        </figure>
      );
    }

    /* Audio */
    if (blockType === "audio") {
      const media = getMedia(fields.audio);

      const url = mediaUrl(media);

      if (!url) return null;

      return (
        <figure className="post-audio">
          {fields.title ? (
            <div className="post-audio-title">
              {fields.title}
            </div>
          ) : null}

          <audio
            controls
            preload="none"
            src={url}
          >
            Your browser does not support
            the audio element.
          </audio>

          {fields.caption ? (
            <figcaption>
              {fields.caption}
            </figcaption>
          ) : null}
        </figure>
      );
    }

    /*
     * Future/custom blocks:
     * keep their children instead of silently
     * deleting article content.
     */
    if (Array.isArray(node.children)) {
      return (
        <div className="unknown-block">
          {node.children.map(
            (child: any, i: number) => (
              <RenderNode
                key={i}
                node={child}
                index={i}
                headingIds={headingIds}
              />
            )
          )}
        </div>
      );
    }

    return null;
  }

  /* ---------------------------------------------------------------------- */
  /* Generic children                                                        */
  /* ---------------------------------------------------------------------- */

  if (Array.isArray(node.children)) {
    return (
      <>
        {node.children.map(
          (child: any, i: number) => (
            <RenderNode
              key={i}
              node={child}
              index={i}
              headingIds={headingIds}
            />
          )
        )}
      </>
    );
  }

  return null;
}


function normalizeArticleContent(nodes: any[] = []): any[] {
  const normalized: any[] = [];
  let inFaqSection = false;

  nodes.forEach((node: any) => {
    if (!node || typeof node !== "object") return;

    if (
      node.type === "paragraph" &&
      (!Array.isArray(node.children) || node.children.length === 0)
    ) {
      return;
    }

    if (node.type === "paragraph") {
      const inlineChildren: any[] = [];
      const paragraphText = textFromNodes(node.children || []).trim();
      const faqQuestion = inFaqSection && /\?\s*$/.test(paragraphText);

      (node.children || []).forEach((child: any) => {
        if (isBlockNode(child)) {
          if (inlineChildren.length) {
            normalized.push({
              ...node,
              ...(faqQuestion ? { __faqQuestion: true } : {}),
              children: [...inlineChildren],
            });
            inlineChildren.length = 0;
          }

          normalized.push(child);
        } else {
          inlineChildren.push(child);
        }
      });

      if (inlineChildren.length) {
        normalized.push({
          ...node,
          ...(faqQuestion ? { __faqQuestion: true } : {}),
          children: inlineChildren,
        });
      }

      return;
    }

    if (node.type === "heading") {
      const headingText = textFromNodes(node.children || []).trim();
      const headingTag = node.tag || "h2";

      if (/^h[1-6]$/i.test(headingTag)) {
        if (/frequently asked questions|^faq$/i.test(headingText)) {
          inFaqSection = true;
        } else if (headingTag.toLowerCase() === "h2") {
          inFaqSection = false;
        }
      }
    }

    if (Array.isArray(node.children)) {
      normalized.push({
        ...node,
        children: node.children.filter(
          (child: any) => child && typeof child === "object"
        ),
      });
      return;
    }

    normalized.push(node);
  });

  return normalized;
}

/* -------------------------------------------------------------------------- */
/* Article renderer                                                           */
/* -------------------------------------------------------------------------- */

function ArticleRenderer({
  content,
  headingIds,
  afterTldr,
  afterSection2,
  onImageClick,
}: {
  content: any;
  headingIds: Map<any, string>;
  afterTldr?: ReactNode;
  afterSection2?: ReactNode;
  onImageClick?: (slides: LightboxSlide[], index: number) => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const onImageClickRef = useRef(onImageClick);
  onImageClickRef.current = onImageClick;

  const children = normalizeArticleContent(content?.root?.children || []);

  const tldrIndex = children.findIndex(isTldrNode);

  const h2Indexes = children.flatMap((node: any, index: number) => {
    const tag = String(node?.tag || "h2").toLowerCase();

    return node?.type === "heading" && tag === "h2"
      ? [index]
      : [];
  });

  // In-article ads: after section 1 (before the 2nd H2) and after section 3
  // (before the 4th H2). Under 600 words only the first one is used.
  const articleWordCount = textFromNodes(children)
    .split(/\s+/)
    .filter(Boolean).length;

  const adIndexes = [
    h2Indexes[1],
    articleWordCount >= 600 ? h2Indexes[3] : undefined,
  ].filter((index): index is number => index !== undefined);

  // Partner card for tablet / phone: after section 2 (before the 3rd H2)
  const section2EndIndex = h2Indexes[2];


  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const onClick = async (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target) return;

      /* ============================================================
 * Image lightbox: article images only, never linked images
 * ============================================================ */
      const clickedImg = target.closest<HTMLImageElement>("img");

      if (clickedImg && root.contains(clickedImg) && onImageClickRef.current) {
        const isZoomable = (img: HTMLImageElement) => {
          if (img.closest("a, button, .lite-youtube, .post-live-code")) return false;
          const inFigure = img.closest(".post-image-frame[data-zoom-src]");
          const inHtml = img.closest(".post-html-content");
          if (!inFigure && !inHtml) return false;
          return (img.naturalWidth || img.width) >= 200;
        };

        if (isZoomable(clickedImg)) {
          e.preventDefault();

          const images = Array.from(root.querySelectorAll<HTMLImageElement>("img")).filter(isZoomable);

          const slides: LightboxSlide[] = images.map((img) => {
            const frame = img.closest<HTMLElement>("[data-zoom-src]");
            const caption = img.closest("figure")?.querySelector("figcaption")?.textContent?.trim();
            return {
              src: frame?.dataset.zoomSrc || img.currentSrc || img.src,
              alt: img.alt || "",
              description: caption || undefined,
            };
          });

          onImageClickRef.current(slides, Math.max(0, images.indexOf(clickedImg)));
          return;
        }
      }

      /* ============================================================
       * Generic script-free copy button: data-copy / data-copy-target
       *
       *   <div data-copy-scope>
       *     <pre class="x">text...</pre>
       *     <button data-copy-target=".x">Copy</button>
       *   </div>
       *
       *   <button data-copy="literal text">Copy</button>
       *
       * The old reference gallery keeps its own handler below.
       * ============================================================ */
      const dataCopyTrigger = target.closest<HTMLElement>(
        "[data-copy], [data-copy-target]"
      );

      if (
        dataCopyTrigger &&
        root.contains(dataCopyTrigger) &&
        !dataCopyTrigger.closest(".apx-reference-gallery")
      ) {
        let text = dataCopyTrigger.dataset.copy ?? "";
        const selector = dataCopyTrigger.dataset.copyTarget;

        if (!text && selector) {
          try {
            const scope =
              dataCopyTrigger.closest<HTMLElement>("[data-copy-scope]") ||
              root;

            const el = scope.querySelector<HTMLElement>(selector);

            text =
              el instanceof HTMLTextAreaElement
                ? el.value
                : el?.textContent || "";
          } catch {
            text = "";
          }
        }

        text = text.trim();

        if (!text) return;

        const ok = await copyText(text);

        const original =
          dataCopyTrigger.dataset.label ??
          dataCopyTrigger.textContent ??
          "Copy";

        dataCopyTrigger.dataset.label = original;
        dataCopyTrigger.textContent = ok ? "Copied!" : "Copy failed";

        window.setTimeout(() => {
          dataCopyTrigger.textContent = original;
        }, 1600);

        return;
      }

      /* ============================================================
       * Generic script-free toggle: data-toggle="<css selector>"
       *
       *   <button data-toggle="#more">Show more</button>
       *   <div id="more" hidden>...</div>
       * ============================================================ */
      const dataToggleTrigger = target.closest<HTMLElement>("[data-toggle]");

      if (dataToggleTrigger && root.contains(dataToggleTrigger)) {
        try {
          const scope =
            dataToggleTrigger.closest<HTMLElement>("[data-copy-scope]") ||
            root;

          const el = scope.querySelector<HTMLElement>(
            dataToggleTrigger.dataset.toggle || ""
          );

          if (el) {
            el.hidden = !el.hidden;
            dataToggleTrigger.setAttribute(
              "aria-expanded",
              String(!el.hidden)
            );
          }
        } catch {
          // Invalid selector from editor content: ignore.
        }

        return;
      }

      /* ============================================================
       * Prompt Challenge widget
       * ============================================================ */
      const promptChallenge = target.closest<HTMLElement>(
        ".apx-prompt-challenge"
      );

      if (promptChallenge && root.contains(promptChallenge)) {
        const promptButton = target.closest<HTMLButtonElement>(
          ".apx-pc-btn"
        );

        if (promptButton && promptChallenge.contains(promptButton)) {
          const isBetter = promptButton.textContent
            ?.toLowerCase()
            .includes("refined");

          const promptBox = target.closest<HTMLElement>(".prompt-box");

          if (promptBox && root.contains(promptBox)) {
            const toggleButton = target.closest<HTMLButtonElement>(".toggle-btn");

            if (toggleButton && promptBox.contains(toggleButton)) {
              const promptContent =
                promptBox.querySelector<HTMLElement>(".prompt-content");

              if (!promptContent) return;

              const isOpen = !promptContent.hidden;

              promptContent.hidden = isOpen;

              promptBox.classList.toggle("is-open", !isOpen);
              toggleButton.classList.toggle("active", !isOpen);

              toggleButton.setAttribute(
                "aria-expanded",
                String(!isOpen)
              );

              return;
            }
          }

          const panelName = isBetter ? "better" : "first";

          promptChallenge
            .querySelectorAll<HTMLElement>(".apx-pc-panel")
            .forEach((panel) => {
              panel.classList.toggle(
                "active",
                panel.id === `apx-pc-${panelName}`
              );
            });

          promptChallenge
            .querySelectorAll<HTMLButtonElement>(".apx-pc-btn")
            .forEach((button) => {
              button.classList.toggle(
                "active",
                button === promptButton
              );
            });

          return;
        }
      }
      /*
       * ============================================================
       * 1. Generic HTML article widgets (legacy, class-based)
       * ============================================================
       */
      const bikeWidget = target.closest<HTMLElement>(".apx-bike-widget");

      if (bikeWidget && root.contains(bikeWidget)) {
        /* Image / Prompt tabs */
        const bikeTab = target.closest<HTMLButtonElement>(
          ".apx-bike-tab-btn"
        );

        if (bikeTab && bikeWidget.contains(bikeTab)) {
          const name = bikeTab.textContent?.toLowerCase().includes("prompt")
            ? "prompt"
            : "image";

          bikeWidget
            .querySelectorAll<HTMLElement>(".apx-bike-panel")
            .forEach((panel) => {
              panel.classList.toggle(
                "active",
                panel.dataset.apxBikePanel === name
              );
            });

          bikeWidget
            .querySelectorAll<HTMLButtonElement>(".apx-bike-tab-btn")
            .forEach((button) => {
              button.classList.toggle("active", button === bikeTab);
            });

          return;
        }

        /* Copy Prompt */
        const bikeCopyBtn = target.closest<HTMLButtonElement>(
          ".apx-bike-copy-btn"
        );

        if (bikeCopyBtn && bikeWidget.contains(bikeCopyBtn)) {
          const promptBox = bikeWidget.querySelector<HTMLElement>(
            ".apx-bike-prompt-box"
          );

          const text = promptBox?.textContent?.trim() || "";

          if (!text) {
            console.warn(
              "[AlloyPress] Copy Prompt: prompt text not found."
            );
            return;
          }

          const copied = await copyText(text);

          if (!copied) {
            bikeCopyBtn.innerHTML = "⚠️ Copy Failed";
            window.setTimeout(() => {
              bikeCopyBtn.innerHTML = "📋 Copy Prompt";
            }, 1800);
            return;
          }

          bikeCopyBtn.innerHTML = "✓ Copied!";
          bikeCopyBtn.classList.add("copied");

          window.setTimeout(() => {
            bikeCopyBtn.innerHTML = "📋 Copy Prompt";
            bikeCopyBtn.classList.remove("copied");
          }, 1800);

          return;
        }
      }
      const promptBox = target.closest<HTMLElement>(".prompt-box");

      if (promptBox && root.contains(promptBox)) {
        const toggleBtn = target.closest<HTMLButtonElement>(".toggle-btn");

        if (toggleBtn && promptBox.contains(toggleBtn)) {
          const isOpen = promptBox.classList.toggle("open");

          toggleBtn.setAttribute(
            "aria-expanded",
            String(isOpen)
          );

          return;
        }

        const copyBtn = target.closest<HTMLButtonElement>(".copy-btn");

        if (copyBtn && promptBox.contains(copyBtn)) {
          const promptContent =
            promptBox.querySelector<HTMLElement>(".prompt-content");

          const text = promptContent?.textContent?.trim() || "";

          if (!text) return;

          const copied = await copyText(text);

          if (copied) {
            const originalText = copyBtn.textContent || "Copy";

            copyBtn.textContent = "Copied!";

            window.setTimeout(() => {
              copyBtn.textContent = originalText;
            }, 1500);
          }

          return;
        }
      }
      /*
       * ============================================================
       * 2. Existing reference gallery functionality
       * ============================================================
       */
      const gallery = target.closest<HTMLElement>(".apx-reference-gallery");
      if (!gallery || !root.contains(gallery)) return;

      /* Prompt toggle */
      const toggle = target.closest<HTMLElement>(".apx-prompt-toggle");
      if (toggle) {
        const isActive = toggle.classList.toggle("active");
        const panel = gallery.querySelector<HTMLElement>(
          ".apx-prompt-panel, .apx-prompt-box, .apx-prompt-content"
        );
        if (panel) {
          panel.classList.toggle("active", isActive);
          panel.classList.toggle("open", isActive);
          panel.style.display = isActive ? "block" : "none";
        }
        return;
      }

      /* 2. Copy button */
      const copyBtn = target.closest<HTMLElement>("[class*='copy'], [data-copy]");
      if (copyBtn && gallery.contains(copyBtn)) {
        const promptEl = gallery.querySelector<HTMLElement>(
          "[class*='prompt-text'], [class*='prompt-content'], pre, textarea"
        );
        const text = (
          copyBtn.dataset.copy ??
          (promptEl as HTMLTextAreaElement)?.value ??
          promptEl?.textContent ??
          ""
        ).trim();
        if (!text) return;

        const copied = await copyText(text);
        if (!copied) {
          copyBtn.textContent = "Copy failed";
          window.setTimeout(() => {
            copyBtn.textContent = "Copy";
          }, 1500);
          return;
        }

        const original = copyBtn.textContent;
        copyBtn.textContent = "Copied ✓";
        window.setTimeout(() => (copyBtn.textContent = original), 1500);
        return;
      }

      /* 3. Thumbnails */
      const thumb = target.closest<HTMLElement>("[class*='thumb']");
      if (thumb) {
        const thumbImg = thumb.querySelector("img");
        const mainImg = gallery.querySelector<HTMLImageElement>(".apx-ref-main img");
        if (thumbImg && mainImg) {
          mainImg.src = thumbImg.src;
          mainImg.alt = thumbImg.alt;
          gallery
            .querySelectorAll("[class*='thumb']")
            .forEach((t) => t.classList.remove("active"));
          thumb.classList.add("active");
        }
      }
    };

    root.addEventListener("click", onClick);
    return () => root.removeEventListener("click", onClick);
  }, []);


  return (
    <div className="post-content" ref={rootRef}>
      {children.map((node: any, i: number) => (
        <Fragment key={i}>
          {adIndexes.includes(i) && (
            <AdSenseInArticle
              slot={
                adIndexes.indexOf(i) === 0
                  ? process.env.NEXT_PUBLIC_ADSENSE_ARTICLE_SLOT_1 || ""
                  : process.env.NEXT_PUBLIC_ADSENSE_ARTICLE_SLOT_2 || ""
              }
            />
          )}

          {i === section2EndIndex && afterSection2 ? afterSection2 : null}

          <RenderNode
            node={node}
            index={i}
            headingIds={headingIds}
          />

          {i === tldrIndex && afterTldr ? (
            <div className="ap-slot-after-tldr">{afterTldr}</div>
          ) : null}
        </Fragment>
      ))}
    </div>
  );

}
/* -------------------------------------------------------------------------- */
/* Image slot carousel (2+ enabled posters)                                   */
/* -------------------------------------------------------------------------- */

const SLOT_AUTOPLAY_MS = 15000;

function ImageSlotCarousel({
  slot,
  device,
}: {
  slot: ImageSlot | null;
  device: "desktop" | "tablet" | "mobile";
}) {
  const slides = slot?.slides;

  if (!slides || slides.length < 2) {
    return <PostImageSlot slot={slot} device={device} />;
  }

  return <SlotCarousel slides={slides} device={device} />;
}

function SlotCarousel({
  slides,
  device,
}: {
  slides: ImageSlot[];
  device: "desktop" | "tablet" | "mobile";
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef(0);
  const pausedUntilRef = useRef(0);
  const [active, setActive] = useState(0);
  // <PostImageSlot> hides the variant that does not belong to this viewport,
  // so dots / autoplay only run while this carousel is really visible.
  const [visible, setVisible] = useState(false);

  const goTo = useCallback((index: number) => {
    const el = trackRef.current;
    if (!el) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    el.scrollTo({
      left: index * el.clientWidth,
      behavior: reduce ? "auto" : "smooth",
    });
  }, []);

  const pause = useCallback((ms: number) => {
    pausedUntilRef.current = Date.now() + ms;
  }, []);

  /* visibility + keep the current slide aligned when the width changes */
  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;

    const observer = new ResizeObserver(() => {
      setVisible(el.offsetWidth > 0 && el.offsetHeight > 0);
      el.scrollLeft = activeRef.current * el.clientWidth;
    });

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  /* autoplay: always the NEXT slide (the last one moves on to the clone of the first) */
  useEffect(() => {
    if (!visible) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const timer = window.setInterval(() => {
      if (document.hidden || Date.now() < pausedUntilRef.current) return;
      goTo(activeRef.current + 1);
    }, SLOT_AUTOPLAY_MS);

    return () => window.clearInterval(timer);
  }, [visible, goTo]);

  function onScroll() {
    const el = trackRef.current;
    if (!el || !el.clientWidth) return;

    const width = el.clientWidth;

    // the clone of the first slide is fully in view -> jump to the real first slide
    if (el.scrollLeft >= slides.length * width - 1) {
      el.style.scrollSnapType = "none";
      el.scrollLeft = 0;
      requestAnimationFrame(() => {
        el.style.scrollSnapType = "";
      });

      activeRef.current = 0;
      setActive(0);
      return;
    }

    const index = Math.round(el.scrollLeft / width);

    if (index !== activeRef.current) {
      activeRef.current = index;
      setActive(index);
    }
  }

  return (
    <div
      className={`ap-slot-carousel ap-slot-carousel--${device}`}
      role="region"
      aria-roledescription="carousel"
      aria-label="Featured posters"
      onPointerEnter={() => pause(Number.MAX_SAFE_INTEGER)}
      onPointerLeave={() => pause(1500)}
      onTouchStart={() => pause(8000)}
      onFocus={() => pause(Number.MAX_SAFE_INTEGER)}
      onBlur={() => pause(1500)}
    >
      <div className="ap-slot-track" ref={trackRef} onScroll={onScroll}>
        {slides.map((item, i) => (
          <div
            className="ap-slot-slide"
            key={item.id}
            role="group"
            aria-roledescription="slide"
            aria-label={`${i + 1} of ${slides.length}`}
          >
            <PostImageSlot slot={item} device={device} />
          </div>
        ))}

        {/* clone of slide 1: makes the last -> first move also go right -> left */}
        <div
          className="ap-slot-slide"
          key={`clone-${slides[0].id}`}
          aria-hidden="true"
          {...({ inert: true } as object)}
        >
          <PostImageSlot slot={slides[0]} device={device} />
        </div>
      </div>

      {visible ? (
        <div className="ap-slot-dots">
          {slides.map((item, i) => (
            <button
              type="button"
              key={item.id}
              className="ap-slot-dot"
              aria-label={`Show poster ${i + 1} of ${slides.length}`}
              aria-current={i === active}
              onClick={() => {
                pause(8000);
                goTo(i);
              }}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}


/* -------------------------------------------------------------------------- */
/* Tracking + small helpers (redesign)                                        */
/* -------------------------------------------------------------------------- */

type DataLayerWindow = Window & { dataLayer?: unknown[] };

function track(event: string, params: Record<string, unknown> = {}) {
  try {
    const w = window as DataLayerWindow;
    w.dataLayer = w.dataLayer || [];
    w.dataLayer.push({ event, ...params });
  } catch {
    // Tracking must never break the page.
  }
}

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function postJson(url: string, body: unknown): Promise<Response | null> {
  return fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    keepalive: true,
  }).catch(() => null);
}

/* -------------------------------------------------------------------------- */
/* Listen (browser speech, one paragraph at a time)                           */
/* -------------------------------------------------------------------------- */

type ListenState = "idle" | "playing" | "paused";

const LISTEN_RATES: number[] = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

function formatRate(rate: number): string {
  return `${rate}×`;
}

type ListenControl = {
  supported: boolean;
  state: ListenState;
  rate: number;
  toggle: () => void;
  setSpeed: (rate: number) => void;
  /** Read from the first word of a text selection, then keep going to the end. */
  readFromRange: (range: Range) => void;
};

const LISTEN_ITEM_SELECTOR = "h2, h3, h4, p.post-p, li, .styled-box-body p";

// Ads, partner cards, "Read also", widgets and tables are never read aloud.
const LISTEN_SKIP_SELECTOR =
  ".article-inline-ad, .ap-partner, .ap-read-also, .ap-after-section-2, .ap-slot-after-tldr, .ap-onpage-inline, .post-live-code, .post-inline-toc, .post-code, .table-scroll, .lite-youtube";

function collectListenItems(): HTMLElement[] {
  const items: HTMLElement[] = [];

  const title = document.querySelector<HTMLElement>(".single-post .post-title");
  if (title?.textContent?.trim()) items.push(title);

  const root = document.querySelector<HTMLElement>(".single-post .post-content");
  if (!root) return items;

  root.querySelectorAll<HTMLElement>(LISTEN_ITEM_SELECTOR).forEach((el) => {
    if (el.closest(LISTEN_SKIP_SELECTOR)) return;

    const text = el.textContent?.trim() || "";
    if (!text || /^read also\b/i.test(text)) return;

    // A container (for example an <li> that holds a paragraph) is skipped,
    // its children are read on their own.
    if (el.querySelector(LISTEN_ITEM_SELECTOR)) return;

    items.push(el);
  });

  return items;
}

/** Which paragraph a selection starts in, and how many characters to skip in it. */
function locateListenStart(
  items: HTMLElement[],
  range: Range
): { index: number; skip: number } {
  const node = range.startContainer;
  const index = items.findIndex((el) => el.contains(node));

  if (index >= 0) {
    const before = document.createRange();
    before.selectNodeContents(items[index]);
    before.setEnd(range.startContainer, range.startOffset);
    return { index, skip: before.toString().length };
  }

  // The selection starts outside a readable paragraph: use the next readable one.
  const next = items.findIndex(
    (el) => node.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING
  );

  return { index: next >= 0 ? next : 0, skip: 0 };
}

function useListen(): ListenControl {
  const [supported, setSupported] = useState(false);
  const [state, setState] = useState<ListenState>("idle");
  const [rate, setRate] = useState(1);

  const stateRef = useRef<ListenState>("idle");
  const rateRef = useRef(1);
  const runRef = useRef(0);
  const itemsRef = useRef<HTMLElement[]>([]);
  const indexRef = useRef(0);
  const activeRef = useRef<HTMLElement | null>(null);
  const speakRef = useRef<(index: number, run: number, skip?: number) => void>(
    () => { }
  );

  const setBoth = useCallback((next: ListenState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  const clearHighlight = useCallback(() => {
    activeRef.current?.classList.remove("ap-listening");
    activeRef.current = null;
  }, []);

  // Reads one paragraph, then the next one. All state lives in refs, so the
  // callbacks of an older utterance can never read stale values.
  speakRef.current = (index, run, skip = 0) => {
    if (run !== runRef.current) return;

    clearHighlight();

    const items = itemsRef.current;

    if (index >= items.length) {
      setBoth("idle");
      track("listen_complete");
      return;
    }

    indexRef.current = index;

    const el = items[index];
    const full = el.textContent || "";

    // Never start in the middle of a word
    let from = Math.min(skip, full.length);
    while (from > 0 && !/\s/.test(full[from - 1])) from -= 1;

    const text = full.slice(from).trim();

    if (!text) {
      speakRef.current(index + 1, run);
      return;
    }

    el.classList.add("ap-listening");
    activeRef.current = el;

    const box = el.getBoundingClientRect();
    if (box.top < 80 || box.bottom > window.innerHeight - 40) {
      el.scrollIntoView({
        block: "center",
        behavior: prefersReducedMotion() ? "auto" : "smooth",
      });
    }

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = document.documentElement.lang || "en";
    utterance.rate = rateRef.current;
    utterance.onend = () => speakRef.current(index + 1, run);
    utterance.onerror = (event) => {
      if (run !== runRef.current) return;
      if (event.error === "canceled" || event.error === "interrupted") return;
      speakRef.current(index + 1, run);
    };

    window.speechSynthesis.speak(utterance);
  };

  useEffect(() => {
    setSupported(
      "speechSynthesis" in window && "SpeechSynthesisUtterance" in window
    );

    try {
      const saved = Number(window.localStorage.getItem("ap-listen-rate"));
      if (LISTEN_RATES.includes(saved)) {
        rateRef.current = saved;
        setRate(saved);
      }
    } catch {
      // ignore
    }

    const stopAll = () => {
      runRef.current += 1;
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
      activeRef.current?.classList.remove("ap-listening");
      activeRef.current = null;
    };

    const onHide = () => {
      if (stateRef.current === "idle") return;
      stopAll();
      stateRef.current = "idle";
      setState("idle");
    };

    window.addEventListener("pagehide", onHide);

    return () => {
      window.removeEventListener("pagehide", onHide);
      stopAll();
    };
  }, []);

  const begin = useCallback(
    (items: HTMLElement[], index: number, skip: number) => {
      window.speechSynthesis.cancel();

      itemsRef.current = items;

      const run = ++runRef.current;

      track("listen_start");
      setBoth("playing");
      speakRef.current(index, run, skip);
    },
    [setBoth]
  );

  const toggle = useCallback(() => {
    if (!("speechSynthesis" in window)) return;
    const synth = window.speechSynthesis;

    if (stateRef.current === "idle") {
      const items = collectListenItems();
      if (items.length) begin(items, 0, 0);
    } else if (stateRef.current === "playing") {
      synth.pause();
      setBoth("paused");
    } else {
      synth.resume();
      setBoth("playing");
    }
  }, [begin, setBoth]);

  const readFromRange = useCallback(
    (range: Range) => {
      if (!("speechSynthesis" in window)) return;

      const items = collectListenItems();
      if (!items.length) return;

      const { index, skip } = locateListenStart(items, range);
      begin(items, index, skip);
    },
    [begin]
  );

  const setSpeed = useCallback(
    (next: number) => {
      if (!LISTEN_RATES.includes(next)) return;

      rateRef.current = next;
      setRate(next);

      try {
        window.localStorage.setItem("ap-listen-rate", String(next));
      } catch {
        // ignore
      }

      track("listen_speed", { rate: next });

      // Apply it now: the paragraph being read starts again at the new speed.
      if (stateRef.current !== "idle" && "speechSynthesis" in window) {
        const run = ++runRef.current;
        window.speechSynthesis.cancel();
        setBoth("playing");
        speakRef.current(indexRef.current, run);
      }
    },
    [setBoth]
  );

  return { supported, state, rate, toggle, setSpeed, readFromRange };
}
/* -------------------------------------------------------------------------- */
/* Helpful vote (one vote per browser, tap again to undo)                     */
/* -------------------------------------------------------------------------- */

type HelpfulVote = "yes" | "no" | null;

type HelpfulControl = {
  vote: HelpfulVote;
  commentSent: boolean;
  choose: (next: "yes" | "no") => void;
  sendComment: (text: string) => void;
};

function getVisitorId(): string {
  const KEY = "ap-visitor-id";
  const makeId = () =>
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;

  try {
    const saved = window.localStorage.getItem(KEY);
    if (saved && /^[A-Za-z0-9_-]{8,64}$/.test(saved)) return saved;

    const fresh = makeId();
    window.localStorage.setItem(KEY, fresh);
    return fresh;
  } catch {
    return makeId();
  }
}

function useHelpful(): HelpfulControl {
  const [vote, setVote] = useState<HelpfulVote>(null);
  const [commentSent, setCommentSent] = useState(false);
  const voteRef = useRef<HelpfulVote>(null);

  const storageKey = () => `ap-helpful:${window.location.pathname}`;

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(storageKey());
      if (saved === "yes" || saved === "no") {
        voteRef.current = saved;
        setVote(saved);
      }
    } catch {
      // Storage can be blocked: the vote just is not remembered.
    }
  }, []);

  // One vote per browser. Tapping the other button changes the vote.
  const choose = useCallback((next: "yes" | "no") => {
    if (voteRef.current === next) return;

    voteRef.current = next;
    setVote(next);
    setCommentSent(false);

    try {
      window.localStorage.setItem(storageKey(), next);
    } catch {
      // ignore
    }

    track(next === "yes" ? "helpful_yes" : "helpful_no");

    void postJson("/api/helpful", {
      path: window.location.pathname,
      vote: next,
      visitorId: getVisitorId(),
    });
  }, []);

  const sendComment = useCallback((text: string) => {
    const comment = text.trim().slice(0, 200);
    if (!comment || voteRef.current !== "no") return;

    setCommentSent(true);

    void postJson("/api/helpful", {
      path: window.location.pathname,
      vote: "no",
      comment,
      visitorId: getVisitorId(),
    });
  }, []);

  return { vote, commentSent, choose, sendComment };
}

/* -------------------------------------------------------------------------- */
/* Share (device share sheet, otherwise copy the link)                        */
/* -------------------------------------------------------------------------- */

function useShare(title: string) {
  const [copied, setCopied] = useState(false);

  const share = useCallback(async () => {
    const url = window.location.href;
    track("share");

    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title, url });
        return;
      } catch (error) {
        if ((error as { name?: string })?.name === "AbortError") return;
        // Any other failure: fall back to copying the link.
      }
    }

    const ok = await copyText(url);

    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  }, [title]);

  return { copied, share };
}

/* -------------------------------------------------------------------------- */
/* Buttons                                                                    */
/* -------------------------------------------------------------------------- */

function ListenButton({
  listen,
  minutes,
  variant,
}: {
  listen: ListenControl;
  minutes: number;
  variant: "hero" | "bar";
}) {
  if (!listen.supported) return null;

  const label =
    listen.state === "playing"
      ? "Pause"
      : listen.state === "paused"
        ? "Resume"
        : variant === "hero"
          ? `Listen · ${minutes} min`
          : "Listen";

  const Icon =
    listen.state === "playing"
      ? Pause
      : listen.state === "paused"
        ? Play
        : Headphones;

  return (
    <button
      type="button"
      className={`ap-action-btn ap-action-btn--${variant}`}
      onClick={listen.toggle}
    >
      <Icon aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}

function ShareButton({
  onShare,
  copied,
  variant,
}: {
  onShare: () => void;
  copied: boolean;
  variant: "hero" | "bar";
}) {
  return (
    <button
      type="button"
      className={`ap-action-btn ap-action-btn--${variant}`}
      onClick={onShare}
    >
      {copied ? <Check aria-hidden="true" /> : <Share2 aria-hidden="true" />}
      <span>{copied ? "Link copied" : "Share"}</span>
    </button>
  );
}

function SpeedMenu({
  listen,
  variant,
  placement = "down",
}: {
  listen: ListenControl;
  variant: "hero" | "bar" | "popup";
  placement?: "down" | "up";
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    const onDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);

    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  if (!listen.supported) return null;

  return (
    <div className={`ap-speed ap-speed--${variant}`} ref={rootRef}>
      <button
        type="button"
        className="ap-speed-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Reading speed ${formatRate(listen.rate)}`}
        title="Reading speed"
        onClick={() => setOpen((value) => !value)}
      >
        <span>{formatRate(listen.rate)}</span>
        <ChevronDown aria-hidden="true" />
      </button>

      {open ? (
        <ul
          className={`ap-speed-menu ap-speed-menu--${placement}`}
          role="listbox"
          aria-label="Reading speed"
        >
          {LISTEN_RATES.map((value) => (
            <li key={value} role="presentation">
              <button
                type="button"
                role="option"
                aria-selected={value === listen.rate}
                className={value === listen.rate ? "is-selected" : undefined}
                onClick={() => {
                  listen.setSpeed(value);
                  setOpen(false);
                }}
              >
                {formatRate(value)}
                {value === 1 ? <small>Normal</small> : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/* Select any text in the article -> "Read aloud" starts from that word. */
function ReadAloudPopup({ listen }: { listen: ListenControl }) {
  const [pos, setPos] = useState<{ top: number; left: number; up: boolean } | null>(null);
  const rangeRef = useRef<Range | null>(null);

  useEffect(() => {
    if (!listen.supported) return;

    let frame = 0;
    let dragging = false;

    const hide = () => {
      rangeRef.current = null;
      setPos(null);
    };

    const update = () => {
      frame = 0;

      // Wait until the mouse button is released, so the button does not
      // jump around while the text is still being selected.
      if (dragging) return;

      const selection = window.getSelection();

      if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
        hide();
        return;
      }

      const range = selection.getRangeAt(0);
      const container = range.commonAncestorContainer;
      const element =
        container.nodeType === Node.ELEMENT_NODE
          ? (container as Element)
          : container.parentElement;

      if (
        !element?.closest(".single-post .post-content") ||
        selection.toString().trim().length < 3
      ) {
        hide();
        return;
      }

      const rect = range.getBoundingClientRect();

      if (
        (!rect.width && !rect.height) ||
        rect.bottom < 0 ||
        rect.top > window.innerHeight
      ) {
        hide();
        return;
      }

      rangeRef.current = range.cloneRange();

      // On touch screens the system menu opens above the text: go below it.
      const coarse = window.matchMedia("(pointer: coarse)").matches;
      const below = coarse || rect.top < 90;

      const top = below
        ? Math.min(rect.bottom + 12, window.innerHeight - 60)
        : rect.top - 52;

      setPos({
        // the speed list opens upwards when the popup is in the lower half
        up: top > window.innerHeight * 0.55,
        top,
        left: Math.min(
          Math.max(rect.left + rect.width / 2, 120),
          window.innerWidth - 120
        ),
      });
    };

    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };

    const onDown = () => {
      dragging = true;
    };

    const onUp = () => {
      dragging = false;
      schedule();
    };

    document.addEventListener("selectionchange", schedule);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("pointerup", onUp);
    document.addEventListener("pointercancel", onUp);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);

    return () => {
      document.removeEventListener("selectionchange", schedule);
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("pointerup", onUp);
      document.removeEventListener("pointercancel", onUp);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [listen.supported]);

  if (!listen.supported || !pos) return null;

  return (
    <div
      className="ap-readaloud"
      role="toolbar"
      aria-label="Read aloud"
      style={{ top: pos.top, left: pos.left }}
      onMouseDown={(event) => event.preventDefault()}
    >
      <button
        type="button"
        className="ap-readaloud-btn"
        onClick={() => {
          const range = rangeRef.current;
          if (range) listen.readFromRange(range);

          window.getSelection()?.removeAllRanges();
          rangeRef.current = null;
          setPos(null);
        }}
      >
        <Headphones aria-hidden="true" />
        <span>Read aloud</span>
      </button>

      <SpeedMenu listen={listen} variant="popup" placement={pos.up ? "up" : "down"} />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* On this page                                                               */
/* -------------------------------------------------------------------------- */

type TocHeading = { id: string; text: string; level: 2 };

function TocList({ headings }: { headings: TocHeading[] }) {
  const [activeId, setActiveId] = useState("");
  const listRef = useRef<HTMLElement>(null);

  useEffect(() => {
    let frame = 0;

    const update = () => {
      frame = 0;
      let current = headings[0]?.id || "";

      const atBottom =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 4;

      if (atBottom && headings.length) {
        current = headings[headings.length - 1].id;
      } else {
        for (const item of headings) {
          const el = document.getElementById(item.id);
          if (!el) continue;
          if (el.getBoundingClientRect().top <= 140) current = item.id;
          else break;
        }
      }

      setActiveId(current);
    };

    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);

    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [headings]);

  useEffect(() => {
    const list = listRef.current;
    if (!list || !activeId) return;

    const link = list.querySelector<HTMLElement>(
      `[data-toc-id="${CSS.escape(activeId)}"]`
    );
    if (!link) return;

    const listRect = list.getBoundingClientRect();
    const linkRect = link.getBoundingClientRect();

    list.scrollTo({
      top:
        list.scrollTop +
        (linkRect.top - listRect.top) -
        list.clientHeight / 2 +
        linkRect.height / 2,
      behavior: prefersReducedMotion() ? "auto" : "smooth",
    });
  }, [activeId]);

  return (
    <nav
      id="article-toc-list"
      ref={listRef}
      className="toc-list"
      aria-label="Article sections"
    >
      {headings.map((item, i) => (
        <a
          key={`${item.id}-${i}`}
          href={`#${item.id}`}
          data-toc-id={item.id}
          className={`toc-link${item.id === activeId ? " is-active" : ""}`}
          aria-current={item.id === activeId ? "location" : undefined}
          onClick={() => track("toc_click", { section: item.text })}
        >
          <span className="toc-bullet" aria-hidden="true">•</span>
          <span>{item.text}</span>
        </a>
      ))}
    </nav>
  );
}

/* Tablet and phone: closed row ("Show +") under the key takeaways. */
function OnPageInline({ headings }: { headings: TocHeading[] }) {
  const [open, setOpen] = useState(false);

  if (headings.length < 2) return null;

  return (
    <section className="ap-onpage-inline" aria-label="On this page">
      <button
        type="button"
        className="ap-onpage-toggle"
        aria-expanded={open}
        aria-controls="ap-onpage-list"
        onClick={() => setOpen((value) => !value)}
      >
        <span>On this page</span>
        <span aria-hidden="true">{open ? "Hide −" : "Show +"}</span>
      </button>

      {open ? (
        <nav id="ap-onpage-list" className="ap-onpage-list" aria-label="Article sections">
          {headings.map((item, i) => (
            <a
              key={`${item.id}-${i}`}
              href={`#${item.id}`}
              onClick={() => track("toc_click", { section: item.text })}
            >
              {item.text}
            </a>
          ))}
        </nav>
      ) : null}
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Partner picks (text cards, no autoplay)                                    */
/* -------------------------------------------------------------------------- */

function PartnerPicks({
  picks,
  variant,
}: {
  picks: PartnerPick[];
  variant: "desktop" | "mobile";
}) {
  // Every active partner is shown, in the order set in the CMS.
  const shown = useMemo(
    () => picks.filter((pick) => /^https:\/\//i.test(pick.href)),
    [picks]
  );

  if (!shown.length) return null;

  return (
    <section
      className={`ap-partner ap-partner--${variant}`}
      aria-label="Partner picks"
    >
      {variant === "desktop" ? (
        <header className="ap-partner-head">
          <h2 className="ap-partner-title">Partner picks</h2>
          <p className="ap-partner-sub">Tools we use and recommend</p>
        </header>
      ) : (
        <p className="ap-partner-sub ap-partner-sub--mobile">
          A tool we use and recommend · affiliate link
        </p>
      )}

      <div className="ap-partner-list">
        {shown.map((pick) => (
          <a
            key={pick.id}
            className="ap-partner-card"
            href={pick.href}
            target="_blank"
            rel={`${pick.linkType === "nofollow" ? "nofollow" : "sponsored"} noopener`}
            onClick={() => track("partner_click", { partner: pick.heading })}
          >
            <span className="ap-partner-logo" aria-hidden="true">
              {pick.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={pick.logoUrl}
                  alt=""
                  width={32}
                  height={32}
                  loading="lazy"
                  decoding="async"
                />
              ) : (
                pick.heading.trim().charAt(0).toUpperCase()
              )}
            </span>

            <span className="ap-partner-text">
              <span className="ap-partner-name">{pick.heading}</span>
              <span className="ap-partner-body">{pick.body}</span>
              <span className="ap-partner-cta">
                Try now
                <ArrowUpRight aria-hidden="true" />
              </span>
            </span>
          </a>
        ))}
      </div>

      {variant === "desktop" ? (
        <p className="ap-partner-note">Affiliate links · we may earn a commission</p>
      ) : null}
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Top bar (appears after the top section, replaces header + TOC bar)         */
/* -------------------------------------------------------------------------- */

function TopBar({
  title,
  headings,
  listen,
  minutes,
  helpful,
  share,
}: {
  title: string;
  headings: TocHeading[];
  listen: ListenControl;
  minutes: number;
  helpful: HelpfulControl;
  share: { copied: boolean; share: () => void };
}) {
  const [visible, setVisible] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const progressRef = useRef<HTMLSpanElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const hero = document.querySelector<HTMLElement>(".single-post .post-hero");
    const article = document.querySelector<HTMLElement>(".single-post .article-column");
    let frame = 0;

    const update = () => {
      frame = 0;

      // Shows once the bottom of the top section passes the top of the screen.
      const heroBottom = hero ? hero.getBoundingClientRect().bottom : 0;
      setVisible(heroBottom <= 0);

      // Progress: article start to article end (not the footer).
      if (article && progressRef.current) {
        const rect = article.getBoundingClientRect();
        const total = Math.max(1, rect.height - window.innerHeight);
        const ratio = Math.min(1, Math.max(0, -rect.top / total));
        progressRef.current.style.transform = `scaleX(${ratio})`;
      }
    };

    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);

    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  useEffect(() => {
    if (!visible) setMenuOpen(false);
  }, [visible]);

  useEffect(() => {
    if (!menuOpen) return;

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };

    const onDown = (event: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };

    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);

    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [menuOpen]);

  const inertProps = visible ? {} : ({ inert: true } as object);

  return (
    <div
      className={`ap-topbar${visible ? " is-visible" : ""}`}
      role="region"
      aria-label="Article tools"
      {...inertProps}
    >
      <div className="ap-topbar-progress" aria-hidden="true">
        <span ref={progressRef} />
      </div>

      <div className="post-shell ap-topbar-inner">
        <p className="ap-topbar-title">{title}</p>

        <div className="ap-topbar-actions">
          {headings.length >= 2 ? (
            <div className="ap-topbar-contents" ref={menuRef}>
              <button
                type="button"
                className="ap-action-btn ap-action-btn--bar"
                aria-expanded={menuOpen}
                aria-controls="ap-topbar-menu"
                onClick={() => setMenuOpen((value) => !value)}
              >
                <FileText aria-hidden="true" />
                <span>Contents</span>
                <ChevronDown className="ap-action-chevron" aria-hidden="true" />
              </button>

              {menuOpen ? (
                <nav
                  id="ap-topbar-menu"
                  className="ap-topbar-menu"
                  aria-label="Article sections"
                >
                  {headings.map((item, i) => (
                    <a
                      key={`${item.id}-${i}`}
                      href={`#${item.id}`}
                      onClick={() => {
                        track("toc_click", { section: item.text });
                        setMenuOpen(false);
                      }}
                    >
                      {item.text}
                    </a>
                  ))}
                </nav>
              ) : null}
            </div>
          ) : null}

          <ListenButton listen={listen} minutes={minutes} variant="bar" />
          {listen.state !== "idle" ? (
            <SpeedMenu listen={listen} variant="bar" />
          ) : null}

          <button
            type="button"
            className="ap-action-btn ap-action-btn--bar"
            aria-pressed={helpful.vote === "yes"}
            onClick={() => helpful.choose("yes")}
          >
            <ThumbsUp aria-hidden="true" />
            <span>{helpful.vote === "yes" ? "Thanks!" : "Helpful"}</span>
          </button>

          <ShareButton
            onShare={share.share}
            copied={share.copied}
            variant="bar"
          />

          <button
            type="button"
            className="ap-action-btn ap-action-btn--bar"
            onClick={() =>
              window.scrollTo({
                top: 0,
                left: 0,
                behavior: prefersReducedMotion() ? "auto" : "smooth",
              })
            }
          >
            <ArrowUp aria-hidden="true" />
            <span>Top</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* End of article: Was this useful? + Newsletter                              */
/* -------------------------------------------------------------------------- */

function HelpfulBlock({ helpful }: { helpful: HelpfulControl }) {
  const [text, setText] = useState("");

  return (
    <section className="ap-helpful" aria-labelledby="ap-helpful-title">
      <h2 id="ap-helpful-title" className="ap-helpful-title">
        Was this useful?
      </h2>

      <div className="ap-helpful-actions">
        <button
          type="button"
          className="ap-action-btn ap-helpful-btn"
          aria-pressed={helpful.vote === "yes"}
          onClick={() => helpful.choose("yes")}
        >
          <ThumbsUp aria-hidden="true" />
          <span>{helpful.vote === "yes" ? "Thanks!" : "Helpful"}</span>
        </button>

        <button
          type="button"
          className="ap-action-btn ap-helpful-btn"
          aria-pressed={helpful.vote === "no"}
          onClick={() => helpful.choose("no")}
        >
          <ThumbsDown aria-hidden="true" />
          <span>Not really</span>
        </button>
      </div>

      {helpful.vote === "no" ? (
        helpful.commentSent ? (
          <p className="ap-helpful-thanks" role="status">
            Thanks for the feedback.
          </p>
        ) : (
          <form
            className="ap-helpful-comment"
            onSubmit={(event) => {
              event.preventDefault();
              helpful.sendComment(text);
              setText("");
            }}
          >
            <input
              type="text"
              maxLength={200}
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="What was missing? (optional)"
              aria-label="What was missing? (optional)"
            />
            <button type="submit" className="ap-action-btn">
              Send
            </button>
          </form>
        )
      ) : null}
    </section>
  );
}

type NewsletterState = "closed" | "open" | "sending" | "done" | "invalid" | "error";

// Values must match NEWSLETTER_INTERESTS in the CMS Subscribers collection
// (same list as the home page newsletter).
const NEWSLETTER_INTERESTS = [
  { value: "guides-tutorials", label: "AI Guides & Tutorials" },
  { value: "tools-recommendations", label: "AI Tools & Recommendations" },
  { value: "reviews-comparisons", label: "AI Tool Reviews & Comparisons" },
  { value: "news-updates", label: "AI News & Updates" },
] as const;

const NEWSLETTER_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

type NewsletterStatus = "idle" | "loading" | "success";

function NewsletterBlock() {
  const [open, setOpen] = useState(false); // "Subscribe" opens the email field
  const [email, setEmail] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [website, setWebsite] = useState(""); // honeypot
  const [status, setStatus] = useState<NewsletterStatus>("idle");
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const emailValid = NEWSLETTER_EMAIL_RE.test(email.trim());

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  function toggleInterest(value: string) {
    setError("");
    setSelected((prev) =>
      prev.includes(value) ? prev.filter((v) => v !== value) : [...prev, value]
    );
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (status === "loading") return;

    if (!open) {
      setOpen(true);
      return;
    }

    if (!emailValid) {
      setError("Please enter a valid email address.");
      inputRef.current?.focus();
      return;
    }

    if (selected.length < 1) {
      setError("Pick at least one topic to continue.");
      return;
    }

    setStatus("loading");
    setError("");

    try {
      const res = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          interests: selected,
          website,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setError(data?.error || "Something went wrong. Please try again.");
        setStatus("idle");
        return;
      }

      setStatus("success");
      track("newsletter_signup");
    } catch {
      setError("Network error. Please try again.");
      setStatus("idle");
    }
  }

  return (
    <section
      className={`ap-newsletter${open && status !== "success" ? " is-open" : ""}`}
      aria-labelledby="ap-newsletter-title"
    >
      <div className="ap-newsletter-copy">
        <h2 id="ap-newsletter-title" className="ap-newsletter-title">
          The week in AI, in one email
        </h2>
        <p className="ap-newsletter-sub">Unsubscribe anytime.</p>
      </div>

      {status === "success" ? (
        <div className="ap-newsletter-success" role="status">
          <span className="ap-newsletter-check" aria-hidden="true">✓</span>
          <div>
            <strong>You’re in!</strong>
            <p>Thanks for joining the AlloyPress community. 💚</p>
          </div>
        </div>
      ) : (
        <form className="ap-newsletter-form" onSubmit={submit} noValidate>
          <div className="ap-newsletter-row">
            {open ? (
              <input
                ref={inputRef}
                type="email"
                className="ap-newsletter-input"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  setError("");
                }}
                placeholder="Your email address"
                aria-label="Your email address"
                autoComplete="email"
                disabled={status === "loading"}
                required
              />
            ) : null}

            <button
              type="submit"
              className="ap-action-btn ap-newsletter-button"
              disabled={status === "loading"}
            >
              {status === "loading" ? "Joining…" : "Subscribe"}
            </button>
          </div>

          {/* Honeypot: hidden from people, bots fill it */}
          <input
            type="text"
            name="website"
            className="ap-newsletter-hp"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            value={website}
            onChange={(event) => setWebsite(event.target.value)}
          />

          {/* Topics slide open once the email is valid */}
          {open ? (
            <div
              className={`ap-newsletter-interests${emailValid ? " is-open" : ""}`}
              aria-hidden={!emailValid}
            >
              <div className="ap-newsletter-interests-inner">
                <p className="ap-newsletter-interests-label" id="ap-nl-interests-label">
                  What do you want to hear about? Pick 1–4.
                </p>

                <div
                  className="ap-newsletter-chips"
                  role="group"
                  aria-labelledby="ap-nl-interests-label"
                >
                  {NEWSLETTER_INTERESTS.map((item) => {
                    const active = selected.includes(item.value);

                    return (
                      <button
                        key={item.value}
                        type="button"
                        className={`ap-newsletter-chip${active ? " is-selected" : ""}`}
                        aria-pressed={active}
                        tabIndex={emailValid ? 0 : -1}
                        onClick={() => toggleInterest(item.value)}
                      >
                        <span aria-hidden="true">{active ? "✓" : "+"}</span>
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : null}

          {error ? (
            <p className="ap-newsletter-error" role="alert">
              {error}
            </p>
          ) : null}
        </form>
      )}
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Page                                                                       */
/* -------------------------------------------------------------------------- */

export default function BlogPostView({
  post,
  related,
  articleImage,
  category = "blogs",
  categoryLabel = "Blogs",
  subcategory = null,
  imageSlot = null,
  fallbackAds = [],
  partnerPicks = [],
}: Props) {
  const [aiOpen, setAiOpen] =
    useState(false);

  const [badgeCopied, setBadgeCopied] = useState(false);
  const [lightbox, setLightbox] = useState<{ slides: LightboxSlide[]; index: number } | null>(null);

  const [articleUrl, setArticleUrl] =
    useState("");

  const AI_ENABLED = false;

  useEffect(() => {
    setArticleUrl(window.location.href);
  }, []);
  useEffect(() => {
    const previousScrollRestoration =
      window.history.scrollRestoration;

    window.history.scrollRestoration = "manual";

    window.scrollTo({
      top: 0,
      left: 0,
      behavior: "auto",
    });

    return () => {
      window.history.scrollRestoration =
        previousScrollRestoration;
    };
  }, [post?.slug]);

  const nodes =
    post?.content?.root?.children || [];

  const headingIndex = useMemo(
    () => buildHeadingIndex(nodes),
    [nodes]
  );

  const headings = headingIndex.headings;
  const headingIds = headingIndex.idsByNode;

  const excerpt = useMemo(
    () =>
      cleanEditorialText(
        post?.meta?.description ||
        post?.excerpt
      ),
    [post?.meta?.description, post?.excerpt]
  );

  const summary = useMemo(
    () =>
      cleanEditorialText(
        extractSummary(nodes, excerpt)
      ),
    [nodes, excerpt]
  );

  const readingTime = useMemo(() => {
    const articleText = textFromNodes(nodes).trim();

    if (!articleText) {
      return 1;
    }

    const wordCount = articleText
      .split(/\s+/)
      .filter(Boolean).length;

    return Math.max(1, Math.ceil(wordCount / 200));
  }, [nodes]);

  const date = post?.publishedAt
    ? new Date(post.publishedAt).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    })
    : "";

  const DAY = 24 * 60 * 60 * 1000;

  // Payload-la migration-ku aprm edit pannirukkaangala?
  const editedInPayload =
    post?.updatedAt &&
    post?.createdAt &&
    new Date(post.updatedAt).getTime() -
    new Date(post.createdAt).getTime() >
    DAY;

  const rawUpdatedAt = editedInPayload
    ? post.updatedAt
    : post?.legacy?.wordpressModifiedAt || post?.updatedAt;

  const updatedDate = rawUpdatedAt
    ? new Date(rawUpdatedAt).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    })
    : "";

  // Only show "Updated" if it's meaningfully after publish (avoid showing
  // "Updated" for the same-day migration/save that created the post).
  const showUpdatedDate =
    Boolean(post?.publishedAt) &&
    Boolean(rawUpdatedAt) &&
    new Date(rawUpdatedAt).getTime() -
    new Date(post.publishedAt).getTime() >
    24 * 60 * 60 * 1000;

  const badgeArticleUrl =
    articleUrl ||
    `https://alloypress.com/${category}/${post?.slug || ""}`;

  const badgeToolName =
    typeof post?.title === "string" && post.title.trim()
      ? post.title.trim()
      : "This tool";

  // Plain HTML snippet that works on ANY publisher website
  // (the previous version copied JSX, which does not work outside React).
  const badgeEmbedCode = `<a href="${badgeArticleUrl}" target="_blank" rel="noopener noreferrer" aria-label="Featured on AlloyPress — ${badgeToolName}">
  <img src="https://alloypress.com/badges/featured.svg" alt="Featured on AlloyPress" width="320" height="117" style="max-width:100%;height:auto;" />
</a>`

  async function copyBadgeEmbedCode() {
    const ok = await copyText(badgeEmbedCode);

    setBadgeCopied(ok);

    if (ok) {
      window.setTimeout(() => {
        setBadgeCopied(false);
      }, 1800);
    }
  }

  /* ---------------------------------------------------------------------- */
  /* Redesign state: Listen, Helpful and Share are shared by every button    */
  /* ---------------------------------------------------------------------- */

  const listen = useListen();
  const helpful = useHelpful();
  const share = useShare(
    typeof post?.title === "string" ? post.title : "AlloyPress"
  );

  const hasTldr = normalizeArticleContent(post?.content?.root?.children || []).some(isTldrNode);

  const hasPicks = partnerPicks.length > 0;
  const hasTags = Array.isArray(post?.tags) && post.tags.length > 0;

  // "Tested by AlloyPress" badge: reviews and tool lists only.
  const showBadge =
    category === "reviews" ||
    category === "listicles" ||
    subcategory?.slug === "listicles";

  // Own poster slot stays only until partner picks are connected.
  const showLegacySlot = !hasPicks && Boolean(imageSlot);

  const afterTldrNode =
    hasTldr && (headings.length >= 2 || showLegacySlot) ? (
      <>
        <OnPageInline headings={headings} />
        {showLegacySlot ? <ImageSlotCarousel slot={imageSlot} device="mobile" /> : null}
      </>
    ) : null;

  const afterSection2Node = hasPicks ? (
    <div className="ap-after-section-2">
      <PartnerPicks picks={partnerPicks} variant="mobile" />
    </div>
  ) : null;

  const showArticleEnd =
    hasTags || showBadge || (!hasTldr && showLegacySlot);

  return (
    <>

      <main className="single-post">
        {/* ---------------------------------------------------------------- */}
        {/* Top bar: hidden on load, shows after the top section             */}
        {/* ---------------------------------------------------------------- */}
        <TopBar
          title={typeof post?.title === "string" ? post.title : ""}
          headings={headings}
          listen={listen}
          minutes={readingTime}
          helpful={helpful}
          share={share}
        />

        {/* Select text in the article, then "Read aloud" starts from there */}
        <ReadAloudPopup listen={listen} />

        {/* ---------------------------------------------------------------- */}
        {/* Editorial hero                                                   */}
        {/* ---------------------------------------------------------------- */}
        <nav className="post-breadcrumb" aria-label="Breadcrumb">
          <a href="/">Home</a>
          <span className="post-breadcrumb-sep">/</span>
          <a href={`/${category}`}>{categoryLabel}</a>
          {subcategory && (
            <>
              <span className="post-breadcrumb-sep">/</span>
              <a href={`/${category}/${subcategory.slug}`}>{subcategory.label}</a>
            </>
          )}
          <span className="post-breadcrumb-sep">/</span>
          <span className="post-breadcrumb-current">{post?.title}</span>
        </nav>
        <header className="post-hero">
          <div className="post-shell">
            <div className="post-hero-inner">

              <div className="post-hero-grid">

                {/* LEFT — editorial content */}
                <div className="post-hero-copy">

                  <div className="post-hero-badges">
                    <span className="post-hero-badge post-hero-badge-primary">
                      {subcategory?.label ?? categoryLabel}
                    </span>

                    {Array.isArray(post?.tags) &&
                      post.tags.length > 0 ? (
                      <span className="post-hero-badge">
                        {typeof post.tags[0] === "string"
                          ? post.tags[0]
                          : post.tags[0]?.name ||
                          post.tags[0]?.slug ||
                          "AI TOOLS"}
                      </span>
                    ) : null}
                  </div>

                  <h1 className="post-title">
                    {post?.title}
                  </h1>

                  {excerpt ? (
                    <p className="post-excerpt">
                      {excerpt}
                    </p>
                  ) : null}

                  <div className="post-meta-row">

                    <Link
                      href="/author/alloypress"
                      className="post-author-link"
                    >
                      <span>By AlloyPress Team</span>
                    </Link>

                    <span className="post-meta-divider" aria-hidden="true" />

                    {date ? (
                      <span className="post-meta-item">
                        <CalendarDays
                          aria-hidden="true"
                        />
                        {showUpdatedDate
                          ? `Updated ${updatedDate}`
                          : `Published ${date}`}
                      </span>
                    ) : null}

                    <span
                      className="post-meta-divider"
                      aria-hidden="true"
                    />

                    <span className="post-meta-item">
                      <Clock3 aria-hidden="true" />
                      {readingTime} min read
                    </span>

                  </div>

                  {/* Listen + Share sit under the author line (no Helpful here) */}
                  <div className="post-hero-actions">
                    <ListenButton listen={listen} minutes={readingTime} variant="hero" />
                    <ShareButton onShare={share.share} copied={share.copied} variant="hero" />
                  </div>
                </div>

                {/* RIGHT — featured image */}
                {articleImage ? (
                  <figure
                    className="hero-image"
                    style={{ cursor: "zoom-in" }}
                    onClick={() =>
                      setLightbox({
                        slides: [{ src: articleImage, alt: post?.featuredImage?.alt || post?.title || "" }],
                        index: 0,
                      })
                    }
                  >
                    <SmartImage
                      src={articleImage}
                      alt={
                        post?.featuredImage?.alt ||
                        post?.title ||
                        "AlloyPress article image"
                      }
                      width={post?.featuredImage?.width || 1536}
                      height={post?.featuredImage?.height || 1024}
                      sizes="(max-width: 820px) 100vw, (max-width: 1100px) 45vw, 600px"
                      preload
                    />
                  </figure>
                ) : null}

              </div>
            </div>
          </div>
        </header>

        {/* ---------------------------------------------------------------- */}
        {/* Main three-column reading workspace                               */}
        {/* ---------------------------------------------------------------- */}

        <div className="post-shell">
          <div className="post-layout">
            {/* Left: On this page + Partner picks (stick together) */}
            <aside
              className="toc"
              aria-label="On this page"
            >
              {headings.length >= 2 ? (
                <div className="toc-card">
                  <div className="toc-header ap-toc-title">On this page</div>

                  <TocList headings={headings} />
                </div>
              ) : null}

              {hasPicks ? (
                <PartnerPicks picks={partnerPicks} variant="desktop" />
              ) : (
                <ImageSlotCarousel slot={imageSlot} device="desktop" />
              )}

            </aside>
            {/* Center: article */}
            <article className="article-column">

              {/* No TL;DR in this post: the closed "On this page" row opens the article */}
              {!hasTldr ? <OnPageInline headings={headings} /> : null}

              <ArticleRenderer
                content={post?.content}
                headingIds={headingIds}
                afterTldr={afterTldrNode}
                afterSection2={afterSection2Node}
                onImageClick={(slides, index) => setLightbox({ slides, index })}
              />

              {/* Featured badge banner (reviews and tool lists only) */}
              {showBadge ? (
                <section
                  className="badge-banner"
                  aria-label="Tested by AlloyPress badge"
                >
                  <div className="badge-banner-badge">
                    <div className="badge-banner-label">Tested by AlloyPress</div>

                    <Image
                      src="/badges/featured.svg"
                      alt="Featured on AlloyPress"
                      width={320}
                      height={117}
                      sizes="180px"
                      className="badge-banner-image"
                    />
                  </div>

                  <span className="badge-banner-divider" aria-hidden="true" />

                  <p className="badge-banner-text">
                    If your tool is included in this article, copy this badge to
                    show it was independently tested by our team.
                  </p>

                  <button
                    type="button"
                    className="badge-banner-button"
                    onClick={copyBadgeEmbedCode}
                    aria-label={
                      badgeCopied ? "Badge code copied" : "Copy badge code"
                    }
                  >
                    {badgeCopied ? (
                      <Check aria-hidden="true" />
                    ) : (
                      <Copy aria-hidden="true" />
                    )}
                    <span>{badgeCopied ? "Copied!" : "Copy Badge"}</span>
                  </button>
                </section>
              ) : null}

              {showArticleEnd ? (
                <div className="article-end">
                  {hasTags ? (
                    <>
                      <div className="side-label">Article tags</div>

                      <div className="tag-row">
                        {(post?.tags || [])
                          .slice(0, 8)
                          .map((tag: any, i: number) => (
                            <span className="tag" key={i}>
                              {typeof tag === "string"
                                ? tag
                                : tag?.name ||
                                tag?.slug ||
                                "AI"}
                            </span>
                          ))}
                      </div>
                    </>
                  ) : null}

                  {!hasTldr && showLegacySlot ? (
                    <ImageSlotCarousel slot={imageSlot} device="mobile" />
                  ) : null}

                  {/* Mobile AlloyPress Badge */}
                  {showBadge ? (
                    <div className="mobile-alloypress-badge">
                      <div className="side-label">Tested by AlloyPress</div>

                      <div className="alloypress-badge-copy-box">
                        <div className="alloypress-badge-preview">
                          <Image
                            src="/badges/featured.svg"
                            alt="Featured on AlloyPress"
                            width={320}
                            height={117}
                            sizes="(max-width: 820px) 200px, 170px"
                            className="alloypress-badge-image"
                          />
                        </div>

                        <button
                          type="button"
                          className="alloypress-badge-copy-button"
                          onClick={copyBadgeEmbedCode}
                          aria-label={
                            badgeCopied ? "Badge code copied" : "Copy badge code"
                          }
                          title={badgeCopied ? "Copied!" : "Copy badge code"}
                        >
                          {badgeCopied ? <Check /> : <Copy />}
                        </button>
                      </div>

                      <p className="alloypress-badge-text">
                        Is your tool in this article? Copy this badge to show it was independently tested by our team.
                      </p>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* Article ends with: Was this useful, Newsletter */}
              <HelpfulBlock helpful={helpful} />

              <NewsletterBlock />
            </article>

            {/* Right: Related reads, then the ad (desktop and tablet only; hidden on phone via CSS) */}
            <aside
              className="article-sidebar"
              aria-label="Related reads and ads"
            >
              {related?.length ? (
                <section className="ap-related-reads" aria-labelledby="ap-related-reads-title">
                  <h2 id="ap-related-reads-title" className="ap-related-reads-title">
                    Related reads
                  </h2>

                  <ul className="ap-related-reads-list">
                    {related.slice(0, 3).map((item: any) => {
                      const img = mediaUrl(item.featuredImage);

                      return (
                        <li key={item.id}>
                          <a href={`/${category}/${item.slug}`} className="ap-related-read">
                            {img ? (
                              <span className="ap-related-read-thumb">
                                <SmartImage
                                  src={img}
                                  alt=""
                                  width={192}
                                  height={108}
                                  sizes="96px"
                                />
                              </span>
                            ) : null}
                            <span className="ap-related-read-title">{item.title}</span>
                          </a>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ) : null}

              <AdSenseSidebar fallbacks={fallbackAds} />

              {AI_ENABLED && (
                <div className="sidebar-card ai-tools-card">
                  <div className="side-label">AI tools</div>

                  <div className="ai-options">
                    <button
                      type="button"
                      className="ai-option"
                      onClick={() => setAiOpen(true)}
                    >
                      <span>Ask AI</span>
                      <Sparkles aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}

            </aside>
          </div>
        </div >

        {/* ---------------------------------------------------------------- */}
        {/* Related articles                                                 */}
        {/* ---------------------------------------------------------------- */}

        {
          related?.length ? (
            <section className="related">
              <div className="post-shell">
                <div className="section-head">
                  <div>
                    <div className="side-label">Keep exploring</div>
                    <h2>Related articles</h2>
                  </div>

                  <a
                    href={`/${category}`}
                    className="related-view-all"
                  >
                    View all →
                  </a>
                </div>

                <div className="related-grid">
                  {related.map((item: any) => {
                    const relatedImage =
                      mediaUrl(item.featuredImage);

                    return (
                      <a
                        className="related-card"
                        href={`/${category}/${item.slug}`}
                        key={item.id}
                      >
                        {relatedImage ? (
                          <div className="related-image">
                            <SmartImage
                              src={relatedImage}
                              alt={item.title || "Related article"}
                              width={640}
                              height={360}
                              sizes="(max-width: 820px) 100vw, 400px"
                            />
                          </div>
                        ) : null}

                        <div className="related-body">
                          <div className="related-cat">
                            {typeof item.category === "object"
                              ? item.category?.name || category
                              : category}
                          </div>

                          <h3>{item.title}</h3>
                        </div>
                      </a>
                    );
                  })}
                </div>
              </div>
            </section>
          ) : null
        }

        {/* ---------------------------------------------------------------- */}
        {/* AI dialog                                                         */}
        {/* ---------------------------------------------------------------- */}
        {
          aiOpen ? (
            <div
              id="alloy-ai-panel"
              className="ai-panel"
              role="dialog"
              aria-modal="false"
              aria-labelledby="alloy-ai-title"
            >
              <div className="ai-panel-header">
                <div className="ai-panel-heading">
                  <div className="ai-panel-icon" aria-hidden="true">
                    <Sparkles />
                  </div>

                  <div>
                    <h3 id="alloy-ai-title">Ask AI</h3>
                    <span>Article assistant</span>
                  </div>
                </div>

                <button
                  type="button"
                  className="ai-close"
                  aria-label="Close Alloy AI assistant"
                  onClick={() => setAiOpen(false)}
                >
                  <LucideX aria-hidden="true" />
                </button>
              </div>

              <div className="ai-intro">
                <p>
                  Ask questions about this article and get quick,
                  easy-to-understand answers.
                </p>
              </div>

              <div className="ai-answer">
                <div className="ai-answer-label">
                  <Sparkles aria-hidden="true" />
                  <span>Quick take</span>
                </div>

                <p>{summary}</p>
              </div>

              <div className="ai-suggestions">
                <div className="ai-section-label">
                  Try asking
                </div>

                <button type="button" className="ai-suggestion">
                  What are the key takeaways?
                </button>

                <button type="button" className="ai-suggestion">
                  Which option is best?
                </button>

                <button type="button" className="ai-suggestion">
                  Give me a short summary
                </button>

                <button type="button" className="ai-suggestion">
                  Who should use this?
                </button>
              </div>

              <div className="ai-input-wrap">
                <input
                  type="text"
                  className="ai-input"
                  placeholder="Ask about this article..."
                  aria-label="Ask about this article"
                  disabled
                />

                <button
                  type="button"
                  className="ai-send"
                  aria-label="Send question"
                  disabled
                >
                  <Send aria-hidden="true" />
                </button>
              </div>

              <div className="ai-powered-note">
                <span className="ai-status-dot" />
                AI answers will be connected here.
              </div>
            </div>
          ) : null
        }

        {lightbox ? (
          <ArticleLightbox
            slides={lightbox.slides}
            index={lightbox.index}
            onClose={() => setLightbox(null)}
          />
        ) : null}
      </main >
    </>
  );
}