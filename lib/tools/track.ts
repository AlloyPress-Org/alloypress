/**
 * Tool download / install tracking (browser side).
 *
 * One call does two things:
 *   1. GA4 via GTM  -> window.dataLayer event (tool_download / tool_install)
 *   2. Own database -> POST /api/tool-event -> Payload "tool-events" (ad-blocker proof)
 *
 * Never throws and never blocks the download. Anonymous: a random id kept in localStorage,
 * no name / email / IP is stored.
 */

export type ToolAction = "download" | "install";

const VID_KEY = "ap_vid";
const VID_RE = /^[A-Za-z0-9_-]{8,64}$/;

function visitorId(): string {
  try {
    let v = localStorage.getItem(VID_KEY) || "";
    if (!VID_RE.test(v)) {
      v = (crypto.randomUUID?.() ?? `${Date.now()}${Math.random().toString(36).slice(2)}`).replace(/-/g, "");
      localStorage.setItem(VID_KEY, v);
    }
    return v;
  } catch {
    return "";
  }
}

export function trackToolEvent(tool: string, fileType: string, action: ToolAction = "download"): void {
  if (typeof window === "undefined") return;

  // 1) GA4 (GTM listens for these event names)
  try {
    const w = window as Window & { dataLayer?: unknown[] };
    w.dataLayer = w.dataLayer || [];
    w.dataLayer.push({
      event: action === "install" ? "tool_install" : "tool_download",
      tool_name: tool,
      file_type: fileType,
    });
  } catch {}

  // 2) Own database
  try {
    const body = JSON.stringify({ tool, action, fileType, visitorId: visitorId(), page: location.pathname });
    const sent =
      typeof navigator.sendBeacon === "function" &&
      navigator.sendBeacon("/api/tool-event", new Blob([body], { type: "application/json" }));
    if (!sent) {
      void fetch("/api/tool-event", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        keepalive: true,
      }).catch(() => {});
    }
  } catch {}
}