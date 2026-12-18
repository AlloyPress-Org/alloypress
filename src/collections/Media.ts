import type { Access, CollectionConfig, Endpoint } from 'payload'

import { fetchImageSafely, ImportError } from '../utils/safeFetchImage'

const isAdmin: Access = ({ req }) => {
  return req.user?.role === 'admin'
}

const isEditorOrAdmin: Access = ({ req }) => {
  return req.user?.role === 'admin' || req.user?.role === 'editor'
}

const isAuthenticated: Access = ({ req }) => {
  return Boolean(req.user)
}

/* -------------------------------------------------------------------------- */
/* FILENAME SLUGIFY                                                           */
/* Removes % # ? & ' " : ; ( ) , and spaces so R2 / Cloudflare URLs never 400 */
/* -------------------------------------------------------------------------- */

const slugifyBase = (text: string): string => {
  return (
    text
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/%/g, ' percent')
      .replace(/&/g, ' and ')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 100) || 'media'
  )
}

const slugifyFilename = (original: string): string => {
  const dot = original.lastIndexOf('.')
  const hasExt = dot > 0 && dot < original.length - 1
  const base = hasExt ? original.slice(0, dot) : original
  const ext = hasExt ? original.slice(dot + 1).toLowerCase() : ''

  const slug = slugifyBase(base)

  return ext ? `${slug}.${ext}` : slug
}

/* -------------------------------------------------------------------------- */
/* IMPORT IMAGE FROM URL (used when pasting from Google Docs)                 */
/* POST /api/media/import-from-url  { url, alt }  ->  { id }                  */
/* -------------------------------------------------------------------------- */

// Any public http(s) host is allowed; SSRF protection lives in utils/safeFetchImage.
const MAX_IMPORT_BYTES = 15 * 1024 * 1024

const EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/avif': 'avif',
}

const importFromUrl: Endpoint = {
  path: '/import-from-url',
  method: 'post',

  handler: async (req) => {
    const role = req.user?.role

    if (role !== 'admin' && role !== 'editor') {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }

    let body: { url?: string; alt?: string } = {}

    try {
      body = (await req.json?.()) ?? {}
    } catch {
      return Response.json({ error: 'Invalid JSON' }, { status: 400 })
    }

    const src = body.url?.trim()

    if (!src) {
      return Response.json({ error: 'url is required' }, { status: 400 })
    }

    let buffer: Buffer
    let mimetype: string

    try {
      if (src.startsWith('data:image/')) {
        const match = src.match(/^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i)

        if (!match) throw new ImportError('Invalid data URL', 400)

        mimetype = match[1].toLowerCase()
        buffer = Buffer.from(match[2], 'base64')
      } else {
        ;({ buffer, mimetype } = await fetchImageSafely(src, {
          maxBytes: MAX_IMPORT_BYTES,
        }))
      }

      // SVG can carry scripts -> never import it from a paste
      if (!EXT_BY_MIME[mimetype]) {
        throw new ImportError(`Unsupported image type: ${mimetype}`, 415)
      }

      if (buffer.length > MAX_IMPORT_BYTES) {
        throw new ImportError('Image is too large')
      }
    } catch (error) {
      return Response.json(
        { error: error instanceof Error ? error.message : 'Download failed' },
        { status: error instanceof ImportError ? error.status : 422 },
      )
    }

    const alt = body.alt?.trim() || 'Image'
    const ext = EXT_BY_MIME[mimetype] ?? 'png'
    const name = `${slugifyBase(alt)}-${Date.now()}.${ext}`

    try {
      const doc = await req.payload.create({
        collection: 'media',
        // Google Docs alt text doubles as the caption (editable later in Media)
        data: { alt, ...(body.alt?.trim() ? { caption: alt } : {}) },
        file: {
          data: buffer,
          mimetype,
          name,
          size: buffer.length,
        },
        user: req.user,
        overrideAccess: false,
        depth: 0,
      })

      return Response.json({ id: doc.id })
    } catch (error) {
      return Response.json(
        { error: error instanceof Error ? error.message : 'Upload failed' },
        { status: 500 },
      )
    }
  },
}

/* -------------------------------------------------------------------------- */
/* FETCH IMAGE FOR THE UPLOAD BOXES (Ctrl+V of an image URL)                  */
/* POST /api/media/fetch-image  { url }  ->  the image bytes                  */
/* The admin turns the bytes into a File and hands it to the normal upload    */
/* box, so the usual drawer / validation / R2 flow runs. The browser cannot   */
/* download most hosts itself (CORS), the server can. Nothing is saved here.  */
/* -------------------------------------------------------------------------- */

