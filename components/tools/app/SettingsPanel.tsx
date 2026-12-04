"use client";

import { useEffect, useState } from "react";
import { Database, Monitor, Moon, RefreshCw, RotateCcw, Sun, Trash2 } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import ConfirmDialog from "./ConfirmDialog";
import {
  APP_VERSION,
  clearToolData,
  formatBytes,
  resetSettings,
  setTheme,
  toolDataSize,
  useAppSettings,
  useThemeMode,
  writeSettings,
  type ThemeMode,
} from "./appSettings";

const THEMES: { id: ThemeMode; label: string; icon: LucideIcon }[] = [
  { id: "light", label: "Light", icon: Sun },
  { id: "dark", label: "Dark", icon: Moon },
  { id: "system", label: "System", icon: Monitor },
];

type UpdateState = "idle" | "checking" | "latest" | "ready" | "unsupported" | "error";
type Confirm = "clear-data" | "reset" | null;

/** Files kept for offline use by public/tools-sw.js (caches named ap-tools-*). */
async function offlineFileCount(): Promise<number | null> {
  try {
    if (!("caches" in window)) return null;
    const names = (await caches.keys()).filter((n) => n.startsWith("ap-tools-"));
    let n = 0;
    for (const name of names) n += (await (await caches.open(name)).keys()).length;
    return n;
  } catch {
    return null;
  }
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className="apx-switch"
      onClick={() => onChange(!checked)}
    >
      <span aria-hidden="true" />
    </button>
  );
}

