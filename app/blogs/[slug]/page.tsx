import type { Metadata } from "next";
import { draftMode } from "next/headers";
import { notFound } from "next/navigation";
import { cache } from "react";
import BlogPostView from "@/components/blogs/BlogPostView";
import BlogLivePreview from "@/components/blogs/BlogLivePreview";
import { payloadFetch } from "@/lib/payload";
import {
  type Post,
  type PayloadResponse,
} from "@/lib/cms";

import { buildArticleMetadata } from "@/lib/seo/metadata";
import {
  createArticleSchema,
  createBreadcrumbSchema,
  createFAQSchema,
  createWebPageSchema,
} from "@/lib/seo/schema";
import { SITE_URL } from "@/lib/seo/constants";
import { collectFaqs } from "@/lib/faq-from-content";
import { getImageSlot } from "@/lib/api/imageSlots";
import { permanentRedirect } from "next/navigation";
import { resolveRedirect } from "@/lib/redirects";
import { getKnownPostSlugs } from "@/lib/known-slugs";
import { getFallbackAds } from "@/lib/fallback-ads";
import { getPartnerPicks } from "@/lib/api/partnerPicks";

// ============================================================
// BREADCRUMB CONSTANTS
// ============================================================

const CATEGORY_SLUG = "blogs";
const CATEGORY_LABEL = "Blogs";

type Params = Promise<{ slug: string }>;

// ============================================================
// POST META TYPES
// ============================================================

type RobotsMeta = {
  index?: boolean;
  follow?: boolean;
  noArchive?: boolean;
  noImageIndex?: boolean;
  noSnippet?: boolean;
};

type OpenGraphMeta = {
  title?: string;
  description?: string;
  image?: unknown;
};

type TwitterMeta = {
  title?: string;
  description?: string;
};

type PostMeta = {
  title?: string;
  description?: string;
  canonicalURL?: string;
  robots?: RobotsMeta;
  image?: unknown;
  openGraph?: OpenGraphMeta;
  twitter?: TwitterMeta;
};

type PostWithMeta = Post & {
  meta?: PostMeta;
  createdAt?: string | null;
};

// ============================================================
// MEDIA TYPES
// ============================================================

type Media = {
  id: number | string;
  url?: string | null;
  filename?: string | null;
  width?: number | null;
  height?: number | null;
  mimeType?: string | null;
  alt?: string | null;
};

type MediaResponse = PayloadResponse<Media>;

// ============================================================
// MEDIA HELPERS
// ============================================================

function mediaUrl(value: unknown): string | null {
  if (
    typeof value === "object" &&
    value !== null &&
    "url" in value
  ) {
    const url = (value as { url?: unknown }).url;

    return typeof url === "string" ? url : null;
  }

  return null;
}

function imageUrl(value: unknown): string | null {
  if (
    typeof value === "object" &&
    value !== null &&
    "url" in value
  ) {
    const url = (value as { url?: unknown }).url;

    return typeof url === "string" ? url : null;
  }

  if (typeof value === "number") {
    const cmsUrl =
      process.env.PAYLOAD_API_URL ||
      "http://localhost:3000/api";

    return `${cmsUrl.replace(/\/api$/, "")}/api/media/${value}`;
  }

  return null;
}

// ============================================================
// HYDRATE NESTED LEXICAL MEDIA
// ============================================================

