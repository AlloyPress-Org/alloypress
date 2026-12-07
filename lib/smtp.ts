import tls from "node:tls";

/**
 * Tiny SMTP sender (implicit TLS, port 465) with no dependencies.
 * Works on Node (next dev) and on Cloudflare Workers (node:tls via nodejs_compat).
 * Made for Hostinger: smtp.hostinger.com:465, login = the full mailbox address.
 */

export type SmtpConfig = { host: string; port: number; user: string; pass: string };
export type Mail = {
  from: string; // bare address, e.g. contact@alloypress.com
  fromName?: string;
  to: string;
  subject: string;
  text: string;
  html?: string;
  replyTo?: string;
};

const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64");
const wrap76 = (s: string) => s.replace(/.{1,76}/g, "$&\r\n").trimEnd();
const encodeHeader = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`);
const clean = (s: string) => s.replace(/[\r\n]+/g, " ").trim();

function buildMessage(m: Mail) {
  const domain = m.from.split("@")[1] || "localhost";
  const boundary = `ap_${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`;
  const fromHeader = m.fromName ? `${encodeHeader(clean(m.fromName))} <${m.from}>` : m.from;

  const headers = [
    `From: ${fromHeader}`,
    `To: ${m.to}`,
    m.replyTo ? `Reply-To: ${clean(m.replyTo)}` : "",
    `Subject: ${encodeHeader(clean(m.subject))}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${Date.now()}.${Math.random().toString(36).slice(2)}@${domain}>`,
    "MIME-Version: 1.0",
  ].filter(Boolean);

  const part = (type: string, body: string) =>
    [`--${boundary}`, `Content-Type: ${type}; charset=UTF-8`, "Content-Transfer-Encoding: base64", "", wrap76(b64(body))].join("\r\n");

  const body = m.html
    ? [
        `Content-Type: multipart/alternative; boundary="${boundary}"`,
        "",
        part("text/plain", m.text),
        part("text/html", m.html),
        `--${boundary}--`,
      ].join("\r\n")
    : ["Content-Type: text/plain; charset=UTF-8", "Content-Transfer-Encoding: base64", "", wrap76(b64(m.text))].join("\r\n");

  return `${headers.join("\r\n")}\r\n${body}`;
}

export async function sendSmtpMail(cfg: SmtpConfig, mail: Mail, timeoutMs = 15_000): Promise<void> {
  const socket = tls.connect({ host: cfg.host, port: cfg.port, servername: cfg.host });
  socket.setEncoding("utf8");

  let buffer = "";
  let waiting: ((line: string) => void) | null = null;
  let failed: Error | null = null;
  let failWaiter: ((e: Error) => void) | null = null;

  const fail = (e: Error) => {
    failed = failed || e;
    failWaiter?.(failed);
  };
  socket.on("error", fail);
  socket.on("close", () => fail(new Error("SMTP connection closed")));
  socket.on("data", (chunk: string) => {
    buffer += chunk;
    flush();
  });

  /* A full reply ends with a line like "250 OK" (multi-line replies use "250-"). */
  function flush() {
    if (!waiting) return;
    const lines = buffer.split("\r\n");
    for (let i = 0; i < lines.length - 1; i++) {
      if (/^\d{3} /.test(lines[i]) || /^\d{3}$/.test(lines[i])) {
        const reply = lines.slice(0, i + 1).join("\n");
        buffer = lines.slice(i + 1).join("\r\n");
        const w = waiting;
        waiting = null;
        w(reply);
        return;
      }
    }
  }

  function read(): Promise<string> {
    return new Promise((resolve, reject) => {
      if (failed) return reject(failed);
      failWaiter = reject;
      waiting = resolve;
      flush();
    });
  }

  async function expect(codes: number[], label: string) {
    const reply = await read();
    const code = Number(reply.slice(0, 3));
    if (!codes.includes(code)) throw new Error(`SMTP ${label} failed: ${reply.replace(/\s+/g, " ").slice(0, 200)}`);
    return reply;
  }

  function send(line: string) {
    socket.write(`${line}\r\n`);
  }

  const timer = setTimeout(() => {
    fail(new Error("SMTP timeout"));
    socket.destroy();
  }, timeoutMs);

  try {
    await expect([220], "greeting");
    send(`EHLO ${mail.from.split("@")[1] || "localhost"}`);
    await expect([250], "EHLO");
    send("AUTH LOGIN");
    await expect([334], "AUTH");
    send(b64(cfg.user));
    await expect([334], "AUTH user");
    send(b64(cfg.pass));
    await expect([235], "login (check SMTP_USER / SMTP_PASS)");
    send(`MAIL FROM:<${mail.from}>`);
    await expect([250], "MAIL FROM");
    send(`RCPT TO:<${mail.to}>`);
    await expect([250, 251], "RCPT TO");
    send("DATA");
    await expect([354], "DATA");
    // Dot-stuffing: a line starting with "." gets an extra "."
    const data = buildMessage(mail).replace(/\r\n\./g, "\r\n..");
    socket.write(`${data}\r\n.\r\n`);
    await expect([250], "send");
    send("QUIT");
  } finally {
    clearTimeout(timer);
    socket.removeAllListeners("close");
    socket.end();
  }
}