// app/api/tool-event/route.ts
//
// Browser (sendBeacon) -> this route (server side) -> Payload POST /api/tool-events/track
// The internal key stays on the server, it never reaches the browser.

import { NextResponse } from "next/server";

import { getTool } from "@/lib/tools/registry";

const ACTIONS = new Set(["download", "install"]);
const FILE_RE = /^[a-z0-9.+-]{1,20}$/;
const VISITOR_RE = /^[A-Za-z0-9_-]{8,64}$/;
const MAX_BODY_BYTES = 2 * 1024;

// Best-effort per-isolate limiter: 60 events / minute per IP.
const WINDOW_MS = 60 * 1000;
const LIMIT = 60;
const hits = new Map<string, number[]>();

function limited(ip: string) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= LIMIT) {
    hits.set(ip, recent);
    return true;
  }
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 500) for (const [k, v] of hits) if (!v.some((t) => now - t < WINDOW_MS)) hits.delete(k);
  return false;
}

function deviceFrom(ua: string): "desktop" | "mobile" | "tablet" {
  if (/iPad|Tablet|PlayBook|Silk/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) return "tablet";
  if (/Mobi|iPhone|iPod|Android/i.test(ua)) return "mobile";
  return "desktop";
}

const done = () => new NextResponse(null, { status: 204 });

export async function POST(req: Request) {
  // Same-site only (sendBeacon always sends Origin on POST)
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (origin && host) {
    try {
      if (new URL(origin).host !== host) return new NextResponse(null, { status: 403 });
    } catch {
      return new NextResponse(null, { status: 403 });
    }
  }

  const ip = req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for") || "unknown";
  if (limited(ip)) return new NextResponse(null, { status: 429 });

  const raw = await req.text();
  if (raw.length > MAX_BODY_BYTES) return new NextResponse(null, { status: 413 });

  let body: Record<string, unknown> | null = null;
  try {
    body = JSON.parse(raw);
  } catch {}
  if (!body || typeof body !== "object") return new NextResponse(null, { status: 400 });

  const tool = String(body.tool || "").trim().toLowerCase();
  const action = String(body.action || "");
  const fileType = String(body.fileType || "").trim().toLowerCase();
  const visitorId = String(body.visitorId || "");
  const page = String(body.page || "").slice(0, 200);

  // Only real tools (registry) + the hub page are accepted
  if (!(getTool(tool) || tool === "tools-hub") || !ACTIONS.has(action)) {
    return new NextResponse(null, { status: 400 });
  }

  const baseUrl = process.env.PAYLOAD_API_URL || "http://localhost:3001/api";
  const key = process.env.PAYLOAD_INTERNAL_KEY;
  if (!baseUrl || !key) {
    console.error("ToolEvent: PAYLOAD_API_URL / PAYLOAD_INTERNAL_KEY missing");
    return new NextResponse(null, { status: 500 });
  }

  try {
    const res = await fetch(`${baseUrl.replace(/\/$/, "")}/tool-events/track`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-internal-key": key },
      body: JSON.stringify({
        tool,
        action,
        fileType: FILE_RE.test(fileType) ? fileType : "",
        visitorId: VISITOR_RE.test(visitorId) ? visitorId : "",
        page: page.startsWith("/") ? page : "",
        // Cloudflare adds this header (undefined in local dev = fine)
        countryCode: req.headers.get("cf-ipcountry") || undefined,
        deviceType: deviceFrom(req.headers.get("user-agent") || ""),
        website: "",
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) console.error("ToolEvent: Payload responded", res.status);
  } catch (err) {
    console.error("ToolEvent: Payload unreachable", err);
  }

  return done();
}