export default function SettingsPanel() {
  const settings = useAppSettings();
  const theme = useThemeMode();
  const [usage, setUsage] = useState(() => toolDataSize());
  const [offlineFiles, setOfflineFiles] = useState<number | null>(null);
  const [update, setUpdate] = useState<UpdateState>("idle");
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [toast, setToast] = useState("");

  useEffect(() => {
    let live = true;
    offlineFileCount().then((n) => live && setOfflineFiles(n));
    return () => {
      live = false;
    };
  }, []);

  const refreshUsage = () => {
    setUsage(toolDataSize());
    offlineFileCount().then(setOfflineFiles);
  };

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(""), 2600);
    return () => clearTimeout(id);
  }, [toast]);

  async function checkUpdates() {
    if (!("serviceWorker" in navigator)) return setUpdate("unsupported");
    setUpdate("checking");
    try {
      const reg = await navigator.serviceWorker.getRegistration("/tools");
      if (!reg) return setUpdate("unsupported");
      await reg.update();
      const sw = reg.installing || reg.waiting;
      if (!sw) return setUpdate("latest");
      if (sw.state === "activated") return setUpdate("ready");
      sw.addEventListener("statechange", () => {
        if (sw.state === "activated") setUpdate("ready");
        if (sw.state === "redundant") setUpdate("error");
      });
    } catch {
      setUpdate(navigator.onLine ? "error" : "unsupported");
    }
  }

  function onRemember(v: boolean) {
    writeSettings({ remember: v });
    if (!v) {
      clearToolData();
      refreshUsage();
    }
  }

  function doConfirm() {
    if (confirm === "clear-data") {
      clearToolData();
      setConfirm(null);
      // Tools read their saved state on load, so restart to show the empty state.
      location.reload();
      return;
    }
    if (confirm === "reset") {
      resetSettings();
      setToast("Settings reset");
    }
    setConfirm(null);
  }

  const updateText: Record<UpdateState, string> = {
    idle: `Version ${APP_VERSION}`,
    checking: "Checking…",
    latest: "You're on the latest version",
    ready: "Update installed. Restart to use it.",
    unsupported: navigator?.onLine === false ? "You're offline. Try again later." : "Updates install automatically",
    error: "Couldn't check. Try again.",
  };

  return (
    <div className="apx-sheet-page apx-settings">
      <header className="apx-page-head">
        <h1>Settings</h1>
        <p>Choose how AlloyPress Tools looks and works on this device.</p>
      </header>

      {/* Appearance */}
      <section className="apx-group">
        <h2 className="apx-group-title">Appearance</h2>
        <div className="apx-card apx-card--pad">
          <div className="apx-seg" role="radiogroup" aria-label="Theme">
            {THEMES.map((t) => {
              const Ic = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="radio"
                  aria-checked={theme === t.id}
                  className="apx-seg-btn"
                  onClick={() => setTheme(t.id)}
                >
                  <Ic size={18} aria-hidden="true" />
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Tool preferences */}
      <section className="apx-group">
        <h2 className="apx-group-title">Tool Preferences</h2>
        <div className="apx-card">
          <div className="apx-row">
            <span className="apx-row-text">
              Clear confirmation
              <small>Ask before the Clear button removes your text</small>
            </span>
            <Toggle checked={settings.clearConfirm} onChange={(v) => writeSettings({ clearConfirm: v })} label="Clear confirmation" />
          </div>
          <div className="apx-row">
            <span className="apx-row-text">
              Remember preferences
              <small>Keep your text and tool options between visits</small>
            </span>
            <Toggle checked={settings.remember} onChange={onRemember} label="Remember preferences" />
          </div>
        </div>
      </section>

      {/* Privacy */}
      <section className="apx-group">
        <h2 className="apx-group-title">Privacy</h2>
        <div className="apx-card">
          <div className="apx-row">
            <span className="apx-row-ic"><Database size={18} aria-hidden="true" /></span>
            <span className="apx-row-text">
              Local data
              <small>
                {usage.tools > 0
                  ? `${usage.tools} tool${usage.tools > 1 ? "s" : ""} · ${formatBytes(usage.bytes)} saved on this device`
                  : "No saved text on this device"}
                {offlineFiles ? ` · ${offlineFiles} offline files` : ""}
              </small>
            </span>
          </div>
          <button type="button" className="apx-row apx-row--btn apx-row--danger" onClick={() => setConfirm("clear-data")} disabled={usage.tools === 0}>
            <span className="apx-row-ic"><Trash2 size={18} aria-hidden="true" /></span>
            <span className="apx-row-text">
              Clear app data
              <small>Remove saved text and tool options</small>
            </span>
          </button>
        </div>
        <p className="apx-group-note">Your text never leaves your device. Nothing is uploaded.</p>
      </section>

      {/* App */}
      <section className="apx-group">
        <h2 className="apx-group-title">App</h2>
        <div className="apx-card">
          <button
            type="button"
            className="apx-row apx-row--btn"
            onClick={update === "ready" ? () => location.reload() : checkUpdates}
            disabled={update === "checking"}
          >
            <span className="apx-row-ic">
              <RefreshCw size={18} className={update === "checking" ? "apx-spin" : undefined} aria-hidden="true" />
            </span>
            <span className="apx-row-text">
              {update === "ready" ? "Restart now" : "Check updates"}
              <small>{updateText[update]}</small>
            </span>
          </button>
          <button type="button" className="apx-row apx-row--btn" onClick={() => setConfirm("reset")}>
            <span className="apx-row-ic"><RotateCcw size={18} aria-hidden="true" /></span>
            <span className="apx-row-text">
              Reset settings
              <small>Theme, clear confirmation and remember preferences</small>
            </span>
          </button>
        </div>
      </section>

      {toast && <div className="apx-toast" role="status">{toast}</div>}

      {confirm === "clear-data" && (
        <ConfirmDialog
          title="Clear app data?"
          message="Saved text and tool options will be removed from this device. The app will restart."
          confirmLabel="Clear data"
          danger
          onConfirm={doConfirm}
          onCancel={() => setConfirm(null)}
        />
      )}
      {confirm === "reset" && (
        <ConfirmDialog
          title="Reset settings?"
          message="Theme goes back to System, and tool preferences go back to their defaults. Your saved text is kept."
          confirmLabel="Reset"
          onConfirm={doConfirm}
          onCancel={() => setConfirm(null)}
        />
      )}
    </div>
  );
}