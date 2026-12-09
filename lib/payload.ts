import { unstable_noStore as noStore } from "next/cache";

type NextOpts = { revalidate?: number | false; tags?: string[] };

type PayloadFetchOptions = RequestInit & {
  next?: NextOpts;
  /** true = throw on failure (only 404 returns null) */
  strict?: boolean;
};

/** Thrown for non-2xx Payload responses. `status` lets callers tell 429 from 5xx. */
export class PayloadHttpError extends Error {
  status: number;
  constructor(status: number, statusText: string) {
    super(`Payload ${status} ${statusText}`);
    this.name = "PayloadHttpError";
    this.status = status;
  }
}

function getApiUrl(): string {
  const url = process.env.PAYLOAD_API_URL;
  if (url) return url;
  if (process.env.NODE_ENV === "production") {
    throw new Error("PAYLOAD_API_URL is not set");
  }
  return "https://api.alloypress.com/api";
}

/** Kept for files that still import it. Prefer getApiUrl(). */
export const PAYLOAD_API_URL =
  process.env.PAYLOAD_API_URL || "https://api.alloypress.com/api";
export { getApiUrl };


const DEFAULT_REVALIDATE = 604800; // 7 days
const REQUEST_TIMEOUT_MS = 10_000; // per attempt. Hung Payload request Worker-ah block pannaadhu
const MAX_ATTEMPTS = 3; // network / 5xx: initial + at most 2 retries (spread out by jitter)
const MAX_ATTEMPTS_429 = 2; // 429: initial + 1 retry only (more retries = more load on the limiter)
const MAX_RETRY_AFTER_MS = 2000; // Retry-After idha vida perusu na wait pannaama fail-fast
const RETRYABLE = new Set([429, 500, 502, 503, 504]);

// NOTE: there is intentionally NO "last good response" fallback here.
// It used to return a per-isolate, up-to-7-day-old copy when Payload failed
// (e.g. 429). That ignored revalidateTag(), so right after a publish a failed
// refetch rendered OLD blogs, and that page was then cached as if fresh
// ("refresh -> new blogs, refresh -> old blogs").

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * ms to wait before the next attempt, or null = do not retry.
 *
 * 429: Payload's rate limit is a long fixed window (15 min by default), so a
 * Retry-After of minutes can never be waited out inside one page render.
 * Waiting + retrying there only burns Worker time and adds load, so give up.
 */
function retryDelay(res: Response | null, attempt: number): number | null {
  if (res?.status === 429) {
    const ra = Number(res.headers.get("retry-after"));
    if (Number.isFinite(ra) && ra > 0) {
      const ms = ra * 1000;
      if (ms > MAX_RETRY_AFTER_MS) return null;
      // jitter: parallel home-page requests should not all retry at the same instant
      return ms + Math.random() * 400;
    }
    return 500 + Math.random() * 500;
  }
  return 300 * 2 ** attempt + Math.random() * 500;
}

function isAbort(e: unknown) {
  return (
    e instanceof Error && (e.name === "AbortError" || e.name === "TimeoutError")
  );
}

let warnedMissingKey = false;

function getInternalKey(): string | undefined {
  const key = process.env.PAYLOAD_INTERNAL_KEY;
  if (!key && !warnedMissingKey && process.env.NODE_ENV === "production") {
    warnedMissingKey = true;
    console.warn(
      "[Payload] PAYLOAD_INTERNAL_KEY is not set on the Worker - every request counts against Payload's public rate limit",
    );
  }
  return key || undefined;
}

/** Who answered the 429? Payload's limiter, or something in front of it (Cloudflare WAF etc.)? */
async function describeRateLimit(res: Response) {
  let body = "";
  try {
    body = (await res.text()).replace(/\s+/g, " ").slice(0, 200);
  } catch {
    // body unreadable - headers below are still useful
  }
  const h = res.headers;
  return {
    retryAfter: h.get("retry-after"),
    server: h.get("server"),
    poweredBy: h.get("x-powered-by"),
    cfRay: h.get("cf-ray"),
    cfMitigated: h.get("cf-mitigated"),
    contentType: h.get("content-type"),
    rateLimitHeaders: [...h.entries()]
      .filter(([k]) => k.toLowerCase().includes("ratelimit"))
      .map(([k, v]) => `${k}=${v}`)
      .join(", "),
    body,
  };
}

export async function payloadFetch<T>(
  path: string,
  options: PayloadFetchOptions = {},
): Promise<T | null> {
  const { next, cache, strict = true, signal, ...requestOptions } = options;

  const fetchOptions: RequestInit & { next?: NextOpts } = {
    ...requestOptions,
  };

  if (cache) fetchOptions.cache = cache;

  if (cache !== "no-store") {
    fetchOptions.next = { revalidate: DEFAULT_REVALIDATE, ...next };
  } else if (next?.tags?.length) {
    fetchOptions.next = { tags: next.tags };
  }

  const headers = new Headers(requestOptions.headers);
  headers.set("accept", "application/json");
  const internalKey = getInternalKey();
  if (internalKey) {
    headers.set("x-internal-key", internalKey);
  }
  fetchOptions.headers = headers;

  const url = `${getApiUrl()}${path}`;
  let lastError: unknown = null;
  let lastStatus: number | null = null;
  let rateLimitInfo: Awaited<ReturnType<typeof describeRateLimit>> | null = null;
  let attempts = 0;

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    let res: Response | null = null;
    attempts++;

    try {
      // Caller's signal wins; otherwise every attempt gets its own timeout
      res = await fetch(url, {
        ...fetchOptions,
        signal: signal ?? AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });

      if (res.ok) {
        const contentType = res.headers.get("content-type") || "";

        if (!contentType.toLowerCase().includes("application/json")) {
          lastError = new Error(
            `Payload returned non-JSON response: status=${res.status}, content-type=${contentType || "missing"}`,
          );

          console.error("[Payload] Unexpected response format", {
            path,
            status: res.status,
            contentType,
          });

          await res.body?.cancel().catch(() => { });
          break;
        }

        return (await res.json()) as T;
      }

      lastStatus = res.status;

      if (res.status === 429) {
        // Reading the body also frees the connection
        rateLimitInfo = await describeRateLimit(res);
      } else {
        // Free the connection before retrying / returning
        await res.body?.cancel().catch(() => { });
      }

      if (res.status === 404) return null; // genuine not found

      lastError = new PayloadHttpError(res.status, res.statusText);
      if (!RETRYABLE.has(res.status)) break;
      if (res.status === 429 && attempts >= MAX_ATTEMPTS_429) break;
    } catch (e) {
      lastError = e;
      // Same signal is already aborted; retrying is pointless
      if (isAbort(e) && signal) break;
    }

    if (attempt < MAX_ATTEMPTS - 1) {
      const delay = retryDelay(res, attempt);
      if (delay === null) break;
      await sleep(delay);
    }
  }

  console.error(`[Payload] failed after retries - ${path}`, lastError, {
    attempts,
    lastStatus,
    keySent: Boolean(internalKey),
    ...(rateLimitInfo ? { rateLimit: rateLimitInfo } : {}),
  });
  try {
    noStore();
  } catch {
    // outside a request scope (e.g. build) - nothing to opt out of
  }

  if (strict) {
    throw lastError instanceof Error
      ? lastError
      : new Error("Payload request failed");
  }

  return null;
}