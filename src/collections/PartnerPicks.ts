import type { CollectionConfig, FieldHook, PayloadRequest } from 'payload'

import { internalOrUser } from '@/access/internalKey'
import { partnerPickAfterChange, partnerPickAfterDelete } from '@/hooks/revalidateWeb'

const isAdmin = ({ req }: { req: { user?: { role?: string } | null } }) =>
  req.user?.role === 'admin'

// Trim spaces before validation so "  Bluehost " is saved as "Bluehost".
const trimText: FieldHook = ({ value }) =>
  typeof value === 'string' ? value.trim() : value

// rel is built here so a partner link can never ship without sponsored / nofollow.
const buildRel: FieldHook = ({ siblingData }) =>
  siblingData?.linkType === 'nofollow' ? 'nofollow noopener' : 'sponsored noopener'

/**
 * Partner Picks = affiliate / partner text cards shown on every article.
 * Replaces Image Slots.
 *
 *   Desktop -> left column under "On this page" (2 cards, 3 on tall screens)
 *   Tablet / phone -> one card after section 2
 *
 * Only ACTIVE partners are used, sorted by "order".
 */
export const PartnerPicks: CollectionConfig = {
  slug: 'partner-picks',

  labels: { singular: 'Partner Pick', plural: 'Partner Picks' },

  admin: {
    useAsTitle: 'heading',
    defaultColumns: ['heading', 'body', 'active', 'order', 'linkType', 'updatedAt'],
    description:
      'Partner / affiliate text cards shown on every article. Only active partners are shown.',
  },

  defaultSort: 'order',

  hooks: {
    afterChange: [partnerPickAfterChange],
    afterDelete: [partnerPickAfterDelete],
  },

  access: {
    read: internalOrUser,
    create: isAdmin,
    update: isAdmin,
    delete: isAdmin,
  },

  fields: [
    {
      name: 'heading',
      type: 'text',
      required: true,
      maxLength: 20,
      label: 'Heading text',
      hooks: { beforeValidate: [trimText] },
      admin: { description: 'Tool name. Maximum 20 characters.' },
    },
    {
      name: 'body',
      type: 'text',
      required: true,
      maxLength: 50,
      label: 'Body text',
      hooks: { beforeValidate: [trimText] },
      admin: { description: 'What the reader gets. Maximum 50 characters (2 lines on the card).' },
    },
    {
      name: 'logo',
      type: 'upload',
      relationTo: 'media',
      label: 'Logo (optional)',
      admin: {
        description:
          'Square PNG, SVG or WebP, at least 96×96px. Shown at 32×32. No logo: the first letter of the heading is shown.',
      },
      validate: async (value: unknown, { req }: { req: PayloadRequest }) => {
        if (!value) return true

        const id =
          typeof value === 'object' && value !== null
            ? (value as { id?: number | string }).id
            : (value as number | string)

        if (id == null) return true

        let media: { mimeType?: string | null; width?: number | null; height?: number | null } | null =
          null

        try {
          media = await req.payload.findByID({ collection: 'media', id, depth: 0, req })
        } catch {
          return 'Could not read this image. Choose it again.'
        }

        const mime = media?.mimeType || ''

        if (!['image/png', 'image/svg+xml', 'image/webp'].includes(mime)) {
          return 'Logo must be a PNG, SVG or WebP image.'
        }

        // SVG has no fixed pixel size, so the size check is for PNG / WebP only.
        if (mime === 'image/svg+xml') return true

        const { width, height } = media ?? {}
        if (!width || !height) return true

        if (width !== height) return `Logo must be square (this image is ${width}×${height}px).`
        if (width < 96) return `Logo must be at least 96×96px (this image is ${width}×${height}px).`

        return true
      },
    },
    {
      name: 'url',
      type: 'text',
      required: true,
      label: 'Link URL',
      hooks: { beforeValidate: [trimText] },
      admin: { description: 'Your affiliate link. https only. Opens in a new tab.', placeholder: 'https://…' },
      validate: (value: string | null | undefined) => {
        if (!value) return 'This field is required.'

        let parsed: URL

        try {
          parsed = new URL(value.trim())
        } catch {
          return 'Enter a full link starting with https://'
        }

        if (parsed.protocol !== 'https:') return 'Only https:// links are allowed.'
        if (!parsed.hostname.includes('.')) return 'Enter a valid link.'

        return true
      },
    },
    {
      name: 'linkType',
      type: 'select',
      required: true,
      defaultValue: 'sponsored',
      label: 'Link type',
      options: [
        { label: 'Sponsored (default)', value: 'sponsored' },
        { label: 'Nofollow', value: 'nofollow' },
      ],
      admin: { description: 'Use Sponsored for anything that pays you.' },
    },
    // Computed on read: the exact rel value the frontend must output. No DB column.
    {
      name: 'rel',
      type: 'text',
      virtual: true,
      admin: { hidden: true },
      hooks: { afterRead: [buildRel] },
    },
    {
      name: 'active',
      type: 'checkbox',
      defaultValue: true,
      index: true,
      label: 'Active',
      admin: { position: 'sidebar', description: 'Untick to hide without deleting.' },
    },
    {
      name: 'order',
      type: 'number',
      required: true,
      defaultValue: 1,
      min: 0,
      index: true,
      label: 'Display order',
      admin: { position: 'sidebar', step: 1, description: 'Lower number = shown first.' },
    },
  ],
}