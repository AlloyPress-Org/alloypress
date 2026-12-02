import { getApiUrl, payloadFetch } from "@/lib/payload";

export type FallbackAd = {
  id: string;
  img: string;
  laptopImg?: string;
  mobileImg?: string;
  alt: string;
  url: string;
  weight: number;
  newTab: boolean;
  followMode?: "auto" | "dofollow" | "nofollow";
};

type RawAd = {
  id?: string | null;
  image?: { url?: string | null } | number | null;
  laptopImage?: { url?: string | null } | number | null;
  mobileImage?: { url?: string | null } | number | null;
  alt?: string | null;
  url?: string | null;
  weight?: number | null;
  newTab?: boolean | null;
  active?: boolean | null;
  followMode?: "auto" | "dofollow" | "nofollow" | null;
};

function mediaUrl(m: { url?: string | null } | number | null | undefined, base: string) {
  if (!m || typeof m !== "object" || !m.url) return undefined;
  return m.url.startsWith("http") ? m.url : `${base}${m.url}`;
}

export async function getFallbackAds(): Promise<FallbackAd[]> {
  const data = await payloadFetch<{ enabled?: boolean; ads?: RawAd[] }>(
    "/globals/fallback-ads?depth=1",
    {
      strict: false,
      next: { revalidate: 86000, tags: ["fallback-ads"] },
    },
  );

  if (!data?.enabled) return [];

  const base = getApiUrl().replace(/\/api$/, "");

  return (data.ads ?? [])
    .filter(
      (a) =>
        a.active !== false &&
        !!a.url &&
        typeof a.image === "object" &&
        !!a.image?.url,
    )
    .map((a, i) => {
      const raw = (a.image as { url: string }).url;

      return {
        id: a.id ?? String(i),
        img: raw.startsWith("http") ? raw : `${base}${raw}`,
        laptopImg: mediaUrl(a.laptopImage, base),
        mobileImg: mediaUrl(a.mobileImage, base),
        alt: a.alt ?? "",
        url: a.url as string,
        weight: Math.max(1, a.weight ?? 1),
        newTab: Boolean(a.newTab),
        followMode: a.followMode ?? "auto",
      };
    });
}