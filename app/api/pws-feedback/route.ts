import { NextResponse } from "next/server";

const TYPES = new Set(["idea", "problem", "praise"]);
const MAX_MESSAGE = 1000;
const MAX_BODY_BYTES = 8 * 1024;

// Best-effort per-isolate limiter: 5 messages / 10 min per IP.
const WINDOW_MS = 10 * 60 * 1000;
const LIMIT = 5;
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

const oneLine = (v: unknown, max: number) =>
  String(v ?? "").replace(/[\r\n\t]+/g, " ").trim().slice(0, max);

export async function POST(req: Request) {
  const raw = await req.text();
  if (raw.length > MAX_BODY_BYTES) return NextResponse.json({ error: "Message too long." }, { status: 413 });

  let body: Record<string, unknown> | null = null;
  try {
    body = JSON.parse(raw);
  } catch {}
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Invalid request." }, { status: 400 });

  // honeypot: pretend success so bots don't retry
  if (body.website) return NextResponse.json({ ok: true });

  const type = TYPES.has(String(body.type)) ? String(body.type) : "idea";
  const message = String(body.message ?? "").trim().slice(0, MAX_MESSAGE);
  const tool = oneLine(body.tool, 80) || "Unknown tool";
  const page = oneLine(body.page, 200);

  if (message.length < 5) return NextResponse.json({ error: "Please write a few words." }, { status: 400 });

  const ip = req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for") || "unknown";
  if (limited(ip)) return NextResponse.json({ error: "Too many messages. Please try again later." }, { status: 429 });

  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.FEEDBACK_FROM_EMAIL;
  const to = process.env.FEEDBACK_TO_EMAIL;
  if (!apiKey || !from || !to) {
    console.error("pwa-feedback: RESEND_API_KEY / FEEDBACK_FROM_EMAIL / FEEDBACK_TO_EMAIL missing");
    return NextResponse.json({ error: "Feedback is unavailable right now." }, { status: 500 });
  }

  const country = req.headers.get("cf-ipcountry") || "n/a";
  const ua = oneLine(req.headers.get("user-agent"), 200);
  const text = [
    message,
    "",
    "-----",
    `Type: ${type}`,
    `Tool: ${tool}`,
    `Page: ${page || "n/a"}`,
    `Country: ${country}`,
    `Browser: ${ua || "n/a"}`,
    `Sent: ${new Date().toISOString()}`,
  ].join("\n");

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: [to],
        subject: `[Tools feedback] ${type} - ${tool}`,
        text,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      console.error("pwa-feedback: Resend responded", res.status, await res.text().catch(() => ""));
      return NextResponse.json({ error: "Could not send. Please try again." }, { status: 502 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("pwa-feedback failed:", err);
    return NextResponse.json({ error: "Could not send. Please try again." }, { status: 502 });
  }
}