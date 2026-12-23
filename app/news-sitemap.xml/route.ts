import { connection } from "next/server";
import { payloadFetch } from "@/lib/payload";
import { buildSiteUrl, SITE_NAME } from "@/lib/seo/constants";

// Google News sitemap: kadaisi 48 hours-la publish aana news mattum.
// Edge cache 15 min, so pazhaya entries thaana veliyerum.

const WINDOW_MS = 48 * 60 * 60 * 1000;

type Post = {
  slug?: string | null;
  title?: string | null;
  publishedAt?: string | null;
  includeInSitemap?: boolean | null;
};

const escapeXml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

export async function GET() {
  // Build time-la prerender panna vendaam (backend illanaalum build aaganum)
  await connection();

  // Query-la time podala: cache key maaraama irukkum. Filter keezha.
  // Fetch fail aana throw aagum, so kaali sitemap cache aagaadhu.
  const data = await payloadFetch<{ docs?: Post[] }>(
    "/posts?depth=0&sort=-publishedAt&limit=100" +
      "&where[_status][equals]=published" +
      "&where[urlSection][equals]=news" +
      "&select[slug]=true&select[title]=true" +
      "&select[publishedAt]=true&select[includeInSitemap]=true",
    { next: { revalidate: 900, tags: ["sitemap"] } },
  );
  if (!data) throw new Error("[NewsSitemap] Payload returned null");

  const now = Date.now();
  const body = (data.docs ?? [])
    .flatMap((post) => {
      const published = Date.parse(post.publishedAt ?? "");
      const age = now - published;
      if (!post.slug || !post.title || post.includeInSitemap === false) return [];
      if (!(age >= 0 && age <= WINDOW_MS)) return [];
      return [
        `  <url>
    <loc>${escapeXml(buildSiteUrl(`/news/${post.slug}`))}</loc>
    <news:news>
      <news:publication>
        <news:name>${escapeXml(SITE_NAME)}</news:name>
        <news:language>en</news:language>
      </news:publication>
      <news:publication_date>${new Date(published).toISOString()}</news:publication_date>
      <news:title>${escapeXml(post.title)}</news:title>
    </news:news>
  </url>`,
      ];
    })
    .join("\n");

  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">
${body}
</urlset>
`,
    {
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "Cache-Control": "public, s-maxage=900",
      },
    },
  );
}