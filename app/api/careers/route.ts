import { NextResponse } from "next/server";

export const runtime = "nodejs";

// Applications arrive at contact@alloypress.com. Sent through Resend from the verified alloypress.com domain.
// Sender is a different address than the receiver on purpose (same From and To can look like spoofing to mail filters).
const TO_EMAIL = process.env.CAREERS_TO_EMAIL || "contact@alloypress.com";
const FROM_EMAIL = process.env.CAREERS_FROM_EMAIL || "AlloyPress Careers <careers@alloypress.com>";
const MAX_FILE_BYTES = 4 * 1024 * 1024;
const MAX_FIELD_CHARS = 3000;
const MAX_FIELDS = 60;
const FAIL_MSG = "Your application was not sent. Try again, or email your resume to contact@alloypress.com.";

const ROLE_TITLES: Record<string, string> = {
  "content-writer": "Content Writer (AI tools and SEO)",
  "social-media-manager": "Social Media Manager and Content Creator",
};

// Fields that are not shown in the email body.
const SKIP_FIELDS = new Set(["role", "company_website", "consent", "resume"]);

// Very small in-memory rate limit: 5 applications per IP per hour (per isolate, best effort).
const hits = new Map<string, number[]>();
function tooManyRequests(ip: string) {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60 * 60 * 1000);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 500) for (const [k, v] of hits) if (!v.some((t) => now - t < 60 * 60 * 1000)) hits.delete(k);
  return recent.length > 5;
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function humanize(key: string) {
  const spaced = key.replace(/([A-Z])/g, " $1").replace(/(\d+)/g, " $1");
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

const oneLine = (v: string, max: number) => v.replace(/[\r\n\t]+/g, " ").trim().slice(0, max);

/** Checks the first bytes so a renamed .exe cannot pass as a resume. */
function looksLikeResume(bytes: Uint8Array, name: string) {
  const starts = (sig: number[]) => sig.every((b, i) => bytes[i] === b);
  if (/\.pdf$/i.test(name)) return starts([0x25, 0x50, 0x44, 0x46]); // %PDF
  if (/\.docx$/i.test(name)) return starts([0x50, 0x4b]); // PK (zip)
  if (/\.doc$/i.test(name)) return starts([0xd0, 0xcf, 0x11, 0xe0]); // old Word
  return false;
}

export async function POST(request: Request) {
  try {
    const ip =
      request.headers.get("cf-connecting-ip") ||
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      "unknown";

    if (tooManyRequests(ip)) {
      return NextResponse.json(
        { error: "Too many applications from this connection. Try again later." },
        { status: 429 }
      );
    }

    const form = await request.formData();

    // Honeypot: bots fill this, people never see it. Pretend success.
    if (String(form.get("company_website") || "").trim()) {
      return NextResponse.json({ ok: true });
    }

    const roleSlug = String(form.get("role") || "");
    const roleTitle = ROLE_TITLES[roleSlug];
    const fullName = oneLine(String(form.get("fullName") || ""), 100);
    const email = String(form.get("email") || "").trim().slice(0, 200);
    const resume = form.get("resume");

    if (!roleTitle) {
      return NextResponse.json({ error: "Unknown role." }, { status: 400 });
    }

    if (!fullName || !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email)) {
      return NextResponse.json(
        { error: "Please enter your name and a valid email." },
        { status: 400 }
      );
    }

    if (form.get("consent") !== "yes") {
      return NextResponse.json(
        { error: "Please accept the privacy policy consent." },
        { status: 400 }
      );
    }

    if (!(resume instanceof File) || resume.size === 0) {
      return NextResponse.json({ error: "Please attach your resume." }, { status: 400 });
    }

    if (!/\.(pdf|docx?)$/i.test(resume.name)) {
      return NextResponse.json(
        { error: "Resume must be a PDF, DOC or DOCX file." },
        { status: 400 }
      );
    }

    if (resume.size > MAX_FILE_BYTES) {
      return NextResponse.json(
        { error: "Resume is over 4 MB. Choose a smaller file." },
        { status: 400 }
      );
    }

    const resumeBytes = new Uint8Array(await resume.arrayBuffer());
    if (!looksLikeResume(resumeBytes, resume.name)) {
      return NextResponse.json(
        { error: "That file does not look like a valid PDF, DOC or DOCX." },
        { status: 400 }
      );
    }
    const resumeName = oneLine(resume.name, 120).replace(/[^\w.\- ]/g, "_");

    // Collect every other field (checkbox groups can have several values).
    const keys = Array.from(new Set(Array.from(form.keys())))
      .filter((key) => !SKIP_FIELDS.has(key))
      .slice(0, MAX_FIELDS);

    const rows = keys.map((key) => {
      const value = form
        .getAll(key)
        .map((v) => (typeof v === "string" ? v.trim() : ""))
        .filter(Boolean)
        .join(", ")
        .slice(0, MAX_FIELD_CHARS);
      return { label: humanize(oneLine(key, 60)), value: value || "-" };
    });

    const text = [
      `Role: ${roleTitle}`,
      "",
      ...rows.map((r) => `${r.label}: ${r.value}`),
      "",
      `Resume attached: ${resumeName}`,
    ].join("\n");

    const html = `
      <h2 style="margin:0 0 12px">New application: ${escapeHtml(roleTitle)}</h2>
      <table cellpadding="8" cellspacing="0" style="border-collapse:collapse;font:14px/1.5 Arial,sans-serif">
        ${rows
          .map(
            (r) => `<tr>
              <td style="border-bottom:1px solid #e5e5e5;vertical-align:top;font-weight:bold;white-space:nowrap">${escapeHtml(r.label)}</td>
              <td style="border-bottom:1px solid #e5e5e5;white-space:pre-wrap">${escapeHtml(r.value)}</td>
            </tr>`
          )
          .join("")}
      </table>
      <p style="font:14px Arial,sans-serif">Resume attached: ${escapeHtml(resumeName)}</p>
      <p style="font:12px Arial,sans-serif;color:#777">Hit Reply to answer the applicant directly (${escapeHtml(email)}).</p>
    `;

    const apiKey = process.env.RESEND_API_KEY;

    if (!apiKey) {
      console.error("Careers API: RESEND_API_KEY is missing.");
      return NextResponse.json(
        { error: "Applications are temporarily unavailable. Please email your resume to contact@alloypress.com." },
        { status: 500 }
      );
    }

    // Base64 in chunks (a single String.fromCharCode(...bytes) would overflow the stack on big files).
    let bin = "";
    for (let i = 0; i < resumeBytes.length; i += 0x8000) {
      bin += String.fromCharCode(...resumeBytes.subarray(i, i + 0x8000));
    }

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: FROM_EMAIL,
        to: [TO_EMAIL],
        reply_to: email,
        subject: `New application: ${roleTitle} - ${fullName}`,
        text,
        html,
        attachments: [{ filename: resumeName, content: btoa(bin) }],
      }),
      signal: AbortSignal.timeout(20_000),
    });

    if (!res.ok) {
      console.error("Careers API Resend error:", res.status, (await res.text()).slice(0, 300));
      return NextResponse.json({ error: FAIL_MSG }, { status: 502 });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Careers API error:", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: FAIL_MSG }, { status: 500 });
  }
}