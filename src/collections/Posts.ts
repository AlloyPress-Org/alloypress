import type { Access, Block, CollectionConfig, Field, SelectField } from 'payload'
import type { PayloadRequest } from 'payload'
import { sql } from '@payloadcms/db-postgres/drizzle'
import { sendWebRevalidation } from '@/hooks/revalidateWeb'
import { hasInternalKey, forbidUnlessInternalOrUser } from '@/access/internalKey'

import {
  BlocksFeature,
  CodeBlock,
  EXPERIMENTAL_TableFeature,
  TextStateFeature,
  LinkFeature,
  UploadFeature,
  FixedToolbarFeature,
  ParagraphFeature,
  BoldFeature,
  ItalicFeature,
  UnderlineFeature,
  InlineToolbarFeature,
  lexicalEditor,
  UnorderedListFeature,
  OrderedListFeature,
} from '@payloadcms/richtext-lexical'
import { textStateConfig } from '@/fields/textStateConfig'
import { PasteImagesFeature } from '@/features/pasteImages/feature.server'
import { sendWebPush } from '@/hooks/sendWebPush'
import { indexNowAfterChange, indexNowAfterDelete, indexNowBeforeChange } from '@/hooks/indexNow'
import { buildReadAloudText, hashReadAloudText, readAloudEndpoint } from '@/endpoints/readAloud'
import { fixUploadIds, keepRootNotEmpty } from '@/hooks/fixUploadIds'

const isEditorOrAdmin: Access = ({ req }) => {
  const role = req.user?.role

  return role === 'editor' || role === 'admin'
}

const isAdmin: Access = ({ req }) => {
  const role = req.user?.role

  return role === 'admin'
}

const SEARCH_MAX_RESULTS = 8
const SEARCH_MAX_QUERY_LENGTH = 80
const SEARCH_MAX_TERMS = 6
const SEARCH_WORD_SIMILARITY_THRESHOLD = 0.30

// Top-level "sections" of the website. A post whose category is a CHILD of one
// of these (e.g. listicle / informative under "blogs") belongs to that section.
const SEARCH_ALLOWED_CATEGORY_SLUGS = [
  'blogs',
  'reviews',
  'news',
  'alternatives',
  'comparisons',
  'tutorial',
] as const

const SEARCH_STOP_WORDS = new Set([
  'the',
  'a',
  'an',
  'and',
  'or',
  'for',
  'to',
  'of',
  'in',
  'on',
  'with',
  'is',
  'are',
])

type SearchResultRow = {
  id: string | number
  title: string | null
  slug: string | null
  excerpt: string | null
  publishedAt: string | null
  featuredImage: {
    id: string | number
    url: string | null
    alt: string | null
  } | null
  category: {
    id: string | number
    name: string | null
    slug: string | null
  } | null
  score: number | string
}

function escapeLikePattern(value: string) {
  return value.replace(/[\\%_]/g, (match) => `\\${match}`)
}

function normalizeSearchQuery(value: string) {
  const normalized = value
    .trim()
    .toLowerCase()
    .slice(0, SEARCH_MAX_QUERY_LENGTH)

  const terms = [
    ...new Set(
      normalized
        .replace(/[^\p{L}\p{N}]+/gu, ' ')
        .split(/\s+/)
        .map((term) => term.trim())
        .filter(
          (term) =>
            term.length >= 2 && !SEARCH_STOP_WORDS.has(term),
        ),
    ),
  ].slice(0, SEARCH_MAX_TERMS)

  return {
    normalized,
    terms,
  }
}

async function searchPostsWithSimilarity(
  req: PayloadRequest,
  query: string,
  requestedLimit: number,
): Promise<SearchResultRow[]> {
  const { normalized, terms } = normalizeSearchQuery(query)

  if (!normalized || terms.length === 0) {
    return []
  }

  const limit = Math.min(
    Math.max(Number.isFinite(requestedLimit) ? requestedLimit : 20, 1),
    SEARCH_MAX_RESULTS,
  )

  // 'blogs', 'reviews', 'news', 'alternatives', 'comparisons' as a SQL list.
  // Used twice below (section resolve + final filter).
  const allowedList = sql.join(
    SEARCH_ALLOWED_CATEGORY_SLUGS.map((slug) => sql`${slug}`),
    sql`, `,
  )

  const candidateConditions = terms.map((term) => {
    const partial = `%${escapeLikePattern(term)}%`

    const fuzzyThreshold =
      term.length <= 4
        ? 0.30
        : term.length <= 6
          ? 0.25
          : 0.25

    return sql`
    (
      word_similarity(${term}, COALESCE(p.title, '')) >= ${fuzzyThreshold}
      OR word_similarity(${term}, COALESCE(p.slug, '')) >= ${fuzzyThreshold}
      OR word_similarity(${term}, COALESCE(p.excerpt, '')) >= ${fuzzyThreshold}
      OR word_similarity(${term}, COALESCE(c.name, '')) >= ${fuzzyThreshold}
      OR word_similarity(${term}, COALESCE(c.slug, '')) >= ${fuzzyThreshold}
      OR p.title ILIKE ${partial}
      OR p.slug ILIKE ${partial}
      OR p.excerpt ILIKE ${partial}
      OR c.name ILIKE ${partial}
      OR c.slug ILIKE ${partial}
    )
  `
  })

  const scoreParts = terms.map((term) => {
    const shortTermWeight =
      term.length <= 2
        ? 0.35
        : term.length === 3
          ? 0.65
          : 1

    return sql`
      GREATEST(
        word_similarity(${term}, COALESCE(p.title, '')) * 1.00,
        word_similarity(${term}, COALESCE(p.slug, '')) * 0.90,
        word_similarity(${term}, COALESCE(p.excerpt, '')) * 0.45,
        word_similarity(${term}, COALESCE(c.name, '')) * 0.65,
        word_similarity(${term}, COALESCE(c.slug, '')) * 0.65
      ) * ${shortTermWeight}
    `
  })

  const scoreExpression = sql.join(
    scoreParts.map((part) => sql`(${part})`),
    sql` + `,
  )

  const exactPhraseBoost = sql`
    CASE
      WHEN p.title ILIKE ${`%${escapeLikePattern(normalized)}%`} THEN 4
      ELSE 0
    END
  `

  const titlePrefixBoost = sql`
    CASE
      WHEN p.title ILIKE ${`${escapeLikePattern(terms[0])}%`} THEN 1.5
      ELSE 0
    END
  `

  // c  = the post's own category (reviews, news, ... OR listicle / informative)
  // sc = its SECTION: c itself when c is a section, otherwise c's parent
  //      (listicle -> blogs). The returned `category.slug` is the section slug,
  //      so the website builds /blogs/<post-slug> (never /listicles/<post-slug>).
  //      `category.name` stays the post's own category name (Listicle / Informative).
  const result = await req.payload.db.drizzle.execute(sql`
    SELECT
      p.id AS "id",
      p.title AS "title",
      p.slug AS "slug",
      p.excerpt AS "excerpt",
      p.published_at AS "publishedAt",
      CASE
        WHEN m.id IS NULL THEN NULL
        ELSE jsonb_build_object(
          'id', m.id,
          'url', m.url,
          'alt', m.alt
        )
      END AS "featuredImage",
      jsonb_build_object(
        'id', c.id,
        'name', c.name,
        'slug', sc.slug
      ) AS "category",
      (
        ${scoreExpression}
        + ${exactPhraseBoost}
        + ${titlePrefixBoost}
      ) AS "score"
    FROM posts AS p
    INNER JOIN categories AS c
      ON c.id = p.category_id
    INNER JOIN categories AS sc
      ON sc.id = CASE
        WHEN c.slug IN (${allowedList}) THEN c.id
        ELSE c.parent_id
      END
    LEFT JOIN media AS m
      ON m.id = p.featured_image_id
    WHERE
      p._status = 'published'
      AND sc.slug IN (${allowedList})
      AND (
        ${sql.join(candidateConditions, sql` OR `)}
      )
    ORDER BY
      "score" DESC,
      p.published_at DESC NULLS LAST
    LIMIT ${limit}
  `)

  return (result.rows || []) as unknown as SearchResultRow[]
}

