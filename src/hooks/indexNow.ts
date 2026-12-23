import type {
  CollectionAfterChangeHook,
  CollectionAfterDeleteHook,
  CollectionBeforeChangeHook,
  PayloadRequest,
} from 'payload'

// IndexNow: live published content maarum podhu mattum search engines-ku URL anuppum.
// INDEXNOW_KEY env illana edhuvum anuppaadhu (local dev safe).

const ENDPOINT = 'https://api.indexnow.org/indexnow'
// Revalidation (3s) + second edge purge (75s) mudinja apram submit
const DEBOUNCE_MS = 90_000
const MAX_WAIT_MS = 5 * 60_000
const RETRY_MS = [30_000, 120_000, 600_000]

type Logger = { info: (m: string) => void; error: (m: string) => void }
type Doc = Record<string, unknown>

const siteUrl = () => (process.env.SITE_URL || 'https://alloypress.com').replace(/\/$/, '')
const enabled = () => Boolean(process.env.INDEXNOW_KEY)

/* ---------------------------------- queue --------------------------------- */

const queue = new Set<string>()
let timer: ReturnType<typeof setTimeout> | undefined
let firstQueuedAt = 0

async function send(host: string, urlList: string[], logger: Logger, attempt = 0): Promise<void> {
  const key = process.env.INDEXNOW_KEY as string
  let status: number | string
  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ host, key, urlList }),
      signal: AbortSignal.timeout(10_000),
    })
    status = res.status
  } catch (err) {
    status = err instanceof Error ? err.message : String(err)
  }

  const line = `IndexNow ${new Date().toISOString()} status=${status} urls=${urlList.join(' ')}`
  if (status === 200 || status === 202) return logger.info(line)
  logger.error(line)

  const retryable = typeof status === 'string' || status === 429 || status >= 500
  if (retryable && attempt < RETRY_MS.length) {
    setTimeout(() => void send(host, urlList, logger, attempt + 1), RETRY_MS[attempt])
  }
}

function flush(logger: Logger) {
  const urls = [...queue]
  queue.clear()
  firstQueuedAt = 0

  // IndexNow: oru request = oru host
  const byHost = new Map<string, string[]>()
  for (const url of urls) {
    const { host } = new URL(url)
    byHost.set(host, [...(byHost.get(host) ?? []), url])
  }
  for (const [host, list] of byHost) {
    for (let i = 0; i < list.length; i += 10_000) {
      void send(host, list.slice(i, i + 10_000), logger)
    }
  }
}

export function queueIndexNow(urls: string[], logger: Logger): void {
  if (!enabled() || urls.length === 0) return
  for (const url of urls) queue.add(new URL(url).href)
  firstQueuedAt ||= Date.now()
  clearTimeout(timer)
  const wait = Math.max(0, Math.min(DEBOUNCE_MS, firstQueuedAt + MAX_WAIT_MS - Date.now()))
  timer = setTimeout(() => flush(logger), wait)
}

/* --------------------------------- helpers -------------------------------- */

const stable = (value: unknown): string =>
  JSON.stringify(value, (_k, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)))
      : v,
  )

// Visitor-ku theriyara fields mattum. Admin-only changes ignore.
const POST_FIELDS = [
  'title', 'slug', 'urlSection', 'excerpt', 'content', 'featuredImage',
  'imagePosition', 'category', 'tags', 'author', 'meta',
]
const PAGE_IGNORE = new Set(['updatedAt', 'createdAt'])

const pick = (doc: Doc) => Object.fromEntries(POST_FIELDS.map((f) => [f, doc[f] ?? null]))

const postUrl = (doc: Doc) =>
  doc.slug ? `${siteUrl()}/${doc.urlSection || 'blogs'}/${doc.slug}` : undefined

/** featuredImage, OG image, editor uploads and image blocks -> media ids */
export function mediaIds(doc: Doc): Set<string> {
  const ids = new Set<string>()
  const add = (v: unknown) => {
    if (Array.isArray(v)) return v.forEach(add)
    const id = v && typeof v === 'object' ? (v as Doc).id : v
    if (typeof id === 'number' || typeof id === 'string') ids.add(String(id))
  }
  const walk = (node: unknown) => {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) return node.forEach(walk)
    const n = node as Doc
    if (n.type === 'upload' && n.relationTo === 'media') add(n.value)
    if (n.blockType === 'imageSlider') add(n.images)
    Object.values(n).forEach(walk)
  }

  add(doc.featuredImage)
  const meta = doc.meta as { image?: unknown; openGraph?: { image?: unknown } } | undefined
  add(meta?.image)
  add(meta?.openGraph?.image)
  walk(doc.content)
  return ids
}

