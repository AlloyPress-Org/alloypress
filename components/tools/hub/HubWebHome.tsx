import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import {
  CaseSensitive,
  ChevronRight,
  Eye,
  FileDown,
  FileInput,
  FileText,
  GitCompareArrows,
  ShieldCheck,
  Sparkles,
  Wrench,
  Zap,
  type LucideIcon,
} from "lucide-react";

import type { ToolDef } from "@/lib/tools/registry";

/**
 * Website /tools hub with the same look as the installed app home:
 * "Free & Online" chip, big heading, hero picture, trust badges, "All tools" and 3-column cards.
 * No sidebar, no search bar and no bottom buttons (those stay app-only).
 * The website navbar, the Feedback tab, the ad slot and the footer are NOT touched: they are passed in / come from the layout.
 *
 * Styling: the hero and card classes (aph-*) are shared with the app (app-home.css),
 * the page wrapper is in tools-hub-web.css. Server component, no client JS.
 */

const ICONS: Record<string, LucideIcon> = {
  "word-counter": FileText,
  "case-converter": CaseSensitive,
  "ai-text-cleaner": Sparkles,
  "text-compare": GitCompareArrows,
  "markdown-viewer": Eye,
  "markdown-to-pdf": FileDown,
  "pdf-to-markdown": FileInput,
};

export default function HubWebHome({
  tools,
  feedback,
  ad,
}: {
  tools: ToolDef[];
  /** the existing <FeedbackButton /> */
  feedback?: ReactNode;
  /** the existing ad <aside> */
  ad?: ReactNode;
}) {
  return (
    // "aph-web" = hidden inside the installed app (it has its own home there)
    <div className="tl-page aph-web thw">
      <div className="aph-hero-bg" aria-hidden="true" />

      <div className="thw-inner">
        <header className="aph-hero thw-hero">
          <div className="aph-title">
            <span className="aph-pill-tag">
              <Zap size={16} aria-hidden="true" /> Free &amp; Online
            </span>
            <h1>
              Fast and Free <span className="aph-accent">Online Tools</span>
            </h1>
            <p>Free, no sign-up. Your text and files stay on your device.</p>
            <p className="aph-info">
              Made for people who work with AI: count tokens, clean ChatGPT and Claude output, compare drafts and turn
              Markdown or PDF into clean text in one tap.
            </p>
            <ul className="aph-trust">
              <li>
                <Zap size={15} aria-hidden="true" /> Instant results
              </li>
              <li>
                <ShieldCheck size={15} aria-hidden="true" /> Private on your device
              </li>
              <li>
                <Sparkles size={15} aria-hidden="true" /> Built for AI workflows
              </li>
            </ul>
          </div>

          <div className="aph-art" aria-hidden="true">
            <span className="aph-ring" />
            <span className="aph-dot aph-dot-a" />
            <span className="aph-dot aph-dot-b" />
            <img className="aph-art-img" src="/tools-hero.webp" alt="" width={1700} height={900} fetchPriority="high" decoding="async" />
          </div>
          {feedback}
        </header>

        <div className="aph-sec-head">
          <h2>All tools</h2>
          <span>{tools.length} free tools</span>
        </div>

        <ul className="aph-grid">
          {tools.map((t, i) => {
            const Icon = ICONS[t.slug] ?? Wrench;
            const live = t.status === "live";
            const style = { "--i": i } as CSSProperties;
            const body = (
              <>
                <span className="aph-ic" aria-hidden="true">
                  <Icon size={26} strokeWidth={1.9} />
                </span>
                <span className="aph-text">
                  <span className="aph-eyebrow">{live ? "Free" : "Coming soon"}</span>
                  <h3>{t.name}</h3>
                  <small>{t.shortDescription}</small>
                </span>
                {live && <ChevronRight size={20} className="aph-chev" aria-hidden="true" />}
              </>
            );
            return (
              <li key={t.slug} style={style}>
                {live ? (
                  <Link href={`/tools/${t.slug}`} className="aph-tile">
                    {body}
                  </Link>
                ) : (
                  <div className="aph-tile is-soon" aria-disabled="true">
                    {body}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      {ad && <div className="tl-body thw-ad">{ad}</div>}
    </div>
  );
}