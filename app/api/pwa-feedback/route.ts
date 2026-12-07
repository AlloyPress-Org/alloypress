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

const TYPE_LABEL: Record<string, string> = { idea: "Idea", problem: "Problem", praise: "Praise" };

const esc = (v: string) =>
  v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function feedbackHtml(f: { type: string; message: string; tool: string; page: string; country: string; ua: string }) {
  const row = (k: string, v: string) =>
    `<tr><td style="padding:6px 12px 6px 0;color:#6b7c71;font-size:13px;white-space:nowrap;vertical-align:top">${k}</td><td style="padding:6px 0;color:#0f1a13;font-size:13px">${v}</td></tr>`;
  const page = f.page ? `<a href="${esc(f.page)}" style="color:#16a34a">${esc(f.page)}</a>` : "n/a";
  return `<div style="font-family:Inter,Segoe UI,Arial,sans-serif;background:#f6faf7;padding:24px">
<div style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #dde8e0;border-radius:14px;overflow:hidden">
<div style="background:#16a34a;color:#fff;padding:16px 22px;font-size:16px;font-weight:700">New feedback: ${esc(TYPE_LABEL[f.type] || f.type)} on ${esc(f.tool)}</div>
<div style="padding:22px">
<div style="white-space:pre-wrap;font-size:15px;line-height:1.6;color:#0f1a13;background:#f6faf7;border-left:4px solid #16a34a;border-radius:6px;padding:14px 16px">${esc(f.message)}</div>
<table style="margin-top:18px;border-collapse:collapse">
${row("Type", esc(TYPE_LABEL[f.type] || f.type))}${row("Tool", esc(f.tool))}${row("Page", page)}${row("Country", esc(f.country))}${row("Browser", esc(f.ua || "n/a"))}${row("Sent", new Date().toUTCString())}
</table>
</div></div></div>`;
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

  // Resend. The key is a secret: .env.local locally, `wrangler secret put RESEND_API_KEY` in production.
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.FEEDBACK_FROM_EMAIL || "AlloyPress Feedback <contact@alloypress.com>";
  const to = process.env.FEEDBACK_TO_EMAIL || "info.alloypress@gmail.com";
  if (!apiKey) {
    console.error("pwa-feedback: RESEND_API_KEY missing");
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
        subject: `[Tools feedback] ${TYPE_LABEL[type]} - ${tool}`,
        text,
        html: feedbackHtml({ type, message, tool, page, country, ua }),
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      console.error("pwa-feedback: Resend error", res.status, (await res.text()).slice(0, 300));
      return NextResponse.json({ error: "Could not send. Please try again." }, { status: 502 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("pwa-feedback failed:", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Could not send. Please try again." }, { status: 502 });
  }
}