"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore, type CSSProperties, type FormEvent } from "react";
import {
  ArrowLeftRight,
  ArrowRight,
  CaseSensitive,
  ChevronRight,
  CirclePlay,
  Columns2,
  ExternalLink,
  Eye,
  FileDown,
  FileInput,
  FilePlus2,
  FileText,
  GitCompareArrows,
  LayoutGrid,
  LayoutTemplate,
  Mail,
  Menu,
  MessageSquare,
  Moon,
  Newspaper,
  Rocket,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Sun,
  Wrench,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";

import "@/components/css-style/app-home.css";
import FeedbackDialog from "@/components/tools/FeedbackDialog";
import { detectStandalone, STANDALONE_ATTR, subscribeStandalone } from "@/components/tools/hub/hubAppMode";

export type HubAppTool = { slug: string; name: string; desc: string; live: boolean };

/* One icon per tool. Colours come from the AlloyPress brand tokens (green), same as the website cards. */
const ICONS: Record<string, LucideIcon> = {
  "word-counter": FileText,
  "case-converter": CaseSensitive,
  "ai-text-cleaner": Sparkles,
  "text-compare": GitCompareArrows,
  "markdown-viewer": Eye,
  "markdown-to-pdf": FileDown,
  "pdf-to-markdown": FileInput,
};

/* Sidebar. Category icons (Reviews, Comparisons, Alternatives, News, Tutorial) match the website "Categories" menu.
   Change the href values here if any of your routes are named differently. */
type NavItem = { label: string; href: string; icon: LucideIcon; active?: boolean; external?: boolean; divider?: boolean };
const NAV: NavItem[] = [
  { label: "Tools", href: "/tools", icon: LayoutGrid, active: true },
  { label: "Blogs", href: "/blogs", icon: LayoutTemplate },
  { label: "Reviews", href: "/reviews", icon: Star },
  { label: "News", href: "/news", icon: Newspaper },
  { label: "Alternatives", href: "/alternatives", icon: ArrowLeftRight },
  { label: "Comparisons", href: "/comparisons", icon: Columns2 },
  { label: "Tutorial", href: "https://alloypress.com/tutorial", icon: CirclePlay, external: true },
  { label: "Submit Tool", href: "/submit-tool", icon: FilePlus2, divider: true },
  { label: "Contact", href: "/contact", icon: Mail },
];

const THEME_KEY = "alloypress-theme";

/**
 * Home screen of the installed AlloyPress Tools app: sidebar, top bar with search, hero, tool grid.
 * The website hub stays as it is; this only becomes visible in the installed app
 * (see app-home.css), so people on the website see no change.
 */
export default function AppHome({ tools }: { tools: HubAppTool[] }) {
  const isApp = useSyncExternalStore(subscribeStandalone, detectStandalone, () => false);
  const [query, setQuery] = useState("");
  const [dark, setDark] = useState(true);
  const [feedback, setFeedback] = useState(false);
  const [menu, setMenu] = useState(false);

  // keep <html data-ap-standalone> in step (covers opening /tools by in-app navigation or live "Open in app")
  useEffect(() => {
    // only ever set here (never removed), so hydration can't make the website header flash back
    if (isApp) document.documentElement.setAttribute(STANDALONE_ATTR, "1");
  }, [isApp]);

  useEffect(() => {
    const read = () => setDark(document.documentElement.getAttribute("data-theme") !== "light");
    read();
    const obs = new MutationObserver(read);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => obs.disconnect();
  }, []);

  // close the mobile drawer with Escape
  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenu(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menu]);

  function toggleTheme() {
    const next = dark ? "light" : "dark";
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {}
    document.documentElement.setAttribute("data-theme", next);
    // status bar / title bar follows the theme
    document
      .querySelectorAll('meta[name="theme-color"]')
      .forEach((m) => m.setAttribute("content", next === "dark" ? "#080d0a" : "#ffffff"));
  }

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return tools;
    return tools.filter((t) => `${t.name} ${t.desc}`.toLowerCase().includes(q));
  }, [tools, query]);

  function onSearch(e: FormEvent) {
    e.preventDefault();
    (document.activeElement as HTMLElement | null)?.blur();
  }

  return (
    <section className="aph" aria-label="AlloyPress Tools app">
      {/* ---------- Sidebar (desktop) / drawer (phones) ---------- */}
      <div className={`aph-scrim${menu ? " is-open" : ""}`} onClick={() => setMenu(false)} aria-hidden="true" />
      <aside className={`aph-side${menu ? " is-open" : ""}`} aria-label="Main navigation">
        <div className="aph-side-top">
          <Link href="/tools" className="aph-side-logo" onClick={() => setMenu(false)}>
            <img src="/ap-icons.png" alt="" width={34} height={34} />
            <span>AlloyPress</span>
          </Link>
          <button type="button" className="aph-icon-btn aph-side-close" onClick={() => setMenu(false)} aria-label="Close menu">
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        <nav className="aph-nav">
          <p className="aph-nav-label">Menu</p>
          {NAV.map((n) => {
            const Icon = n.icon;
            if (n.external) {
              return (
                <a
                  key={n.label}
                  href={n.href}
                  target="_blank"
                  rel="noopener"
                  className="aph-nav-item"
                  onClick={() => setMenu(false)}
                >
                  <Icon size={22} strokeWidth={1.9} aria-hidden="true" />
                  <span>{n.label}</span>
                </a>
              );
            }
            return (
              <Link
                key={n.label}
                href={n.href}
                className={`aph-nav-item${n.active ? " is-active" : ""}${n.divider ? " has-sep" : ""}`}
                aria-current={n.active ? "page" : undefined}
                onClick={() => setMenu(false)}
              >
                <Icon size={22} strokeWidth={1.9} aria-hidden="true" />
                <span>{n.label}</span>
                {n.active && <em className="aph-nav-count">{tools.length}</em>}
              </Link>
            );
          })}
        </nav>

        <div className="aph-promo">
          <span className="aph-promo-ic" aria-hidden="true">
            <Rocket size={24} strokeWidth={1.8} />
          </span>
          <p>
            <strong>Powerful Tools</strong>
            <br />
            for Your Productivity
          </p>
          <a className="aph-promo-btn" href="https://alloypress.com" target="_blank" rel="noopener">
            Explore More <ArrowRight size={16} aria-hidden="true" />
          </a>
        </div>
      </aside>

      {/* ---------- Main ---------- */}
      <div className="aph-main">
        <div className="aph-hero-bg" aria-hidden="true" />
        <header className="aph-bar">
          <div className="aph-bar-in">
            <div className="aph-bar-left">
              <button type="button" className="aph-icon-btn aph-menu-btn" onClick={() => setMenu(true)} aria-label="Open menu">
                <Menu size={22} aria-hidden="true" />
              </button>
              <img className="aph-logo" src="/ap-icons.png" alt="" width={30} height={30} />
              <span className="aph-brand">AlloyPress</span>
            </div>

            <form className="aph-search" onSubmit={onSearch} role="search">
              <Search size={18} aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search tools..."
                aria-label="Search tools"
                enterKeyHint="search"
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
              />
              {query && (
                <button type="button" className="aph-clear" onClick={() => setQuery("")} aria-label="Clear search">
                  <X size={14} aria-hidden="true" />
                </button>
              )}
              <button type="submit" className="aph-go" aria-label="Search">
                <ArrowRight size={18} aria-hidden="true" />
              </button>
            </form>

            <div className="aph-bar-right">
              <button
                type="button"
                className="aph-icon-btn"
                onClick={toggleTheme}
                aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
              >
                {dark ? <Moon size={20} aria-hidden="true" /> : <Sun size={20} aria-hidden="true" />}
              </button>
              <span className="aph-divider" aria-hidden="true" />
              <a className="aph-site-btn" href="https://alloypress.com" target="_blank" rel="noopener">
                AlloyPress <ExternalLink size={16} aria-hidden="true" />
              </a>
            </div>
          </div>
        </header>

        <div className="aph-inner">
          <div className="aph-hero">
            <div className="aph-title">
              <span className="aph-pill-tag">
                <Zap size={16} aria-hidden="true" /> Free &amp; Online
              </span>
              <h1>
                Fast and Free <span className="aph-accent">Online Tools</span>
              </h1>
              <p>Free, no sign-up. Your text and files stay on your device.</p>
              <p className="aph-info">
                Made for people who work with AI: count tokens, clean ChatGPT and Claude output, compare drafts and
                turn Markdown or PDF into clean text in one tap.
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
              <img className="aph-art-img" src="/tools-hero.webp" alt="" />
            </div>
          </div>

          <div className="aph-sec-head">
            <h2>All tools</h2>
            <span>{query.trim() ? `${list.length} of ${tools.length}` : `${tools.length} free tools`}</span>
          </div>

          {list.length > 0 ? (
            <ul className="aph-grid">
              {list.map((t, i) => {
                const Icon = ICONS[t.slug] ?? Wrench;
                const style = { "--i": i } as CSSProperties;
                const body = (
                  <>
                    <span className="aph-ic" aria-hidden="true">
                      <Icon size={26} strokeWidth={1.9} />
                    </span>
                    <span className="aph-text">
                      <span className="aph-eyebrow">{t.live ? "Free" : "Coming soon"}</span>
                      <strong>{t.name}</strong>
                      <small>{t.desc}</small>
                    </span>
                    {t.live && <ChevronRight size={20} className="aph-chev" aria-hidden="true" />}
                  </>
                );
                return (
                  <li key={t.slug} style={style}>
                    {t.live ? (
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
          ) : (
            <p className="aph-empty">No tool matches &ldquo;{query}&rdquo;.</p>
          )}

          <div className="aph-foot">
            <a className="aph-pill" href="https://alloypress.com" target="_blank" rel="noopener">
              <ExternalLink size={16} aria-hidden="true" /> alloypress.com
            </a>
            <button type="button" className="aph-pill aph-pill-green" onClick={() => setFeedback(true)}>
              <MessageSquare size={16} aria-hidden="true" /> Send feedback
            </button>
          </div>
        </div>
      </div>

      {feedback && <FeedbackDialog tool="AlloyPress Tools" onClose={() => setFeedback(false)} />}
    </section>
  );
}