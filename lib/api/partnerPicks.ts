import { cache } from "react";

import { getApiUrl, payloadFetch } from "@/lib/payload";
import type { PartnerPick } from "@/components/blogs/BlogPostView";

/** Shape of one document from the Payload `partner-picks` collection. */
type RawPick = {
  id: string | number;
  heading?: string | null;
  body?: string | null;
  logo?: { url?: string | null } | number | null;
  url?: string | null;
  linkType?: "sponsored" | "nofollow" | null;
  active?: boolean | null;
  order?: number | null;
};

/** Safety cap. The article page shows at most 3 cards at a time. */
const MAX_PICKS = 12;

function logoUrl(logo: RawPick["logo"], base: string): string | null {
  if (!logo || typeof logo !== "object" || !logo.url) return null;
  return logo.url.startsWith("http") ? logo.url : `${base}${logo.url}`;
}

function toPick(raw: RawPick, base: string): PartnerPick | null {
  const heading = raw.heading?.trim();
  const body = raw.body?.trim();
  const href = raw.url?.trim();

  // The CMS already validates these, this is only a safety net.
  if (!heading || !body || !href || !/^https:\/\//i.test(href)) return null;
  if (raw.active === false) return null;

  return {
    id: raw.id,
    heading,
    body,
    logoUrl: logoUrl(raw.logo, base),
    href,
    linkType: raw.linkType === "nofollow" ? "nofollow" : "sponsored",
  };
}

const fetchRaw = cache(async (): Promise<RawPick[]> => {
  const params = new URLSearchParams();
  params.set("where[active][equals]", "true");
  params.set("sort", "order");
  params.set("depth", "1"); // logo -> media object with its url
  params.set("limit", String(MAX_PICKS));

  const data = await payloadFetch<{ docs?: RawPick[] }>(
    `/partner-picks?${params.toString()}`,
    {
      strict: false, // CMS down => no partner cards, the page still renders
      next: { tags: ["partner-picks"] },
    },
  );

  return data?.docs ?? [];
});

/**
 * Active partner cards, lowest "order" first (max 12).
 * Empty array = the article page keeps showing the old poster carousel.
 */
export async function getPartnerPicks(): Promise<PartnerPick[]> {
  const raw = await fetchRaw();
  const base = getApiUrl().replace(/\/api$/, "");

  return raw
    .map((item) => toPick(item, base))
    .filter((item): item is PartnerPick => item !== null);
}