async function hydrateContentMedia(
  content: unknown,
): Promise<unknown> {
  if (
    typeof content !== "object" ||
    content === null
  ) {
    return content;
  }

  const root = (
    content as {
      root?: {
        children?: unknown[];
      };
    }
  ).root;

  if (!root || !Array.isArray(root.children)) {
    return content;
  }

  const ids = new Set<number>();

  function collect(node: unknown): void {
    if (
      typeof node !== "object" ||
      node === null
    ) {
      return;
    }

    const current = node as {
      type?: unknown;
      value?: unknown;
      fields?: Record<string, unknown>;
      children?: unknown[];
    };

    // Lexical upload node
    if (
      current.type === "upload" &&
      typeof current.value === "number"
    ) {
      ids.add(current.value);
    }

    // Custom blocks
    if (current.type === "block") {
      const fields = current.fields || {};

      if (fields.blockType === "imageSlider" && Array.isArray(fields.images)) {
        fields.images.forEach((id) => {
          if (typeof id === "number") ids.add(id);
        });
      }

      if (
        fields.blockType === "videoFile" &&
        typeof fields.video === "number"
      ) {
        ids.add(fields.video);
      }

      if (
        fields.blockType === "audio" &&
        typeof fields.audio === "number"
      ) {
        ids.add(fields.audio);
      }
    }

    // Nested children
    if (Array.isArray(current.children)) {
      current.children.forEach(collect);
    }
  }

  root.children.forEach(collect);

  if (!ids.size) {
    return content;
  }

  // ==========================================================
  // FETCH ALL MEDIA IN ONE REQUEST
  // ==========================================================

  const idList = Array.from(ids).join(",");

  const mediaData = await payloadFetch<MediaResponse>(
    `/media?where[id][in]=${encodeURIComponent(idList)}&limit=${ids.size}&depth=0&select[id]=true&select[url]=true&select[filename]=true&select[width]=true&select[height]=true&select[mimeType]=true&select[alt]=true&select[caption]=true`,
    {
      next: {
        revalidate: 604800,
        tags: Array.from(ids).map((id) => `media:${id}`),
      },
    },
  );

  const mediaMap = new Map<number, Media>();

  for (const media of mediaData?.docs ?? []) {
    const numericId = Number(media.id);

    if (Number.isFinite(numericId)) {
      mediaMap.set(numericId, media);
    }
  }

  // ==========================================================
  // REPLACE MEDIA IDS
  // ==========================================================

  function replace(node: unknown): unknown {
    if (
      typeof node !== "object" ||
      node === null
    ) {
      return node;
    }

    const current = node as Record<string, unknown>;

    const next: Record<string, unknown> = {
      ...current,
    };

    // Lexical upload
    if (
      next.type === "upload" &&
      typeof next.value === "number"
    ) {
      next.value =
        mediaMap.get(next.value) ??
        next.value;
    }

    // Custom blocks
    if (next.type === "block") {
      const fields =
        typeof next.fields === "object" &&
          next.fields !== null
          ? {
            ...(next.fields as Record<string, unknown>),
          }
          : {};

      if (fields.blockType === "imageSlider" && Array.isArray(fields.images)) {
        fields.images = fields.images.map((id) =>
          typeof id === "number" ? mediaMap.get(id) ?? id : id,
        );
      }

      if (
        fields.blockType === "videoFile" &&
        typeof fields.video === "number"
      ) {
        fields.video =
          mediaMap.get(fields.video) ??
          fields.video;
      }

      if (
        fields.blockType === "audio" &&
        typeof fields.audio === "number"
      ) {
        fields.audio =
          mediaMap.get(fields.audio) ??
          fields.audio;
      }

      next.fields = fields;
    }

    // Nested children
    if (Array.isArray(next.children)) {
      next.children = next.children.map(replace);
    }

    return next;
  }

  return {
    ...(content as Record<string, unknown>),
    root: {
      ...root,
      children: root.children.map(replace),
    },
  };
}

// ============================================================
// GET POST BY SLUG
// ============================================================
//
// FIX: the same slug can exist in more than one URL section
// (e.g. reviews/chatgpt, alternatives/chatgpt, blogs/chatgpt).
// For published (non-draft) requests the query now also filters
// by urlSection, so /blogs/<slug> only ever returns a post whose
// section is "blogs" (listicle / informative included).
// `section` defaults to "blogs"; the page passes "tutorial" once
// to detect old /blogs/<tutorial-slug> URLs and redirect them.
// ============================================================

const getPost = cache(
  async (
    slug: string,
    isDraft = false,
    section = "blogs",
  ): Promise<PostWithMeta | null> => {
    if (!isDraft) {
      const known = await getKnownPostSlugs();
      if (known && !known.has(slug)) return null;
    }

    const params = new URLSearchParams();

    params.set(
      "where[slug][equals]",
      slug,
    );

    if (!isDraft) {
      // FIX: slug alone is not unique across sections
      params.set(
        "where[urlSection][equals]",
        section,
      );

      params.set(
        "where[_status][equals]",
        "published",
      );
    }

    params.set("limit", "1");
    params.set("depth", "2");

    params.set("select[id]", "true");
    params.set("select[title]", "true");
    params.set("select[slug]", "true");
    params.set("select[content]", "true");
    params.set("select[excerpt]", "true");
    params.set("select[featuredImage]", "true");
    params.set("select[category]", "true");
    params.set("select[tags]", "true");
    params.set("select[publishedAt]", "true");
    params.set("select[updatedAt]", "true");
    params.set("select[createdAt]", "true");
    params.set("select[author]", "true");
    params.set("select[legacy]", "true");
    params.set("select[meta]", "true");

    const data = await payloadFetch<PayloadResponse<PostWithMeta>>(
      `/posts?${params.toString()}`,
      {
        strict: true, // 429/5xx na 404 kaattaama error
        next: isDraft
          ? { revalidate: 0 }
          : { revalidate: 604800, tags: [`post:${slug}`, "posts-content"], },
      },
    );

    const post =
      data?.docs?.[0] ?? null;

    if (!post) {
      return null;
    }

    const hydratedContent =
      await hydrateContentMedia(
        post.content,
      );

    return {
      ...post,
      content:
        hydratedContent as Post["content"],
    };
  },
);

