import type { Access, CollectionConfig } from 'payload'

import { forbidUnlessInternalOrUser } from '../access/internalKey'

const isAdmin: Access = ({ req }) => req.user?.role === 'admin'
const isAdminOrEditor: Access = ({ req }) =>
  ['admin', 'editor'].includes(req.user?.role as string)

const MAX_COMMENT = 200
const VISITOR_RE = /^[A-Za-z0-9_-]{8,64}$/

export const PostFeedback: CollectionConfig = {
  slug: 'post-feedback',

  labels: { singular: 'Post Feedback', plural: 'Post Feedback' },

  admin: {
    useAsTitle: 'slug',
    defaultColumns: ['slug', 'vote', 'comment', 'createdAt'],
    description: 'Helpful / Not really votes (and optional comments) from article pages.',
    group: 'Audience',
  },

  defaultSort: '-createdAt',

  // Votes are written only by the endpoint below (local API bypasses access).
  access: {
    read: isAdminOrEditor,
    create: () => false,
    update: isAdmin,
    delete: isAdmin,
  },

  // POST /api/post-feedback/vote
  // Body: { slug, vote: 'yes' | 'no', comment?, visitorId, website? }
  // Same visitor + same post = one row (re-vote or comment updates it).
  endpoints: [
    {
      path: '/vote',
      method: 'post',

      handler: async (req) => {
        const denied = forbidUnlessInternalOrUser(req)
        if (denied) return denied

        let body: Record<string, unknown> = {}
        try {
          body = (await req.json?.()) ?? {}
        } catch {
          return Response.json({ error: 'Invalid request' }, { status: 400 })
        }

        // Honeypot
        if (body.website) return Response.json({ ok: true })

        const slug = String(body.slug || '').trim().slice(0, 200)
        const vote = body.vote === 'yes' || body.vote === 'no' ? body.vote : null
        const visitorId = String(body.visitorId || '')

        if (!slug || !vote || !VISITOR_RE.test(visitorId)) {
          return Response.json({ error: 'Invalid request' }, { status: 400 })
        }

        // Comment: only for "no", one line, trimmed, max 200 chars
        const comment =
          vote === 'no'
            ? String(body.comment || '')
                .replace(/[\u0000-\u001F\u007F]+/g, ' ')
                .replace(/\s+/g, ' ')
                .trim()
                .slice(0, MAX_COMMENT)
            : ''

        const postRes = await req.payload.find({
          collection: 'posts',
          where: { slug: { equals: slug }, _status: { equals: 'published' } },
          limit: 1,
          depth: 0,
        })
        const post = postRes.docs[0]

        if (!post) return Response.json({ error: 'Not found' }, { status: 404 })

        const existing = await req.payload.find({
          collection: 'post-feedback',
          where: { and: [{ slug: { equals: slug } }, { visitorId: { equals: visitorId } }] },
          limit: 1,
          depth: 0,
        })
        const doc = existing.docs[0]

        if (doc) {
          // Send with empty comment must not wipe an earlier comment on the same "no"
          const nextComment = vote === 'no' ? comment || doc.comment || '' : ''

          await req.payload.update({
            collection: 'post-feedback',
            id: doc.id,
            data: { vote, comment: nextComment },
          })
        } else {
          await req.payload.create({
            collection: 'post-feedback',
            data: { post: post.id, slug, vote, comment, visitorId },
          })
        }

        return Response.json({ ok: true, vote })
      },
    },
  ],

  fields: [
    {
      name: 'post',
      type: 'relationship',
      relationTo: 'posts',
      index: true,
      admin: { readOnly: true },
    },
    {
      name: 'slug',
      type: 'text',
      required: true,
      index: true,
      admin: { readOnly: true },
    },
    {
      name: 'vote',
      type: 'select',
      required: true,
      index: true,
      options: [
        { label: 'Helpful', value: 'yes' },
        { label: 'Not really', value: 'no' },
      ],
    },
    {
      name: 'comment',
      type: 'text',
      maxLength: MAX_COMMENT,
      admin: { description: 'Optional "What was missing?" note (Not really only).' },
    },
    {
      name: 'visitorId',
      type: 'text',
      index: true,
      admin: { readOnly: true, description: 'Anonymous browser id. Not personal data.' },
    },
  ],
}