const fetchImage: Endpoint = {
  path: '/fetch-image',
  method: 'post',

  handler: async (req) => {
    const role = req.user?.role

    if (role !== 'admin' && role !== 'editor') {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }

    let src = ''

    try {
      const body = (await req.json?.()) as { url?: string } | undefined
      src = body?.url?.trim() ?? ''
    } catch {
      return Response.json({ error: 'Invalid JSON' }, { status: 400 })
    }

    if (!src) {
      return Response.json({ error: 'url is required' }, { status: 400 })
    }

    try {
      const { buffer, mimetype } = await fetchImageSafely(src, {
        maxBytes: MAX_IMPORT_BYTES,
      })

      // SVG can carry scripts -> same allow-list as the paste import
      if (!EXT_BY_MIME[mimetype]) {
        throw new ImportError(`Unsupported image type: ${mimetype}`, 415)
      }

      return new Response(new Uint8Array(buffer), {
        status: 200,
        headers: {
          'Content-Type': mimetype,
          'Content-Length': String(buffer.length),
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      })
    } catch (error) {
      return Response.json(
        { error: error instanceof Error ? error.message : 'Download failed' },
        { status: error instanceof ImportError ? error.status : 422 },
      )
    }
  },
}

/* -------------------------------------------------------------------------- */
/* COLLECTION                                                                 */
/* -------------------------------------------------------------------------- */

export const Media: CollectionConfig = {
  slug: 'media',

  access: {
    read: () => true,
    create: isEditorOrAdmin,
    update: isEditorOrAdmin,
    delete: isEditorOrAdmin,
  },

  endpoints: [importFromUrl, fetchImage],

  hooks: {
    // Clean the filename before it is stored in R2, so the URL is always safe.
    beforeOperation: [
      ({ args, operation }) => {
        if (operation === 'create' || operation === 'update') {
          const file = (args as { req?: { file?: { name?: string } } }).req
            ?.file

          if (file?.name) {
            file.name = slugifyFilename(file.name)
          }
        }

        return args
      },
    ],
  },

  admin: {
    useAsTitle: 'filename',

    defaultColumns: [
      'filename',
      'mimeType',
      'alt',
      'title',
      'updatedAt',
    ],
  },

  upload: {
    disableLocalStorage: true,

    mimeTypes: [
      'image/*',
      'application/pdf',
      'audio/*',
    ],

    adminThumbnail: ({ doc }) => {
      const publicURL = process.env.R2_PUBLIC_URL

      if (!publicURL) {
        return ''
      }

      const media = doc as {
        filename?: string
        sizes?: {
          thumbnail?: {
            filename?: string
          }
        }
      }

      const thumbnailFilename =
        media.sizes?.thumbnail?.filename || media.filename

      if (!thumbnailFilename) {
        return ''
      }

      return `${publicURL.replace(/\/$/, '')}/${thumbnailFilename}`
    },

    imageSizes: [
      {
        name: 'thumbnail',
        width: 400,
        height: 300,
        position: 'centre',
      },
    ],

    formatOptions: {
      format: 'webp',
    },
  },

  fields: [
    {
      name: 'wordpressId',
      type: 'number',
      unique: true,

      admin: {
        description:
          'Original WordPress media ID used for migration mapping.',
      },
    },

    {
      name: 'originalUrl',
      type: 'text',

      admin: {
        description:
          'Original WordPress media URL used during migration.',
      },
    },

    {
      // Not required any more: drag & drop / paste works without typing alt.
      // If left empty it is auto-filled from the filename. Edit it later for SEO.
      name: 'alt',
      type: 'text',
      label: 'Alt Text',

      admin: {
        description:
          'Alternative text for accessibility and image SEO. If left empty, it is auto-filled from the filename. Edit it later for better SEO. For audio files, use a short descriptive text.',
      },

      hooks: {
        beforeValidate: [
          ({ value, originalDoc, req }) => {
            if (typeof value === 'string' && value.trim()) {
              return value
            }

            const raw =
              req?.file?.name || originalDoc?.filename || 'media'

            return (
              raw
                .replace(/\.[^.]+$/, '')
                .replace(/[-_]+/g, ' ')
                .replace(/\s+/g, ' ')
                .trim() || 'Image'
            )
          },
        ],
      },
    },

    {
      name: 'title',
      type: 'text',
      label: 'Media Title',

      admin: {
        description:
          'Title used for identifying and managing the media.',
      },
    },

    {
      name: 'caption',
      type: 'textarea',
      label: 'Caption',

      admin: {
        description:
          'Optional caption displayed with the media. Supports bold, italic, underline, links, and left/center/right alignment.',

        components: {
          Field:
            '/components/admin/MediaCaptionField#MediaCaptionField',
        },
      },
    },

    {
      name: 'description',
      type: 'textarea',
      label: 'Description',

      admin: {
        description:
          'Optional description containing additional information about the media.',
      },
    },
  ],
}