// ============================================================
// GET RELATED POSTS
// ============================================================

async function getRelatedPosts(
  categoryId: string | number,
  currentPostId: string,
): Promise<Post[]> {
  const params = new URLSearchParams();

  params.set(
    "where[_status][equals]",
    "published",
  );

  params.set(
    "where[category][equals]",
    String(categoryId),
  );

  params.set(
    "where[id][not_equals]",
    String(currentPostId),
  );

  params.set(
    "sort",
    "-publishedAt",
  );

  params.set("limit", "3");

  params.set("depth", "1");

  params.set(
    "select[title]",
    "true",
  );

  params.set(
    "select[slug]",
    "true",
  );

  params.set(
    "select[featuredImage]",
    "true",
  );

  params.set(
    "select[category]",
    "true",
  );

  const data =
    await payloadFetch<
      PayloadResponse<Post>
    >(
      `/posts?${params.toString()}`,
      {
        next: {
          revalidate: 604800,
          tags: ["related"],
        },
      },
    );

  return (data?.docs ?? [])
    .filter(
      (item) =>
        String(item.id) !== String(currentPostId),
    )
    .filter(
      (item) =>
        !/^Untitled WordPress Post/i.test(
          item.title || "",
        ),
    )
    .slice(0, 3);
}

// ============================================================
// METADATA
// ============================================================

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const { slug } = await params;

  const post = await getPost(slug);

  if (!post) {
    return {
      title: "Article Not Found",
      robots: {
        index: false,
        follow: false,
      },
    };
  }

  const meta = post.meta ?? {};

  return buildArticleMetadata({
    title: meta.title || post.title,
    description: meta.description || post.excerpt,

    canonicalPath: `/blogs/${post.slug}`,
    canonicalUrl: meta.canonicalURL,

    imageUrl:
      mediaUrl(meta.openGraph?.image) ||
      mediaUrl(meta.image) ||
      mediaUrl(post.featuredImage),
    imageAlt: post.title,

    publishedTime: post.publishedAt,
    modifiedTime: post.updatedAt,

    robots: meta.robots,

    openGraph: {
      title: meta.openGraph?.title,
      description: meta.openGraph?.description,
      imageUrl: mediaUrl(meta.openGraph?.image),
    },

    twitter: {
      title: meta.twitter?.title,
      description: meta.twitter?.description,
    },
  });
}

// ============================================================
// PAGE
// ============================================================

// Without generateStaticParams a [slug] route renders on every request.
// Empty list = build nothing now, render on first visit, then cache.
export const revalidate = 604800; // 7 days

export async function generateStaticParams() {
  return [];
}