async function imageUrls(ids: string[], req: PayloadRequest): Promise<string[]> {
  if (ids.length === 0) return []
  const { docs } = await req.payload.find({
    collection: 'media',
    where: { id: { in: ids } },
    depth: 0,
    pagination: false,
    req,
  })
  return (docs as { url?: string | null; mimeType?: string | null }[])
    .filter((m) => m.mimeType?.startsWith('image/') && m.url?.startsWith('https://'))
    .map((m) => m.url as string)
}

// Main table = live version. Autosave / Save Draft versions table-la mattum irukkum.
async function livePost(id: number | string, req: PayloadRequest): Promise<Doc | null> {
  const doc = await req.payload.findByID({
    collection: 'posts',
    id,
    depth: 0,
    draft: false,
    disableErrors: true,
    req,
  })
  return (doc as unknown as Doc) ?? null
}

const isAutosave = (req: PayloadRequest) => String(req.query?.autosave) === 'true'
const fail = (req: PayloadRequest, err: unknown) =>
  req.payload.logger.error(`IndexNow hook error: ${err instanceof Error ? err.message : String(err)}`)

/* ---------------------------------- posts --------------------------------- */

export const indexNowBeforeChange: CollectionBeforeChangeHook = async ({ data, originalDoc, req }) => {
  if (!enabled() || isAutosave(req) || originalDoc?.id == null) return data
  try {
    const live = await livePost(originalDoc.id, req)
    // bulk edit-la req.context share aagum, so id vechu key
    req.context[`indexNow:${originalDoc.id}`] = live?._status === 'published' ? live : null
  } catch (err) {
    fail(req, err)
  }
  return data
}

export const indexNowAfterChange: CollectionAfterChangeHook = async ({ doc, operation, req }) => {
  if (!enabled() || isAutosave(req) || req.context.skipIndexNow) return doc
  try {
    const before = req.context[`indexNow:${doc.id}`] as Doc | null | undefined
    // update-la "before" theriyalana guess panna vendaam
    if (operation === 'update' && before === undefined) return doc

    const live = await livePost(doc.id, req)
    const after = live?._status === 'published' ? live : null

    // Draft save / never published
    if (!before && !after) return doc
    // Unpublish
    if (before && !after) {
      queueIndexNow([postUrl(before)].filter(Boolean) as string[], req.payload.logger)
      return doc
    }
    if (!after) return doc
    // Unchanged save / admin-only change
    if (before && stable(pick(before)) === stable(pick(after))) return doc

    const oldUrl = before ? postUrl(before) : undefined
    const newUrl = postUrl(after)
    const oldIds = before ? mediaIds(before) : new Set<string>()
    const newIds = [...mediaIds(after)].filter((id) => !oldIds.has(id))

    queueIndexNow(
      [...([oldUrl, newUrl].filter(Boolean) as string[]), ...(await imageUrls(newIds, req))],
      req.payload.logger,
    )
  } catch (err) {
    fail(req, err)
  }
  return doc
}

export const indexNowAfterDelete: CollectionAfterDeleteHook = async ({ doc, req }) => {
  const url = doc?._status === 'published' ? postUrl(doc) : undefined
  if (url) queueIndexNow([url], req.payload.logger)
}

/* ---------------------------------- pages --------------------------------- */

const pageUrl = (doc: Doc | undefined) =>
  doc?.status === 'published' && doc.slug ? `${siteUrl()}/${doc.slug}` : undefined

const pageContent = (doc: Doc) =>
  Object.fromEntries(Object.entries(doc).filter(([k]) => !PAGE_IGNORE.has(k)))

export const indexNowPageAfterChange: CollectionAfterChangeHook = async ({ doc, previousDoc, req }) => {
  const oldUrl = pageUrl(previousDoc)
  const newUrl = pageUrl(doc)
  if (oldUrl && newUrl && stable(pageContent(previousDoc)) === stable(pageContent(doc))) return doc
  queueIndexNow([oldUrl, newUrl].filter(Boolean) as string[], req.payload.logger)
  return doc
}

export const indexNowPageAfterDelete: CollectionAfterDeleteHook = async ({ doc, req }) => {
  const url = pageUrl(doc)
  if (url) queueIndexNow([url], req.payload.logger)
}