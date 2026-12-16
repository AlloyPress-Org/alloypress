import type { Access, CollectionConfig, Where } from 'payload'

import { forbidUnlessInternalOrUser } from '../access/internalKey'

const isAdmin: Access = ({ req }) => req.user?.role === 'admin'
const isAdminOrEditor: Access = ({ req }) =>
  ['admin', 'editor'].includes(req.user?.role as string)

const TOOL_RE = /^[a-z0-9-]{2,60}$/
const FILE_RE = /^[a-z0-9.+-]{1,20}$/
const VISITOR_RE = /^[A-Za-z0-9_-]{8,64}$/
const ACTIONS = ['download', 'install'] as const
const DEVICES = ['desktop', 'mobile', 'tablet'] as const

// Cloudflare: XX = unknown, T1 = Tor
const IGNORED_COUNTRY_CODES = ['XX', 'T1']
const regionNames = new Intl.DisplayNames(['en'], { type: 'region' })

const toCountryCode = (value: unknown): string | undefined => {
  const code = String(value || '').trim().toUpperCase()
  if (!/^[A-Z]{2}$/.test(code)) return undefined
  if (IGNORED_COUNTRY_CODES.includes(code)) return undefined
  return code
}

// CSV cell escape (+ CSV injection protection)
const csvCell = (value: unknown): string => {
  let s = value == null ? '' : String(value)
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export const ToolEvents: CollectionConfig = {
  slug: 'tool-events',

  labels: { singular: 'Install / Download', plural: 'Installs & Downloads' },

  admin: {
    useAsTitle: 'tool',
    defaultColumns: ['createdAt', 'action', 'tool', 'fileType', 'country', 'deviceType'],
    description:
      'Main: app installs (AlloyPress Tools). Secondary: file downloads from the tools. Written only by the website (anonymous, no personal data).',
    group: 'Audience',
    components: {
      beforeList: ['/components/ToolEventsStats'],
    },
  },

  defaultSort: '-createdAt',

  // Rows are written only by the endpoint below (local API bypasses access).
  access: {
    read: isAdminOrEditor,
    create: () => false,
    update: () => false,
    delete: isAdmin,
  },

  endpoints: [
    // POST /api/tool-events/track
    // Body: { tool, action: 'download'|'install', fileType?, visitorId?, page?, countryCode?, deviceType?, website? }
    {
      path: '/track',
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

        const tool = String(body.tool || '').trim().toLowerCase()
        const action = ACTIONS.find((a) => a === body.action)
        const fileType = String(body.fileType || '').trim().toLowerCase()
        const visitorId = String(body.visitorId || '')
        const deviceType = DEVICES.find((d) => d === body.deviceType)

        if (!TOOL_RE.test(tool) || !action) {
          return Response.json({ error: 'Invalid request' }, { status: 400 })
        }

        const page = String(body.page || '').replace(/[\u0000-\u001F\u007F]+/g, '').slice(0, 200)

        // Double click guard: same visitor + same action within 3s = one event
        if (VISITOR_RE.test(visitorId)) {
          const since = new Date(Date.now() - 3000).toISOString()
          const dup = await req.payload.find({
            collection: 'tool-events',
            where: {
              and: [
                { visitorId: { equals: visitorId } },
                { tool: { equals: tool } },
                { action: { equals: action } },
                { createdAt: { greater_than: since } },
              ],
            },
            limit: 1,
            depth: 0,
          })
          if (dup.docs.length) return Response.json({ ok: true, duplicate: true })
        }

        await req.payload.create({
          collection: 'tool-events',
          data: {
            tool,
            action,
            fileType: FILE_RE.test(fileType) ? fileType : undefined,
            countryCode: toCountryCode(body.countryCode),
            deviceType,
            visitorId: VISITOR_RE.test(visitorId) ? visitorId : undefined,
            page: page.startsWith('/') ? page : undefined,
          },
        })

        return Response.json({ ok: true })
      },
    },

    // GET /api/tool-events/export-csv?days=30&tool=word-counter   (admin / editor only)
    {
      path: '/export-csv',
      method: 'get',

      handler: async (req) => {
        if (!['admin', 'editor'].includes(req.user?.role as string)) {
          return Response.json({ error: 'Forbidden' }, { status: 403 })
        }

        const params = new URL(req.url || 'http://localhost').searchParams
        const days = Number(params.get('days'))
        const tool = params.get('tool')
        const action = params.get('action')

        const and: Where[] = []
        if (days > 0) {
          and.push({
            createdAt: { greater_than: new Date(Date.now() - days * 86400000).toISOString() },
          })
        }
        if (tool && TOOL_RE.test(tool)) and.push({ tool: { equals: tool } })
        if (action === 'install' || action === 'download') and.push({ action: { equals: action } })

        const rows: string[] = [
          ['date', 'tool', 'action', 'fileType', 'countryCode', 'country', 'device', 'page']
            .map(csvCell)
            .join(','),
        ]

        let page = 1
        for (;;) {
          const res = await req.payload.find({
            collection: 'tool-events',
            where: and.length ? { and } : undefined,
            sort: '-createdAt',
            limit: 1000,
            page,
            depth: 0,
          })
          for (const d of res.docs) {
            rows.push(
              [d.createdAt, d.tool, d.action, d.fileType, d.countryCode, d.country, d.deviceType, d.page]
                .map(csvCell)
                .join(','),
            )
          }
          if (!res.hasNextPage || page >= 50) break // hard cap: 50,000 rows
          page += 1
        }

        return new Response(rows.join('\n'), {
          headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': 'attachment; filename="tool-installs-downloads.csv"',
          },
        })
      },
    },
  ],

  hooks: {
    beforeChange: [
      ({ data }) => {
        if (data.countryCode) {
          data.countryCode = String(data.countryCode).toUpperCase()
          try {
            data.country = regionNames.of(data.countryCode) || null
          } catch {
            data.country = null
          }
        }
        return data
      },
    ],
  },

  fields: [
    { name: 'tool', type: 'text', required: true, index: true, admin: { readOnly: true } },
    {
      name: 'action',
      type: 'select',
      required: true,
      index: true,
      options: [
        { label: 'Download', value: 'download' },
        { label: 'Install (Add shortcut)', value: 'install' },
      ],
      admin: { readOnly: true },
    },
    {
      name: 'fileType',
      type: 'text',
      admin: { readOnly: true, description: 'txt, md, pdf, html, print, pwa ...' },
    },
    { name: 'countryCode', type: 'text', admin: { readOnly: true } },
    { name: 'country', type: 'text', admin: { readOnly: true, description: 'Auto-filled from country code.' } },
    {
      name: 'deviceType',
      type: 'select',
      options: [
        { label: 'Desktop', value: 'desktop' },
        { label: 'Mobile', value: 'mobile' },
        { label: 'Tablet', value: 'tablet' },
      ],
      admin: { readOnly: true },
    },
    {
      name: 'visitorId',
      type: 'text',
      index: true,
      admin: { readOnly: true, description: 'Anonymous browser id. Not personal data.' },
    },
    { name: 'page', type: 'text', admin: { readOnly: true } },
  ],
}