export default async function BlogPostPage({
  params,
}: {
  params: Params;
}) {
  const { slug } = await params;

  const { isEnabled: isDraft } =
    await draftMode();

  const post = await getPost(
    slug,
    isDraft,
  );

  // ==========================================================
  // 404
  // ==========================================================

  if (!post) {
    if (isDraft) {
      const previewSeed = {
        id: "preview",
        title: "",
        slug,
        excerpt: "",
        content: null,
        category: null,
        featuredImage: null,
        publishedAt: null,
        updatedAt: null,
        legacy: {},
        tags: [],
        author: null,
      } as unknown as Post;

      return (
        <BlogLivePreview
          initialData={previewSeed}
          related={[]}
          slug={slug}
        />
      );
    }

    // Old /blogs/<slug> URL of a tutorial post -> /tutorial/<slug>
    const tutorialPost = await getPost(slug, false, "tutorial");
    if (tutorialPost) permanentRedirect(`/tutorial/${slug}`);

    const target = await resolveRedirect(`/blogs/${slug}`);
    if (target) permanentRedirect(target);

    return notFound();
  }

  // ==========================================================
  // CATEGORY
  // ==========================================================

  const categoryId =
    typeof post.category === "object"
      ? post.category?.id
      : post.category;

  const SECTION_SLUGS = ["blogs", "reviews", "news", "alternatives", "comparisons", "tutorial"];

  type CatLite = { slug?: string; name?: string; parent?: unknown } | null;

  const cat = (
    typeof post.category === "object" && post.category ? post.category : null
  ) as CatLite;

  const parentCat = (
    cat && typeof cat.parent === "object" && cat.parent ? cat.parent : null
  ) as CatLite;

  const isSection = !!cat?.slug && SECTION_SLUGS.includes(cat.slug);

  const section = isSection
    ? cat
    : parentCat?.slug && SECTION_SLUGS.includes(parentCat.slug)
      ? parentCat
      : null;

  // listicle / informative (child of the section)
  const sub = !isSection && section && cat?.slug && cat?.name ? cat : null;

  const categoryName = section?.name ?? cat?.name ?? CATEGORY_LABEL;
  const categorySlugValue = section?.slug ?? CATEGORY_SLUG;

  const subcategory = sub
    ? {
      slug: sub.slug as string,
      label:
        (sub.name as string).charAt(0).toUpperCase() +
        (sub.name as string).slice(1),
    }
    : null;

  if (!isDraft && section?.slug === "tutorial") {
    permanentRedirect(`/tutorial/${post.slug}`);
  }

  // ==========================================================
  // RELATED POSTS
  // ==========================================================

  const related = categoryId
    ? await getRelatedPosts(
      categoryId,
      String(post.id),
    )
    : [];

  // ==========================================================
  // ARTICLE IMAGE
  // ==========================================================

  const articleImage =
    imageUrl(post.featuredImage);

  const [imageSlot, fallbackAds, partnerPicks] = await Promise.all([
    getImageSlot(),
    getFallbackAds(),
    getPartnerPicks(),
  ]);

  const faqs = collectFaqs(post.content);

  // ==========================================================
  // JSON-LD
  // ==========================================================

  const articleUrl = `${SITE_URL}/blogs/${post.slug}`;

  const breadcrumb = createBreadcrumbSchema(
    [
      { name: "Home", url: SITE_URL },
      { name: categoryName, url: `${SITE_URL}/${categorySlugValue}` },
      ...(subcategory
        ? [{ name: subcategory.label, url: `${SITE_URL}/${categorySlugValue}/${subcategory.slug}` }]
        : []),
      { name: post.title || "", url: articleUrl },
    ],
    articleUrl,
  );

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      createWebPageSchema({
        url: articleUrl,
        name: post.title || "",
        description: post.meta?.description || post.excerpt,
        image: articleImage,
        publishedAt: post.publishedAt,
        modifiedAt: post.updatedAt || post.publishedAt,
        hasBreadcrumb: Boolean(breadcrumb),
      }),
      createArticleSchema({
        url: articleUrl,
        title: post.title || "",
        description: post.meta?.description || post.excerpt,
        image: articleImage,
        publishedAt: post.publishedAt,
        modifiedAt: post.updatedAt || post.publishedAt,
        category: categoryName,
        authorName: post.author?.name,
      }),
      breadcrumb,
      faqs.length ? createFAQSchema(faqs, articleUrl) : null,
    ].filter(Boolean),
  };

  // ==========================================================
  // RENDER
  // ==========================================================

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd),
        }}
      />

      {isDraft ? (
        <BlogLivePreview
          initialData={post}
          related={related}
          slug={slug}
        />
      ) : (
        <BlogPostView
          post={{
            id: post.id,
            title: post.title,
            excerpt: post.excerpt,
            meta: post.meta,
            content: post.content,
            category: post.category,
            featuredImage: post.featuredImage,
            publishedAt: post.publishedAt,
            updatedAt: post.updatedAt,
            createdAt: post.createdAt,
            legacy: post.legacy,
            tags: post.tags,
          }}
          related={related}
          articleImage={articleImage}
          category={categorySlugValue}
          categoryLabel={categoryName}
          subcategory={subcategory}
          imageSlot={imageSlot}
          fallbackAds={fallbackAds}
          partnerPicks={partnerPicks}
        />
      )}
    </>
  );
}