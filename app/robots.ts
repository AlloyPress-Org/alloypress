import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo/constants";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",

        allow: [
          "/",
          "/_next/",
        ],

        disallow: [
          "/api/",
          "/admin/",
          "/search?",
          "/*?*preview=*",
          "/*?*_status=draft",
        ],
      },
    ],

    sitemap: [`${SITE_URL}/sitemap.xml`, `${SITE_URL}/news-sitemap.xml`],
  };
}