/* -------------------------------------------------------------------------- */
/* Code block with Code / Preview toggle in the admin editor                   */
/* -------------------------------------------------------------------------- */

const baseCodeBlock = CodeBlock({
  languages: {
    plaintext: 'Plain Text',
    js: 'JavaScript',
    ts: 'TypeScript',
    jsx: 'JSX',
    tsx: 'TSX',
    html: 'HTML',
    css: 'CSS',
    json: 'JSON',
    bash: 'Bash',
    sql: 'SQL',
  },
})

// Same built-in block (slug, header, language dropdown, copy button unchanged);
// only the `code` field gets the custom Code / Preview wrapper.
const CodeBlockWithPreview: Block = {
  ...baseCodeBlock,
  fields: baseCodeBlock.fields.map((f: any) =>
    f.name === 'code'
      ? {
        ...f,
        admin: {
          ...f.admin,
          components: {
            ...f.admin?.components,
            Field: '/components/admin/CodePreviewField#CodePreviewField',
          },
        },
      }
      : f,
  ) as Block['fields'],
}

/* -------------------------------------------------------------------------- */
/* Link follow behavior (used by text links AND image links)                   */
/*                                                                            */
/* auto     -> frontend decides: alloypress.com / relative = dofollow,         */
/*             any other website = nofollow                                    */
/* dofollow -> always dofollow (manual override)                               */
/* nofollow -> always nofollow (manual override)                               */
/*                                                                            */
/* This is a function so every place gets its OWN field object                */
/* (Payload mutates field configs while sanitizing).                           */
/* -------------------------------------------------------------------------- */

export const makeFollowModeField = (): SelectField => ({
  name: 'followMode',
  type: 'select',
  label: 'Link follow behavior',
  defaultValue: 'auto',

  options: [
    {
      label: 'Auto (internal = dofollow, external = nofollow)',
      value: 'auto',
    },
    {
      label: 'Force dofollow',
      value: 'dofollow',
    },
    {
      label: 'Force nofollow',
      value: 'nofollow',
    },
  ],

  admin: {
    description:
      'Auto: links to alloypress.com are dofollow, links to other websites are nofollow. Change only when you need to override.',
  },
})

/* -------------------------------------------------------------------------- */
/* Shared link fields                                                          */
/* Used by the main Content editor AND the Styled Box "Body (with links)"      */
/* editor, so both have exactly the same link options.                         */
/* -------------------------------------------------------------------------- */

