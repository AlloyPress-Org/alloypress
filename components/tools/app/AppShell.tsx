"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import {
  CaseSensitive,
  ChevronRight,
  CircleCheck,
  Download,
  ExternalLink,
  Eye,
  FileDown,
  FileInput,
  FileText,
  GitCompareArrows,
  House,
  Info,
  LayoutGrid,
  Loader2,
  Menu,
  MessageSquare,
  Settings,
  Sparkles,
  Wrench,
  X,
  type LucideIcon,
} from "lucide-react";

import "@/components/css-style/app-shell.css";
import FeedbackDialog from "@/components/tools/FeedbackDialog";
import { usePwaInstall } from "@/components/tools/usePwaInstall";
import AboutPanel from "./AboutPanel";
import ConfirmDialog from "./ConfirmDialog";
import SettingsPanel from "./SettingsPanel";
import {
  clearToolData,
  detectAppMode,
  downloadTool,
  seedInstalledTool,
  useInstalledTools,
  readSettings,
  readTheme,
  resolvedTheme,
  syncThemeColor,
  useAppSettings,
} from "./appSettings";

export type AppTool = { slug: string; name: string; desc?: string };

const SITE = "https://alloypress.com";

const TOOL_ICONS: Record<string, LucideIcon> = {
  "ai-text-cleaner": Sparkles,
  "word-counter": FileText,
  "case-converter": CaseSensitive,
  "text-compare": GitCompareArrows,
  "markdown-viewer": Eye,
  "markdown-to-pdf": FileDown,
  "pdf-to-markdown": FileInput,
};
const toolIcon = (slug: string) => TOOL_ICONS[slug] ?? Wrench;

type Panel = "settings" | "about" | null;

/* Re-checks live, because "Open in app" can move an already-loaded tab into the app window. */
function subscribeAppMode(onChange: () => void) {
  const mqs = ["standalone", "window-controls-overlay"].map((m) => matchMedia(`(display-mode: ${m})`));
  mqs.forEach((q) => q.addEventListener("change", onChange));
  window.addEventListener("resize", onChange);
  window.addEventListener("focus", onChange);
  document.addEventListener("visibilitychange", onChange);
  return () => {
    mqs.forEach((q) => q.removeEventListener("change", onChange));
    window.removeEventListener("resize", onChange);
    window.removeEventListener("focus", onChange);
    document.removeEventListener("visibilitychange", onChange);
  };
}

/**
 * Native-app shell for the installed AlloyPress Tools PWA.
 * The markup always renders, but CSS only shows it when <html data-ap-app="1">
 * (installed app, or ?app=1 preview). On the normal website nothing changes.
 */