const buildLinkFeatureFields = ({
  defaultFields,
}: {
  defaultFields: any[]
}): any[] => [
    ...defaultFields
      .filter((field) => field.name !== 'rel')
      .map((field) => {
        if (field.name === 'newTab') {
          return { ...field, defaultValue: true }
        }

        // Relax URL validation: accept long URLs with ?, &, %, #, etc.
        if (field.name === 'url') {
          return {
            ...field,
            validate: (value: string | null | undefined) => {
              if (!value) return 'This field is required.'
              const v = value.trim()
              return /^(https?:\/\/|\/|#|mailto:|tel:)/i.test(v)
                ? true
                : 'Start with https:// (example: https://google.com), or / for pages on this site'
            },
          }
        }

        return field
      }),


    // NEW: follow behavior dropdown (replaces the old nofollow checkbox in the UI)
    makeFollowModeField(),

    // LEGACY (hidden): keeps nofollow = true from migrated WordPress links.
    // The frontend still reads it. Writers now use "Link follow behavior".
    {
      name: 'nofollow',
      type: 'checkbox',
      label: 'Set to nofollow (legacy)',
      defaultValue: false,
      admin: {
        hidden: true,
        description:
          'Legacy field kept for migrated links. Use "Link follow behavior" instead.',
      },
    },

    {
      name: 'sponsored',
      type: 'checkbox',
      label: 'Set to sponsored',
      defaultValue: false,
      admin: {
        description:
          'Use this for paid, sponsored, affiliate, or advertising links.',
      },
    },

    {
      name: 'noopener',
      type: 'checkbox',
      label: 'Set to noopener',
      defaultValue: false,
      admin: {
        description:
          'Prevents the destination page from accessing the original page through window.opener.',
      },
    },

    {
      name: 'noreferrer',
      type: 'checkbox',
      label: 'Set to noreferrer',
      defaultValue: false,
      admin: {
        description:
          'Prevents the referring page URL from being sent to the destination.',
      },
    },
  ]

const makeLinkRichEditor = () =>
  lexicalEditor({
    features: [
      ParagraphFeature(),
      BoldFeature(),
      ItalicFeature(),
      UnderlineFeature(),
      LinkFeature({
        fields: buildLinkFeatureFields,
      }),
      InlineToolbarFeature(),
    ],
  })

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const lexicalHasText = (node: any): boolean => {
  if (!node || typeof node !== 'object') return false
  if (typeof node.text === 'string' && node.text.trim()) return true
  const children = node.root?.children ?? node.children
  return Array.isArray(children) && children.some(lexicalHasText)
}

/* -------------------------------------------------------------------------- */
/* Main rich-text content field (moved out so the tabs layout stays readable)  */
/* -------------------------------------------------------------------------- */

const contentField: Field = {
  name: 'content',
  type: 'richText',
  required: true,
  label: 'Content',

  hooks: {
    beforeValidate: [({ value }) => keepRootNotEmpty(fixUploadIds(value))],
    afterRead: [({ value }) => keepRootNotEmpty(value)],
  },

  editor: lexicalEditor({
    admin: {
      placeholder: ' ',
    },

    features: ({ defaultFeatures }) => [
      ...defaultFeatures,

      FixedToolbarFeature(),

      TextStateFeature({
        state: {
          color: textStateConfig.color,
          backgroundColor: textStateConfig.backgroundColor,
          fontFamily: textStateConfig.fontFamily,
          fontSize: textStateConfig.fontSize,
          textStyle: textStateConfig.textStyle,
          decoration: textStateConfig.decoration,
        },
      }),

      LinkFeature({
        fields: buildLinkFeatureFields,
      }),

      UploadFeature({
        collections: {
          media: {
            // NEW: per-image link options (stored inside the post, not in Media)
            fields: [
              {
                name: 'linkUrl',
                type: 'text',
                label: 'Image link URL',
                validate: (value: string | null | undefined) => {
                  if (!value) return true
                  return /^(https?:\/\/|\/|#|mailto:|tel:)/i.test(value.trim())
                    ? true
                    : 'Start with https:// (example: https://google.com), or / for pages on this site'
                },
                admin: {
                  description:
                    'Optional. If set, the image becomes a clickable link. The URL is also shown on hover. To edit Alt text and Caption, close this and click the file name under the image.',
                },
              },

              {
                name: 'openInNewTab',
                type: 'checkbox',
                label: 'Open in new tab',
                defaultValue: true,
              },

              makeFollowModeField(),

              {
                name: 'sponsored',
                type: 'checkbox',
                label: 'Set to sponsored',
                defaultValue: false,

                admin: {
                  description:
                    'Use this for paid, sponsored, affiliate, or advertising links.',
                },
              },
            ],
          },
        },
      }),

      PasteImagesFeature(),

      BlocksFeature({
        blocks: [
          CodeBlockWithPreview,

          {
            slug: 'videoEmbed',

            labels: {
              singular: 'Video / Embed',
              plural: 'Videos / Embeds',
            },

            fields: [
              {
                name: 'url',
                type: 'text',
                required: true,
                label: 'Video / Embed URL',
              },

              {
                name: 'provider',
                type: 'select',
                defaultValue: 'youtube',

                options: [
                  {
                    label: 'YouTube',
                    value: 'youtube',
                  },
                  {
                    label: 'Vimeo',
                    value: 'vimeo',
                  },
                  {
                    label: 'Other',
                    value: 'other',
                  },
                ],
              },

              {
                name: 'caption',
                type: 'text',
                label: 'Caption',
              },
            ],
          },

          {
            slug: 'videoFile',

            labels: {
              singular: 'Video File',
              plural: 'Video Files',
            },

            fields: [
              {
                name: 'video',
                type: 'upload',
                relationTo: 'media',
                required: true,

                label: 'Video File',

                admin: {
                  description:
                    'Select a self-hosted video file from the Media library.',
                },
              },

              {
                name: 'caption',
                type: 'text',
                label: 'Caption',
              },
            ],
          },

          {
            slug: 'audio',

            labels: {
              singular: 'Audio',
              plural: 'Audio',
            },

            fields: [
              {
                name: 'audio',
                type: 'upload',
                relationTo: 'media',
                required: true,

                label: 'Audio File',

                admin: {
                  description:
                    'Select an audio file from the Media library.',
                },
              },

              {
                name: 'title',
                type: 'text',
                label: 'Audio Title',

                admin: {
                  description:
                    'Optional title displayed above the audio player.',
                },
              },

              {
                name: 'caption',
                type: 'text',
                label: 'Caption',

                admin: {
                  description:
                    'Optional caption displayed below the audio player.',
                },
              },
            ],
          },

          {
            slug: 'styledBox',

            labels: {
              singular: 'Styled Box',
              plural: 'Styled Boxes',
            },

            fields: [
              {
                name: 'heading',
                type: 'text',
                label: 'Heading',
              },

              // OLD plain-text body. Kept so migrated / existing boxes keep
              // their data. Only visible when the box already has text.
              {
                name: 'text',
                type: 'textarea',
                label: 'Body Text (old plain text)',

                admin: {
                  condition: (_data, siblingData) =>
                    Boolean(siblingData?.text),
                  description:
                    'Old plain-text body. To add links, move this text into "Body (with links)" below and clear this field.',
                },
              },

              // NEW rich body: select words -> add natural internal links.
              {
                name: 'bodyRich',
                type: 'richText',
                label: 'Body (with links)',

                editor: lexicalEditor({
                  features: [
                    ParagraphFeature(),
                    BoldFeature(),
                    ItalicFeature(),
                    UnderlineFeature(),
                    UnorderedListFeature(),
                    OrderedListFeature(),
                    LinkFeature({
                      fields: buildLinkFeatureFields,
                    }),
                    InlineToolbarFeature(),
                  ],
                }),

                admin: {
                  description:
                    'Select words and click the link icon to add natural links. Use "Custom URL" (example: /blogs/best-ai-image-generator).',
                },
              },

              {
                name: 'backgroundColor',
                type: 'select',
                label: 'Background Color',

                options: [
                  { label: 'Green', value: 'green' },
                  { label: 'Yellow', value: 'yellow' },
                  { label: 'Blue', value: 'blue' },
                  { label: 'Red', value: 'red' },
                  { label: 'Gray', value: 'gray' },
                ],

                admin: {
                  description:
                    'Matches the swatch names produced by the WordPress migration background-color snapping.',
                },
              },

              {
                name: 'borderColor',
                type: 'select',
                label: 'Border Color',

                options: [
                  { label: 'Green', value: 'green' },
                  { label: 'Yellow', value: 'yellow' },
                  { label: 'Blue', value: 'blue' },
                  { label: 'Red', value: 'red' },
                  { label: 'Gray', value: 'gray' },
                  { label: 'Brand Green', value: 'brand-green' },
                ],

                admin: {
                  description:
                    'Matches the swatch names produced by the WordPress migration border-color snapping (includes brand-green for #1DBA6E).',
                },
              },

              {
                name: 'borderWidth',
                type: 'text',
                label: 'Border Width',

                admin: {
                  description:
                    'e.g. "1.5px". Taken from the original inline border-width style when present.',
                },
              },
            ],
          },

          // Quote with MULTIPLE paragraphs + links (the default "Quote" from the slash
          // menu is a single-paragraph blockquote and cannot hold more than one).
          {
            slug: 'quoteBlock',

            labels: {
              singular: 'Quote Block',
              plural: 'Quote Blocks',
            },

            fields: [
              {
                name: 'bodyRich',
                type: 'richText',
                label: 'Quote',
                required: true,

                editor: lexicalEditor({
                  features: [
                    ParagraphFeature(),
                    BoldFeature(),
                    ItalicFeature(),
                    UnderlineFeature(),
                    LinkFeature({
                      fields: buildLinkFeatureFields,
                    }),
                    InlineToolbarFeature(),
                  ],
                }),

                admin: {
                  description:
                    'Press Enter for a new paragraph. Select words and click the link icon to add a link.',
                },
              },

              {
                name: 'author',
                type: 'text',
                label: 'Author / Speaker',
              },

              {
                name: 'source',
                type: 'text',
                label: 'Role / Source',

                admin: {
                  description: 'Optional. Example: "CEO, Acme" or "Interview, March 2026".',
                },
              },
            ],
          },

          {
            slug: 'imageSlider',

            labels: {
              singular: 'Image Slider',
              plural: 'Image Sliders',
            },

            fields: [
              {
                name: 'images',
                type: 'upload',
                relationTo: 'media',
                hasMany: true,
                required: true,
                minRows: 2,
                label: 'Slider Images',
                filterOptions: { mimeType: { contains: 'image' } },
                admin: {
                  description: 'Add 2 or more images. Drag to reorder.',
                },
              },
              {
                name: 'caption',
                type: 'text',
                label: 'Caption',
                admin: {
                  description:
                    'Used only for images without Alt Text. Each image shows its own Alt Text.',
                },
              },
            ],
          },

          {
            slug: 'htmlContent',

            labels: {
              singular: 'HTML Content',
              plural: 'HTML Content Blocks',
            },

            fields: [
              {
                name: 'html',
                type: 'code',
                required: true,
                label: 'HTML',

                admin: {
                  description:
                    'Use for migrated or complex article HTML such as comparison tables, custom layouts, buttons, and other supported HTML content.',

                  components: {
                    Field:
                      '/components/admin/HTMLPreviewField#HTMLPreviewField',
                  },
                },
              },
            ],
          },

          {
            slug: 'ctaButton',
            labels: {
              singular: 'CTA Button',
              plural: 'CTA Buttons',
            },
            fields: [
              // ---------- Writers use panra main fields ----------
              {
                type: 'row',
                fields: [
                  {
                    name: 'label',
                    type: 'text',
                    required: true,
                    label: 'Button Label',
                    admin: { width: '50%' },
                  },
                  {
                    name: 'url',
                    type: 'text',
                    required: true,
                    label: 'Button URL',
                    admin: { width: '50%' },
                  },
                ],
              },
              {
                type: 'row',
                fields: [
                  {
                    name: 'alignment',
                    type: 'select',
                    label: 'Alignment',
                    defaultValue: 'center',
                    options: [
                      { label: 'Left', value: 'left' },
                      { label: 'Center', value: 'center' },
                      { label: 'Right', value: 'right' },
                    ],
                    admin: { width: '50%' },
                  },
                  {
                    name: 'openInNewTab',
                    type: 'checkbox',
                    label: 'Open in New Tab',
                    defaultValue: false,
                    admin: { width: '50%' },
                  },
                ],
              },

              // ---------- Advanced: default-a mudi irukkum ----------
              {
                type: 'collapsible',
                label: 'Advanced styling (optional)',
                admin: { initCollapsed: true },
                fields: [
                  // ---- Colors ----
                  {
                    type: 'row',
                    fields: [
                      {
                        name: 'backgroundColor',
                        type: 'text',
                        label: 'Background Color',
                        defaultValue: '#16a34a',
                        admin: { width: '50%', components: { Field: '/components/admin/CTAColorField#CTAColorField' } },
                      },
                      {
                        name: 'textColor',
                        type: 'text',
                        label: 'Text Color',
                        defaultValue: '#ffffff',
                        admin: { width: '50%', components: { Field: '/components/admin/CTAColorField#CTAColorField' } },
                      },
                    ],
                  },
                  {
                    type: 'row',
                    fields: [
                      {
                        name: 'hoverBackgroundColor',
                        type: 'text',
                        label: 'Hover Background',
                        defaultValue: '#15803d',
                        admin: { width: '50%', components: { Field: '/components/admin/CTAColorField#CTAColorField' } },
                      },
                      {
                        name: 'hoverTextColor',
                        type: 'text',
                        label: 'Hover Text Color',
                        defaultValue: '#ffffff',
                        admin: { width: '50%', components: { Field: '/components/admin/CTAColorField#CTAColorField' } },
                      },
                    ],
                  },

                  // ---- Border ----
                  {
                    type: 'row',
                    fields: [
                      {
                        name: 'borderColor',
                        type: 'text',
                        label: 'Border Color',
                        defaultValue: '#16a34a',
                        admin: { width: '50%', components: { Field: '/components/admin/CTAColorField#CTAColorField' } },
                      },
                      {
                        name: 'borderStyle',
                        type: 'select',
                        label: 'Border Style',
                        defaultValue: 'solid',
                        options: [
                          { label: 'None', value: 'none' },
                          { label: 'Solid', value: 'solid' },
                          { label: 'Dashed', value: 'dashed' },
                          { label: 'Dotted', value: 'dotted' },
                        ],
                        admin: { width: '50%' },
                      },
                    ],
                  },
                  {
                    type: 'row',
                    fields: [
                      {
                        name: 'borderWidth',
                        type: 'text',
                        label: 'Border Width',
                        defaultValue: '1px',
                        admin: { width: '50%' },
                      },
                      {
                        name: 'borderRadius',
                        type: 'text',
                        label: 'Border Radius',
                        defaultValue: '8px',
                        admin: { width: '50%' },
                      },
                    ],
                  },

                  // ---- Typography ----
                  {
                    type: 'row',
                    fields: [
                      {
                        name: 'fontSize',
                        type: 'text',
                        label: 'Font Size',
                        defaultValue: '16px',
                        admin: { width: '50%' },
                      },
                      {
                        name: 'fontWeight',
                        type: 'select',
                        label: 'Font Weight',
                        defaultValue: '700',
                        options: [
                          { label: 'Normal', value: '400' },
                          { label: 'Medium', value: '500' },
                          { label: 'Semibold', value: '600' },
                          { label: 'Bold', value: '700' },
                          { label: 'Extra Bold', value: '800' },
                        ],
                        admin: { width: '50%' },
                      },
                    ],
                  },
                  {
                    type: 'row',
                    fields: [
                      {
                        name: 'textTransform',
                        type: 'select',
                        label: 'Text Transform',
                        defaultValue: 'none',
                        options: [
                          { label: 'Normal', value: 'none' },
                          { label: 'Uppercase', value: 'uppercase' },
                          { label: 'Lowercase', value: 'lowercase' },
                          { label: 'Capitalize', value: 'capitalize' },
                        ],
                        admin: { width: '50%' },
                      },
                      {
                        name: 'letterSpacing',
                        type: 'text',
                        label: 'Letter Spacing',
                        defaultValue: '0',
                        admin: { width: '50%' },
                      },
                    ],
                  },
                  {
                    type: 'row',
                    fields: [
                      {
                        name: 'italic',
                        type: 'checkbox',
                        label: 'Italic',
                        defaultValue: false,
                        admin: { width: '50%' },
                      },
                      {
                        name: 'underline',
                        type: 'checkbox',
                        label: 'Underline',
                        defaultValue: false,
                        admin: { width: '50%' },
                      },
                    ],
                  },

                  // ---- Size, shadow & icon ----
                  {
                    type: 'row',
                    fields: [
                      {
                        name: 'padding',
                        type: 'text',
                        label: 'Padding',
                        defaultValue: '12px 20px',
                        admin: { width: '50%' },
                      },
                      {
                        name: 'minWidth',
                        type: 'text',
                        label: 'Minimum Width',
                        defaultValue: 'auto',
                        admin: { width: '50%' },
                      },
                    ],
                  },
                  {
                    type: 'row',
                    fields: [
                      {
                        name: 'shadow',
                        type: 'select',
                        label: 'Shadow',
                        defaultValue: 'small',
                        options: [
                          { label: 'None', value: 'none' },
                          { label: 'Small', value: 'small' },
                          { label: 'Medium', value: 'medium' },
                          { label: 'Large', value: 'large' },
                        ],
                        admin: { width: '33%' },
                      },
                      {
                        name: 'icon',
                        type: 'select',
                        label: 'Icon',
                        defaultValue: 'none',
                        options: [
                          { label: 'None', value: 'none' },
                          { label: 'Arrow →', value: 'arrow' },
                          { label: 'External ↗', value: 'external' },
                          { label: 'Download ↓', value: 'download' },
                        ],
                        admin: { width: '33%' },
                      },
                      {
                        name: 'iconPosition',
                        type: 'select',
                        label: 'Icon Position',
                        defaultValue: 'right',
                        options: [
                          { label: 'Left', value: 'left' },
                          { label: 'Right', value: 'right' },
                        ],
                        admin: { width: '33%' },
                      },
                    ],
                  },
                ],
              },
            ],
          },

          {
            slug: 'faq',

            labels: {
              singular: 'FAQ',
              plural: 'FAQs',
            },

            fields: [
              {
                name: 'items',
                type: 'array',
                label: 'Questions',
                minRows: 1,
                required: true,

                admin: {
                  description:
                    'Add only ONE FAQ block per post. Answers are plain text.',
                },

                fields: [
                  {
                    name: 'question',
                    type: 'text',
                    required: true,
                    label: 'Question',
                  },
                  {
                    name: 'answer',
                    type: 'textarea',
                    label: 'Answer (old plain text)',
                    admin: {
                      condition: (_data, siblingData) =>
                        Boolean(siblingData?.answer),
                      description:
                        'Old plain-text answer. Move this text into "Answer (with links)" below and clear this field.',
                    },
                  },
                  {
                    name: 'answerRich',
                    type: 'richText',
                    label: 'Answer (with links)',
                    editor: makeLinkRichEditor(),
                    validate: (value: unknown, { siblingData }: { siblingData?: any }) => {
                      if (typeof siblingData?.answer === 'string' && siblingData.answer.trim()) {
                        return true
                      }
                      return lexicalHasText(value) ? true : 'Answer is required.'
                    },
                    admin: {
                      description:
                        'Select words and click the link icon to add a link.',
                    },
                  },
                ],
              },
            ],
          },
        ],
      }),

      EXPERIMENTAL_TableFeature(),
    ],
  }),

  // NOTE: the field-level `admin.description`
  // ("Main article content. Add formatted text, ...") was removed on purpose.
}

/* -------------------------------------------------------------------------- */
/* Web revalidation                                                            */
/* -------------------------------------------------------------------------- */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function triggerWebRevalidation(doc: any, req: any, previousDoc?: any) {
  try {
    const idOf = (c: unknown) =>
      typeof c === 'object' && c !== null
        ? (c as { id?: number | string }).id
        : (c as number | string | undefined)

    const SECTION_SLUGS = SEARCH_ALLOWED_CATEGORY_SLUGS as readonly string[]

    // Returns:
    //   section = website section slug (blogs / reviews / news / ...)
    //   sub     = the post's own category slug, ONLY when it is a child of a
    //             section (listicles / informatives). undefined otherwise.
    //
    // reviews / news / alternatives / comparisons -> { section: 'reviews' }  (same as before)
    // listicle / informative (parent: Learn)      -> { section: 'blogs', sub: 'listicles' }
    // anything else (e.g. uncategorized)          -> { section: <its own slug> }  (same as before)
    const resolveCategory = async (
      c: unknown,
    ): Promise<{ section?: string; sub?: string }> => {
      let id = idOf(c)
      let direct: string | undefined

      for (let i = 0; i < 4 && id != null; i++) {
        const found = (await req.payload.findByID({
          collection: 'categories',
          id,
          depth: 0,
        })) as { slug?: unknown; parent?: unknown } | null

        const slug = typeof found?.slug === 'string' ? found.slug : undefined

        if (i === 0) direct = slug

        if (slug && SECTION_SLUGS.includes(slug)) {
          return { section: slug, sub: i > 0 ? direct : undefined }
        }

        id = idOf(found?.parent)
      }

      return { section: direct }
    }

    const current = await resolveCategory(doc.category)

    const categoryChanged =
      previousDoc && idOf(previousDoc.category) !== idOf(doc.category)

    const previous = categoryChanged
      ? await resolveCategory(previousDoc.category)
      : undefined

    const previousSlug =
      previousDoc?.slug && previousDoc.slug !== doc.slug ? previousDoc.slug : undefined

    await sendWebRevalidation(
      {
        slug: doc.slug,
        previousSlug,
        categorySlug: current.section,
        subCategorySlug: current.sub,
        previousCategorySlug: previous?.section,
        previousSubCategorySlug: previous?.sub,
        authorSlug: 'alloypress',
      },
      req.payload.logger,
      `post "${doc.slug}"`,
    )

    return current // <-- ADD
  } catch (error) {
    req.payload.logger.error(
      `Failed to trigger web revalidation for post: ${doc.slug} - ${error instanceof Error ? error.message : String(error)}`,
    )
    return undefined // <-- ADD
  }
}

export const Posts: CollectionConfig = {
  slug: 'posts',
  indexes: [{ fields: ['urlSection', 'slug'], unique: true }],
  access: {
    read: ({ req }) => {
      if (req.user) {
        return true
      }
      if (hasInternalKey(req)) {
        return {
          workflowStatus: {
            equals: 'published',
          },
        }
      }
      return false
    },

    create: isEditorOrAdmin,
    update: isEditorOrAdmin,
    delete: isAdmin,
  },

  hooks: {
    beforeValidate: [
      async ({ data, originalDoc, req }) => {
        if (!data) return data
        const cat = data.category ?? originalDoc?.category
        const id = typeof cat === 'object' ? cat?.id : cat
        if (!id) return data

        const doc = await req.payload.findByID({ collection: 'categories', id, depth: 1, req })
        const parent = typeof doc.parent === 'object' ? doc.parent : null
        data.urlSection = parent?.slug ?? doc.slug
        return data
      },
    ],
    beforeChange: [
      async ({ data, originalDoc, req }) => {
        // Read aloud: mark audio as out of date when the text no longer matches it
        const readAloud = { ...(originalDoc?.readAloud ?? {}), ...(data.readAloud ?? {}) }
        if (readAloud.audio && readAloud.textHash) {
          const text = buildReadAloudText(
            data.title ?? originalDoc?.title,
            data.content ?? originalDoc?.content,
          )
          data.readAloud = { ...readAloud, stale: hashReadAloudText(text) !== readAloud.textHash }
        } else if (data.readAloud) {
          data.readAloud = { ...readAloud, stale: false }
        }

        if (data._status === 'published') {
          if (!data.publishedAt) data.publishedAt = new Date().toISOString()
          data.workflowStatus = 'published'

          // Push: decide here so the saved version already has sendPush=false
          if (data.sendPush && !req.context?.skipPush) {
            req.context.pushNow = true
            req.context.pushAudience = data.pushAudience === 'test' ? 'test' : 'all'
            data.sendPush = false
            data.lastPushAt = new Date().toISOString()
          }
        }
        return data
      },
      indexNowBeforeChange,
    ],

    afterChange: [
      async ({ doc, previousDoc, req }) => {
        if (doc._status !== 'published' || !doc.slug) return

        const cat = await triggerWebRevalidation(doc, req, previousDoc)

        if (req.context?.pushNow) {
          const siteUrl = (process.env.SITE_URL || 'https://alloypress.com').replace(/\/$/, '')
          const cmsUrl = (process.env.CMS_PUBLIC_URL || 'https://api.alloypress.com').replace(/\/$/, '')
          const section = cat?.section ?? 'blogs'

          // featuredImage is only an ID inside the hook, so load the media doc
          let imageUrl: string | undefined
          const fi = doc.featuredImage
          if (fi) {
            const media =
              typeof fi === 'object'
                ? fi
                : await req.payload
                  .findByID({ collection: 'media', id: fi, depth: 0, req })
                  .catch(() => null)
            const u = (media as { url?: string | null } | null)?.url
            if (u) {
              const full = u.startsWith('http') ? u : `${cmsUrl}${u}`
              const MEDIA_HOST = 'https://media.alloypress.com'
              // WebP -> JPEG 1024px for push (Cloudflare resizes on the fly)
              imageUrl = full.startsWith(MEDIA_HOST)
                ? `${MEDIA_HOST}/cdn-cgi/image/width=1024,quality=80,format=jpeg${full.slice(MEDIA_HOST.length)}`
                : full
            }
          }

          // Body = SEO meta description (every post has it), excerpt as backup
          const metaDescription =
            typeof doc.meta?.description === 'string' ? doc.meta.description.trim() : ''
          const message =
            metaDescription ||
            (typeof doc.excerpt === 'string' ? doc.excerpt.trim() : '') ||
            'New on AlloyPress. Tap to read.'

          sendWebPush(
            {
              title: doc.title,
              message,
              url: `${siteUrl}/${section}/${doc.slug}`,
              image: imageUrl,
              audience: (req.context.pushAudience as 'all' | 'test') ?? 'all',
            },
            req.payload.logger,
          )
        }
      },
      indexNowAfterChange,
    ],
    afterDelete: [
      async ({ doc, req }) => {
        await triggerWebRevalidation(doc, req)
      },
      indexNowAfterDelete,
    ],
  },

  endpoints: [
    readAloudEndpoint,
    {
      path: '/search',
      method: 'get',

      handler: async (req) => {
        const denied = forbidUnlessInternalOrUser(req)
        if (denied) return denied
        if (!req.url) {
          return Response.json({
            docs: [],
            totalDocs: 0,
          })
        }

        const url = new URL(req.url)
        const query = url.searchParams.get('q')?.trim() || ''
        const requestedLimit = Number(url.searchParams.get('limit') || '20')

        if (!query) {
          return Response.json({
            docs: [],
            totalDocs: 0,
          })
        }

        try {
          const docs = await searchPostsWithSimilarity(
            req,
            query,
            requestedLimit,
          )

          return Response.json({
            docs,
            totalDocs: docs.length,
          })
        } catch (error) {
          const message =
            error instanceof Error
              ? error.message
              : String(error)

          console.error('[SEARCH ERROR]', error)

          return Response.json(
            {
              docs: [],
              totalDocs: 0,
              error: message,
            },
            { status: 500 },
          )
        }
      },
    },

    {
      // Used ONLY by the frontend preview page (server-to-server).
      // The public REST API hides drafts from anonymous requests, so the
      // preview page could never load an unpublished post. This endpoint
      // returns the latest draft, but only when the shared secret matches.
      path: '/preview-doc',
      method: 'get',

      handler: async (req) => {
        const expectedSecret = process.env.PREVIEW_SECRET

        const url = new URL(req.url || '')
        const providedSecret =
          req.headers.get('x-preview-secret') ||
          url.searchParams.get('secret')

        if (!expectedSecret || providedSecret !== expectedSecret) {
          return Response.json({ error: 'Unauthorized' }, { status: 401 })
        }

        const id = url.searchParams.get('id')

        if (!id) {
          return Response.json({ error: 'Missing id' }, { status: 400 })
        }

        try {
          const doc = await req.payload.findByID({
            collection: 'posts',
            id,
            draft: true,
            depth: 1,
            overrideAccess: true,
          })

          return Response.json(doc)
        } catch {
          return Response.json({ error: 'Not found' }, { status: 404 })
        }
      },
    },

    {
      path: '/sitemap-posts',
      method: 'get',

      handler: async (req) => {
        const denied = forbidUnlessInternalOrUser(req)
        if (denied) return denied
        const posts = await req.payload.find({
          collection: 'posts',

          where: {
            and: [
              {
                includeInSitemap: {
                  equals: true,
                },
              },
              {
                _status: {
                  equals: 'published',
                },
              },
            ],
          },

          limit: 1000,
          depth: 0,

          select: {
            title: true,
            slug: true,
            publishedAt: true,
            updatedAt: true,
            includeInSitemap: true,
          },
        })

        return Response.json({
          posts: posts.docs,
        })
      },
    },

    {
      path: '/news-sitemap-posts',
      method: 'get',

      handler: async (req) => {
        const denied = forbidUnlessInternalOrUser(req)
        if (denied) return denied
        const posts = await req.payload.find({
          collection: 'posts',

          where: {
            and: [
              {
                includeInSitemap: {
                  equals: true,
                },
              },
              {
                _status: {
                  equals: 'published',
                },
              },
              {
                publishedAt: {
                  greater_than_equal: new Date(
                    Date.now() - 2 * 24 * 60 * 60 * 1000,
                  ).toISOString(),
                },
              },
            ],
          },

          limit: 1000,
          depth: 0,

          select: {
            title: true,
            slug: true,
            publishedAt: true,
          },
        })

        return Response.json({
          posts: posts.docs,
        })
      },
    },
  ],

  admin: {
    useAsTitle: 'title',

    description:
      'Create, edit and manage AlloyPress blog posts.',

    components: {
      // WordPress-style tabs above the list: All (n) | Published (n) | Draft (n)
      beforeList: ['/components/admin/PostStatusTabs#PostStatusTabs'],

      edit: {
        beforeDocumentControls: [
          '/components/DocumentUndoRedo#DocumentUndoRedo',
        ],
      },
    },

    defaultColumns: [
      'title',
      'category',
      'author',
      'publishedAt',
      'updatedAt',
      '_status',
    ],

    livePreview: {
      url: ({ data }) => {
        // Base URL of the frontend that renders /preview/blogs/[slug].
        // Set LIVE_PREVIEW_BASE_URL in .env (e.g. http://localhost:3000 for dev,
        // or your live Cloudflare/Vercel URL) so you are not tied to one host.
        const baseUrl = (
          process.env.LIVE_PREVIEW_BASE_URL ||
          'https://alloypress.com'
        ).replace(/\/$/, '')

        const slug =
          typeof data?.slug === "string" && data.slug.trim()
            ? data.slug.trim()
            : "__preview__";

        const id =
          data?.id !== undefined && data?.id !== null
            ? String(data.id)
            : "";

        const query = new URLSearchParams()

        if (id) {
          query.set('id', id)
        }

        // same value must exist in the frontend env as PREVIEW_SECRET
        if (process.env.PREVIEW_SECRET) {
          query.set('secret', process.env.PREVIEW_SECRET)
        }

        const qs = query.toString()

        return `${baseUrl}/preview/blogs/${slug}${qs ? `?${qs}` : ''}`;
      },
    },
  },

  versions: {
    maxPerDoc: 20,

    drafts: {
      autosave: {
        interval: 2500,
        showSaveDraftButton: true,
      },
    },
  },

  fields: [
    // =====================================================================
    // RIGHT SIDEBAR (WordPress-style panels)
    // Top-level collapsible + admin.position 'sidebar' => renders in sidebar.
    // (A `tabs` field cannot be used here: seoPlugin tabbedUI rebuilds it and
    //  drops admin.position.) Unnamed collapsible => database does not change.
    // The SEO panel is moved into the sidebar from payload.config.ts.
    // Final sidebar order: Publishing -> SEO -> Excerpt -> Migration / Internal
    // =====================================================================
    {
      type: 'collapsible',
      label: 'Publishing',
      admin: {
        position: 'sidebar',
        initCollapsed: false,
      },
      fields: [
        {
          name: 'featuredImage',
          type: 'upload',
          relationTo: 'media',
          label: 'Featured Image',
        },

        {
          name: 'imagePosition',
          type: 'select',
          label: 'Image Position',
          defaultValue: 'full',

          options: [
            {
              label: 'Left',
              value: 'left',
            },
            {
              label: 'Right',
              value: 'right',
            },
            {
              label: 'Full Width',
              value: 'full',
            },
          ],
        },

        {
          name: 'category',
          type: 'relationship',
          relationTo: 'categories',
          required: true,
          hasMany: false,
          label: 'Category',

          // PHASE 2: uncomment ONLY after every "Learn" post has been moved to
          // Listicle / Informative. It hides the "Learn" parent from the picker
          // (and blocks saving a post that is still in Learn).
          // Other categories (reviews, news, ...) are not affected.
          //
          // filterOptions: { slug: { not_equals: 'blogs' } },
        },

        {
          name: 'tags',
          type: 'relationship',
          relationTo: 'tags',
          hasMany: true,
          label: 'Tags',
        },

        {
          name: 'author',
          type: 'relationship',
          relationTo: 'users',
          required: true,
          hasMany: false,
          label: 'Author',
        },

        {
          name: 'publishedAt',
          type: 'date',
          index: true,
          label: 'Published Date',

          admin: {
            // Set automatically on the first publish (see collection beforeChange
            // hook). Not editable from the admin panel. Scripts / migrations that
            // use the Local API can still set it.
            readOnly: true,
            description:
              'Set automatically when the post is first published. Cannot be edited manually.',
            date: {
              pickerAppearance: 'dayAndTime',
            },
          },
        },

        {
          name: 'workflowStatus',
          type: 'select',
          index: true,
          label: 'Workflow Status',
          defaultValue: 'draft',

          options: [
            {
              label: 'Draft',
              value: 'draft',
            },
            {
              label: 'Review',
              value: 'review',
            },
            {
              label: 'Published',
              value: 'published',
            },
          ],

          admin: {
            description:
              'Editorial workflow: Draft → Review → Published.',
          },
        },

        {
          name: 'cornerstone',
          type: 'checkbox',
          defaultValue: false,
          label: 'Cornerstone / Pillar Content',

          admin: {
            description:
              'Marks this article as important pillar content for internal linking priority.',
          },
        },

        {
          name: 'includeInSitemap',
          type: 'checkbox',
          defaultValue: true,
          label: 'Include in Sitemap',

          admin: {
            description:
              'Controls whether this published post should appear in the sitemap.',
          },
        },

        {
          name: 'redirectFrom',
          type: 'text',
          label: 'Previous URL',

          admin: {
            description:
              'Optional previous URL/slug that should redirect to this post after a URL change.',
          },
        },
      ],
    },

    // =====================================================================
    // MAIN COLUMN (left): Title, Slug, Content
    // (Excerpt moved to the sidebar, see the Excerpt panel below)
    // =====================================================================
    {
      name: 'title',
      type: 'text',
      required: true,
      label: 'Title',

      admin: {
        description:
          'The main title of the blog post.',
      },
    },

    {
      name: 'slug',
      type: 'text',
      required: true,
      index: true,
      label: 'Slug',

      admin: {
        description:
          'The URL-friendly identifier used for the post URL.',
      },
    },

    {
      name: 'urlSection',
      type: 'text',
      index: true,
      admin: { hidden: true },
    },

    contentField,

    // =====================================================================
    // EXCERPT: sidebar panel (appears after SEO, before Migration / Internal)
    // Unnamed collapsible => the `excerpt` column stays the same, no DB change.
    // =====================================================================
    {
      type: 'collapsible',
      label: 'Excerpt',
      admin: {
        position: 'sidebar',
        initCollapsed: false,
      },
      fields: [
        {
          name: 'excerpt',
          type: 'textarea',
          label: false,

          admin: {
            description:
              'Short summary used in blog listings and RSS-style outputs.',
          },
        },
      ],
    },

    // =====================================================================
    // PUSH NOTIFICATION: sidebar panel (Publishing -> SEO -> Excerpt -> Push)
    // =====================================================================
    {
      type: 'collapsible',
      label: 'Push Notification',
      admin: { position: 'sidebar', initCollapsed: false },
      fields: [
        {
          name: 'sendPush',
          type: 'checkbox',
          label: 'Send notification when published',
          defaultValue: true, // new post = ON. Old posts migration la false aagum
          admin: {
            description:
              'Publish pannumbodhu browser push anuppum. Anuppina piragu auto-OFF aagidum.',
          },
        },
        {
          name: 'pushAudience',
          type: 'radio',
          label: 'Send to',
          defaultValue: 'all',
          options: [
            { label: 'All Users', value: 'all' },
            { label: 'Test Users', value: 'test' },
          ],
          admin: {
            layout: 'vertical',
            condition: (_, siblingData) => Boolean(siblingData?.sendPush),
          },
        },
        {
          name: 'lastPushAt',
          type: 'date',
          label: 'Last notification sent',
          admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } },
        },
      ],
    },
    // =====================================================================
    // READ ALOUD: audio version of the post (Google Text-to-Speech)
    // =====================================================================
    {
      type: 'collapsible',
      label: 'Read aloud',
      admin: {
        position: 'sidebar',
        initCollapsed: false,
        description: 'Audio version of this post. Optional.',
      },
      fields: [
        {
          name: 'readAloud',
          type: 'group',
          label: false,
          fields: [
            {
              name: 'generateButton',
              type: 'ui',
              admin: {
                components: {
                  Field: '/components/admin/ReadAloudButton#ReadAloudButton',
                },
              },
            },
            {
              name: 'audio',
              type: 'upload',
              relationTo: 'media',
              label: 'Audio file',
              filterOptions: { mimeType: { contains: 'audio' } },
              admin: {
                description:
                  'Filled by the button. Clear it to remove the read aloud option from this post.',
              },
            },
            { name: 'voice', type: 'text', label: 'Voice', admin: { readOnly: true } },
            { name: 'chars', type: 'number', label: 'Characters read', admin: { readOnly: true } },
            {
              name: 'generatedAt',
              type: 'date',
              label: 'Generated at',
              admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } },
            },
            { name: 'textHash', type: 'text', admin: { hidden: true } },
            {
              name: 'stale',
              type: 'checkbox',
              defaultValue: false,
              label: 'Audio is out of date',
              admin: { readOnly: true },
            },
          ],
        },
      ],
    },

    // =====================================================================
    // MIGRATION / INTERNAL — collapsed panel in the sidebar
    // (field name stays `legacy`, so existing data is untouched)
    // =====================================================================
    {
      type: 'collapsible',
      label: 'Migration / Internal',
      admin: {
        position: 'sidebar',
        initCollapsed: true,
        description:
          'Original WordPress information used only during migration.',
      },
      fields: [
        {
          name: 'legacy',
          type: 'group',
          label: false,
          fields: [
            {
              name: 'wordpressId',
              type: 'number',
              unique: true,
              index: true,
              label: 'WordPress ID',
            },

            {
              name: 'wordpressModifiedAt',
              type: 'date',
              label: 'WordPress Modified Date',
              index: true,

              admin: {
                description:
                  'Historical WordPress "modified" date, preserved from migration. Empty for posts created directly in Payload.',
                date: {
                  pickerAppearance: 'dayAndTime',
                },
              },
            },
          ],
        },
      ],
    },
  ],
}