export default function AppShell({ tools, children }: { tools: AppTool[]; children: ReactNode }) {
  const pathname = usePathname() || "/tools";
  const slug = pathname.split("/").filter(Boolean)[1] ?? "";
  const current = tools.find((t) => t.slug === slug);

  const isApp = useSyncExternalStore(subscribeAppMode, detectAppMode, () => false);
  const [online, setOnline] = useState(true);
  const [drawer, setDrawer] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  const [feedback, setFeedback] = useState(false);
  const [pendingClear, setPendingClear] = useState<HTMLButtonElement | null>(null);
  const bypass = useRef(false);
  const settings = useAppSettings();
  const { show, install } = usePwaInstall();
  const installedSlugs = useInstalledTools();
  const [downloading, setDownloading] = useState<string | null>(null);
  const myTools = installedSlugs.map((s) => tools.find((t) => t.slug === s)).filter((t): t is AppTool => !!t);
  const moreTools = tools.filter((t) => !installedSlugs.includes(t.slug));

  /* First launch: add the tool this app was installed from */
  useEffect(() => {
    if (isApp) seedInstalledTool(slug);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on launch
  }, [isApp]);

  const onDownload = async (s: string) => {
    if (downloading) return;
    setDownloading(s);
    await downloadTool(s);
    setDownloading(null);
  };

  /* App mode on/off. Removed on unmount so website pages never inherit it. */
  useEffect(() => {
    const html = document.documentElement;
    if (isApp) html.setAttribute("data-ap-app", "1");
    else html.removeAttribute("data-ap-app");
    return () => html.removeAttribute("data-ap-app");
  }, [isApp]);

  /* Online / offline pill */
  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);

  /* Theme: "System" follows the OS live; status bar colour follows the theme */
  useEffect(() => {
    if (!isApp) return;
    syncThemeColor();
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      if (readTheme() !== "system") return;
      document.documentElement.setAttribute("data-theme", resolvedTheme("system"));
      syncThemeColor();
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [isApp]);

  /* Remember preferences OFF: saved tool text is wiped when the app closes */
  useEffect(() => {
    if (!isApp || settings.remember) return;
    const wipe = () => clearToolData();
    window.addEventListener("pagehide", wipe);
    return () => window.removeEventListener("pagehide", wipe);
  }, [isApp, settings.remember]);

  /* Clear confirmation: catch a tool's "Clear…" button before it runs */
  useEffect(() => {
    if (!isApp) return;
    const onClick = (e: MouseEvent) => {
      if (bypass.current || !readSettings().clearConfirm) return;
      const btn = (e.target as Element | null)?.closest?.("button");
      if (!btn || btn.disabled || !btn.closest(".tl-flow-tool")) return;
      const label = (btn.getAttribute("aria-label") || btn.getAttribute("title") || btn.textContent || "").trim();
      if (!/^clear\b/i.test(label)) return;
      e.preventDefault();
      e.stopPropagation();
      setPendingClear(btn as HTMLButtonElement);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [isApp]);

  /* Close overlays on navigation (state adjusted during render, no effect needed) */
  const [prevPath, setPrevPath] = useState(pathname);
  if (prevPath !== pathname) {
    setPrevPath(pathname);
    setDrawer(false);
    setSheet(false);
    setPanel(null);
  }

  /* Esc closes the top-most overlay */
  useEffect(() => {
    if (!drawer && !sheet && !panel) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (sheet) setSheet(false);
      else if (drawer) setDrawer(false);
      else setPanel(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawer, sheet, panel]);

  const openPanel = useCallback((p: Panel) => {
    setDrawer(false);
    setSheet(false);
    setPanel(p);
  }, []);

  const openFeedback = () => {
    setDrawer(false);
    setSheet(false);
    setFeedback(true);
  };

  const confirmClear = () => {
    const btn = pendingClear;
    setPendingClear(null);
    if (!btn) return;
    bypass.current = true;
    btn.click();
    bypass.current = false;
  };

  const onHome = pathname === "/tools" && !panel;
  const activeTab: string = panel ?? (sheet ? "tools" : onHome ? "home" : "tools");

  const toolLinks = myTools.length ? (
    <ul className="apx-tool-list">
      {myTools.map((t) => {
        const Ic = toolIcon(t.slug);
        const active = t.slug === slug && !panel;
        return (
          <li key={t.slug}>
            <Link
              href={`/tools/${t.slug}`}
              className={`apx-item${active ? " is-active" : ""}`}
              aria-current={active ? "page" : undefined}
              onClick={() => setPanel(null)}
            >
              <Ic size={19} strokeWidth={2} aria-hidden="true" />
              <span>{t.name}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  ) : (
    <p className="apx-empty">No tools yet. Download one from More tools.</p>
  );

  /* Tools not added yet: name opens it, the icon downloads it into "Tools" */
  const moreLinks = moreTools.length > 0 && (
    <ul className="apx-tool-list">
      {moreTools.map((t) => {
        const Ic = toolIcon(t.slug);
        const busy = downloading === t.slug;
        return (
          <li key={t.slug} className="apx-more-row">
            <Link href={`/tools/${t.slug}`} className="apx-item apx-item--more" onClick={() => setPanel(null)}>
              <Ic size={19} strokeWidth={2} aria-hidden="true" />
              <span>{t.name}</span>
            </Link>
            <button
              type="button"
              className="apx-icon-btn apx-dl-btn"
              aria-label={`Download ${t.name}`}
              title={`Download ${t.name}`}
              disabled={!!downloading}
              onClick={() => onDownload(t.slug)}
            >
              {busy ? <Loader2 size={17} className="apx-spin" aria-hidden="true" /> : <Download size={17} aria-hidden="true" />}
            </button>
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className="apx" data-drawer={drawer ? "open" : undefined}>
      {/* ---------- Sidebar (desktop) / drawer (tablet + mobile) ---------- */}
      <aside className="apx-side" aria-label="App navigation">
        <div className="apx-side-head">
          <Link href="/tools" className="apx-brand" onClick={() => setPanel(null)}>
            <img src="/ap-icons.png" alt="" width={30} height={30} />
            <span>AlloyPress</span>
          </Link>
          <button type="button" className="apx-icon-btn apx-drawer-x" aria-label="Close menu" onClick={() => setDrawer(false)}>
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        <div className="apx-home-row">
          <Link
            href="/tools"
            className={`apx-item apx-item--home${onHome ? " is-active" : ""}`}
            onClick={() => setPanel(null)}
          >
            <House size={19} aria-hidden="true" />
            <span>
              Home
              <small>All AlloyPress tools</small>
            </span>
          </Link>
          <a href={SITE} target="_blank" rel="noopener" className="apx-icon-btn" aria-label="Visit AlloyPress website" title="Visit AlloyPress website">
            <ExternalLink size={17} aria-hidden="true" />
          </a>
        </div>

        <nav className="apx-side-scroll" aria-label="Tools">
          <p className="apx-side-label">Tools</p>
          {toolLinks}
          {moreLinks && (
            <>
              <p className="apx-side-label">More tools</p>
              {moreLinks}
            </>
          )}
        </nav>

        <div className="apx-side-foot">
          {!show ? (
            <span className="apx-item apx-item--ok">
              <CircleCheck size={19} aria-hidden="true" />
              <span>Installed</span>
            </span>
          ) : (
            <button type="button" className="apx-item" onClick={() => install()}>
              <Download size={19} aria-hidden="true" />
              <span>Install app</span>
            </button>
          )}
          <button type="button" className="apx-item" onClick={openFeedback}>
            <MessageSquare size={19} aria-hidden="true" />
            <span>Feedback</span>
          </button>
          <button
            type="button"
            className={`apx-item${panel === "settings" ? " is-active" : ""}`}
            onClick={() => openPanel("settings")}
          >
            <Settings size={19} aria-hidden="true" />
            <span>Settings</span>
          </button>
          <button
            type="button"
            className={`apx-item${panel === "about" ? " is-active" : ""}`}
            onClick={() => openPanel("about")}
          >
            <Info size={19} aria-hidden="true" />
            <span>About</span>
          </button>
        </div>
      </aside>
      <div className="apx-scrim" onClick={() => setDrawer(false)} aria-hidden="true" />

      {/* ---------- Top bar ---------- */}
      <header className="apx-top">
        <div className="apx-top-row">
          <button type="button" className="apx-icon-btn apx-menu-btn" aria-label="Open menu" onClick={() => setDrawer(true)}>
            <Menu size={22} aria-hidden="true" />
          </button>
          <Link href="/tools" className="apx-brand apx-top-brand" onClick={() => setPanel(null)}>
            <img src="/ap-icons.png" alt="" width={26} height={26} />
            <span>AlloyPress</span>
          </Link>
          <nav className="apx-crumbs apx-crumbs--desk" aria-label="Breadcrumb">
            <Crumbs current={panel === "settings" ? "Settings" : panel === "about" ? "About" : current?.name} onHome={() => setPanel(null)} />
          </nav>
          <span className={`apx-status${online ? "" : " is-off"}`} role="status">
            <i aria-hidden="true" />
            {online ? "Online" : "Offline"}
          </span>
        </div>
        <nav className="apx-crumbs apx-crumbs--mob" aria-label="Breadcrumb">
          <Crumbs current={panel === "settings" ? "Settings" : panel === "about" ? "About" : current?.name} onHome={() => setPanel(null)} />
        </nav>
      </header>

      {/* ---------- Content ---------- */}
      <div className="apx-main" hidden={!!panel && isApp ? true : undefined}>
        {children}
        {isApp && pathname === "/tools" && (
          <section className="apx-store" aria-label="All tools">
            <ul className="apx-store-grid">
              {tools.map((t) => {
                const Ic = toolIcon(t.slug);
                const has = installedSlugs.includes(t.slug);
                const busy = downloading === t.slug;
                return (
                  <li key={t.slug} className="apx-store-card">
                    <Link href={`/tools/${t.slug}`} className="apx-store-open" aria-label={`Open ${t.name}`}>
                      <span className="apx-store-ic"><Ic size={26} strokeWidth={1.9} aria-hidden="true" /></span>
                      <span className="apx-store-text">
                        <strong>{t.name}</strong>
                        {t.desc && <small>{t.desc}</small>}
                      </span>
                    </Link>
                    {has ? (
                      <span className="apx-store-btn is-installed">
                        <CircleCheck size={16} aria-hidden="true" />
                        Installed
                      </span>
                    ) : (
                      <button type="button" className="apx-store-btn" disabled={!!downloading} onClick={() => onDownload(t.slug)}>
                        {busy ? <Loader2 size={16} className="apx-spin" aria-hidden="true" /> : <Download size={16} aria-hidden="true" />}
                        {busy ? "Installing" : "Install"}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>

      {panel && isApp && (
        <section className="apx-panel" aria-label={panel === "settings" ? "Settings" : "About"}>
          {panel === "settings" ? <SettingsPanel /> : <AboutPanel />}
        </section>
      )}

      {/* ---------- Bottom tab bar (tablet + mobile) ---------- */}
      <nav className="apx-tabs" aria-label="App">
        <Link href="/tools" className={`apx-tab${activeTab === "home" ? " is-active" : ""}`} onClick={() => { setSheet(false); setPanel(null); }}>
          <House size={21} aria-hidden="true" />
          <span>Home</span>
        </Link>
        <button type="button" className={`apx-tab${activeTab === "tools" ? " is-active" : ""}`} onClick={() => { setPanel(null); setSheet((v) => !v); }} aria-expanded={sheet}>
          <LayoutGrid size={21} aria-hidden="true" />
          <span>Tools</span>
        </button>
        <button type="button" className="apx-tab" onClick={openFeedback}>
          <MessageSquare size={21} aria-hidden="true" />
          <span>Feedback</span>
        </button>
        <button type="button" className={`apx-tab${activeTab === "settings" ? " is-active" : ""}`} onClick={() => openPanel("settings")}>
          <Settings size={21} aria-hidden="true" />
          <span>Settings</span>
        </button>
        <button type="button" className={`apx-tab${activeTab === "about" ? " is-active" : ""}`} onClick={() => openPanel("about")}>
          <Info size={21} aria-hidden="true" />
          <span>About</span>
        </button>
      </nav>

      {/* ---------- Tools bottom sheet ---------- */}
      {sheet && isApp && (
        <div className="apx-sheet-wrap" onMouseDown={(e) => e.target === e.currentTarget && setSheet(false)}>
          <div className="apx-sheet" role="dialog" aria-modal="true" aria-label="Tools">
            <span className="apx-sheet-grip" aria-hidden="true" />
            <div className="apx-sheet-head">
              <h2>Tools</h2>
              <button type="button" className="apx-icon-btn" aria-label="Close" onClick={() => setSheet(false)}>
                <X size={20} aria-hidden="true" />
              </button>
            </div>
            <ul className="apx-sheet-grid">
              {myTools.map((t) => {
                const Ic = toolIcon(t.slug);
                const active = t.slug === slug;
                return (
                  <li key={t.slug}>
                    <Link href={`/tools/${t.slug}`} className={`apx-sheet-item${active ? " is-active" : ""}`} onClick={() => setSheet(false)}>
                      <span className="apx-sheet-ic"><Ic size={20} aria-hidden="true" /></span>
                      <span>{t.name}</span>
                      <ChevronRight size={16} className="apx-chev" aria-hidden="true" />
                    </Link>
                  </li>
                );
              })}
            </ul>
            {myTools.length === 0 && <p className="apx-empty">No tools yet. Download one below.</p>}

            {moreTools.length > 0 && (
              <>
                <h3 className="apx-sheet-sub">More tools</h3>
                <ul className="apx-sheet-grid">
                  {moreTools.map((t) => {
                    const Ic = toolIcon(t.slug);
                    const busy = downloading === t.slug;
                    return (
                      <li key={t.slug} className="apx-sheet-more">
                        <Link href={`/tools/${t.slug}`} className="apx-sheet-item apx-sheet-item--more" onClick={() => setSheet(false)}>
                          <span className="apx-sheet-ic"><Ic size={20} aria-hidden="true" /></span>
                          <span>{t.name}</span>
                        </Link>
                        <button
                          type="button"
                          className="apx-icon-btn apx-dl-btn"
                          aria-label={`Download ${t.name}`}
                          disabled={!!downloading}
                          onClick={() => onDownload(t.slug)}
                        >
                          {busy ? <Loader2 size={18} className="apx-spin" aria-hidden="true" /> : <Download size={18} aria-hidden="true" />}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </div>
        </div>
      )}

      {feedback && <FeedbackDialog tool={current?.name ?? "AlloyPress Tools"} onClose={() => setFeedback(false)} />}

      {pendingClear && (
        <ConfirmDialog
          title="Clear this text?"
          message="The text in this box will be removed. This can't be undone."
          confirmLabel="Clear"
          danger
          onConfirm={confirmClear}
          onCancel={() => setPendingClear(null)}
        />
      )}
    </div>
  );
}

function Crumbs({ current, onHome }: { current?: string; onHome: () => void }) {
  return (
    <>
      <LayoutGrid size={15} aria-hidden="true" />
      <Link href="/tools" onClick={onHome}>Tools</Link>
      {current && (
        <>
          <ChevronRight size={14} aria-hidden="true" />
          <span aria-current="page">{current}</span>
        </>
      )}
    </>
  );
}