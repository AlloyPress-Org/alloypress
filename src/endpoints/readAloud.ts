import crypto from 'node:crypto'

import type { Endpoint } from 'payload'

/**
 * READ ALOUD
 * ----------
 * POST /api/posts/read-aloud   (editors and admins only)
 * body: { title: string, content: <Lexical editor state> }
 *
 * 1. Turns the post into clean speech text (title + headings + paragraphs +
 *    lists + FAQ + quote/styled boxes. Skips code, tables, images, embeds, HTML).
 * 2. Cuts it into chunks under Google's 5000-byte limit and calls
 *    Google Cloud Text-to-Speech.
 * 3. Joins the MP3 parts, saves them as a Media file (R2) and returns the id.
 *
 * It does NOT touch the post. The admin button puts the returned values into
 * the form, and they are saved with the post on Save / Publish.
 *
 * Env: GOOGLE_TTS_API_KEY (required)
 *      GOOGLE_TTS_VOICE   (optional, default en-US-Neural2-F)
 *      GOOGLE_TTS_RATE    (optional, 0.25 - 2, default 1)
 */

type LexicalNode = {
  type?: string
  text?: string
  children?: LexicalNode[]
  fields?: Record<string, unknown>
}

const MAX_CHARS = 80_000
const CHUNK_BYTES = 4500 // Google limit is 5000 bytes per request
const PARALLEL_REQUESTS = 3
const END_PUNCTUATION = /[.!?…:;]["')\]]*$/

// ---------------------------------------------------------------------------
// 1. Post -> speech text
// ---------------------------------------------------------------------------

const withEnding = (text: string): string => (END_PUNCTUATION.test(text) ? text : `${text}.`)

const inlineText = (nodes: LexicalNode[] | undefined): string => {
  let text = ''

  for (const node of nodes ?? []) {
    if (node.type === 'text') text += node.text ?? ''
    else if (node.type === 'linebreak') text += ' '
    else if (node.children) text += inlineText(node.children)
  }

  return text.replace(/\s+/g, ' ').trim()
}

const richChildren = (value: unknown): LexicalNode[] | undefined => {
  const root = (value as { root?: { children?: LexicalNode[] } } | null | undefined)?.root

  return root?.children
}

const collect = (nodes: LexicalNode[] | undefined, out: string[]): void => {
  for (const node of nodes ?? []) {
    switch (node.type) {
      case 'paragraph':
      case 'quote': {
        const text = inlineText(node.children)
        if (text) out.push(text)
        break
      }

      case 'heading': {
        const text = inlineText(node.children)
        if (text) out.push(withEnding(text))
        break
      }

      case 'list': {
        for (const item of node.children ?? []) {
          const own = (item.children ?? []).filter((child) => child.type !== 'list')
          const nested = (item.children ?? []).filter((child) => child.type === 'list')
          const text = inlineText(own)
          if (text) out.push(withEnding(text))
          collect(nested, out)
        }
        break
      }

      case 'block':
        collectBlock(node.fields, out)
        break

      // code, table, upload, horizontalrule, ... are not read aloud
      default:
        break
    }
  }
}

const collectBlock = (fields: Record<string, unknown> | undefined, out: string[]): void => {
  if (!fields) return

  const plain = (value: unknown): string =>
    typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''

  switch (fields.blockType) {
    case 'faq': {
      const items = Array.isArray(fields.items) ? (fields.items as Record<string, unknown>[]) : []

      for (const item of items) {
        const question = plain(item.question)
        if (question) out.push(withEnding(question))

        const answerRich = richChildren(item.answerRich)
        if (answerRich) collect(answerRich, out)
        else {
          const answer = plain(item.answer)
          if (answer) out.push(answer)
        }
      }
      break
    }

    case 'styledBox': {
      const heading = plain(fields.heading)
      if (heading) out.push(withEnding(heading))

      const body = richChildren(fields.bodyRich)
      if (body) collect(body, out)
      else {
        const text = plain(fields.text)
        if (text) out.push(text)
      }
      break
    }

    case 'quoteBlock': {
      const body = richChildren(fields.bodyRich)
      if (body) collect(body, out)
      break
    }

    // videoEmbed, videoFile, audio, htmlContent, ctaButton: skipped
    default:
      break
  }
}

export const buildReadAloudText = (title: unknown, content: unknown): string => {
  const parts: string[] = []
  const cleanTitle = typeof title === 'string' ? title.replace(/\s+/g, ' ').trim() : ''

  if (cleanTitle) parts.push(withEnding(cleanTitle))
  collect(richChildren(content), parts)

  return parts.join('\n\n')
}

/** Short fingerprint of the speech text. Used to tell if the audio is out of date. */
export const hashReadAloudText = (text: string): string =>
  crypto.createHash('sha1').update(text).digest('hex').slice(0, 16)

// ---------------------------------------------------------------------------
// 2. Chunking
// ---------------------------------------------------------------------------

const bytes = (text: string): number => Buffer.byteLength(text, 'utf8')

const splitLongSentence = (sentence: string): string[] => {
  if (bytes(sentence) <= CHUNK_BYTES) return [sentence]

  const pieces: string[] = []
  let current = ''

  for (const word of sentence.split(' ')) {
    if (current && bytes(`${current} ${word}`) > CHUNK_BYTES) {
      pieces.push(current)
      current = word
    } else {
      current = current ? `${current} ${word}` : word
    }
  }

  if (current) pieces.push(current)

  return pieces
}

export const splitForSpeech = (text: string): string[] => {
  const chunks: string[] = []
  let current = ''

  const add = (piece: string, separator: string) => {
    if (current && bytes(current + separator + piece) > CHUNK_BYTES) {
      chunks.push(current)
      current = piece
    } else {
      current = current ? current + separator + piece : piece
    }
  }

  for (const paragraph of text.split(/\n{2,}/)) {
    const sentences =
      bytes(paragraph) > CHUNK_BYTES
        ? (paragraph.match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) ?? [paragraph]).map((s) => s.trim())
        : [paragraph]

    sentences
      .filter(Boolean)
      .flatMap(splitLongSentence)
      .forEach((sentence, index) => add(sentence, index === 0 ? '\n\n' : ' '))
  }

  if (current) chunks.push(current)

  return chunks
}

// ---------------------------------------------------------------------------
// 3. Google Text-to-Speech
// ---------------------------------------------------------------------------

const googleMessage = (body: string): string => {
  try {
    return (JSON.parse(body) as { error?: { message?: string } }).error?.message ?? body.slice(0, 200)
  } catch {
    return body.slice(0, 200)
  }
}

const synthesize = async (
  text: string,
  options: { key: string; voice: string; rate: number },
  attempt = 1,
): Promise<Buffer> => {
  const languageCode = options.voice.split('-').slice(0, 2).join('-')

  const res = await fetch('https://texttospeech.googleapis.com/v1/text:synthesize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': options.key },
    body: JSON.stringify({
      input: { text },
      voice: { languageCode, name: options.voice },
      audioConfig: { audioEncoding: 'MP3', speakingRate: options.rate },
    }),
    signal: AbortSignal.timeout(40_000),
  })

  if (!res.ok) {
    if (attempt < 2 && (res.status === 429 || res.status >= 500)) {
      await new Promise((resolve) => setTimeout(resolve, 1500))
      return synthesize(text, options, attempt + 1)
    }

    throw new Error(`Google TTS ${res.status}: ${googleMessage(await res.text())}`)
  }

  const json = (await res.json()) as { audioContent?: string }

  if (!json.audioContent) throw new Error('Google TTS returned no audio.')

  return Buffer.from(json.audioContent, 'base64')
}

// ---------------------------------------------------------------------------
// 4. Endpoint
// ---------------------------------------------------------------------------

const slugify = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'post'

export const readAloudEndpoint: Endpoint = {
  path: '/read-aloud',
  method: 'post',

  handler: async (req) => {
    const role = req.user?.role

    if (role !== 'admin' && role !== 'editor') {
      return Response.json({ error: 'Only editors and admins can generate audio.' }, { status: 403 })
    }

    const key = process.env.GOOGLE_TTS_API_KEY

    if (!key) {
      return Response.json({ error: 'GOOGLE_TTS_API_KEY is not set on the server.' }, { status: 500 })
    }

    let body: { title?: unknown; content?: unknown } | null = null

    try {
      body = req.json ? await req.json() : null
    } catch {
      body = null
    }

    const title = typeof body?.title === 'string' ? body.title.trim() : ''

    if (!title) {
      return Response.json({ error: 'Add a post title first.' }, { status: 400 })
    }

    const text = buildReadAloudText(title, body?.content)

    if (text.length < 200) {
      return Response.json({ error: 'Write some content first. There is almost nothing to read.' }, { status: 400 })
    }

    if (text.length > MAX_CHARS) {
      return Response.json(
        { error: `This post is too long for audio (${text.length} characters, limit ${MAX_CHARS}).` },
        { status: 413 },
      )
    }

    const voice = process.env.GOOGLE_TTS_VOICE || 'en-US-Neural2-F'
    const rate = Math.min(2, Math.max(0.25, Number(process.env.GOOGLE_TTS_RATE) || 1))
    const chunks = splitForSpeech(text)

    try {
      const parts: Buffer[] = []

      for (let i = 0; i < chunks.length; i += PARALLEL_REQUESTS) {
        const batch = chunks.slice(i, i + PARALLEL_REQUESTS)
        parts.push(...(await Promise.all(batch.map((chunk) => synthesize(chunk, { key, voice, rate })))))
      }

      const audio = Buffer.concat(parts)
      const textHash = hashReadAloudText(text)

      const media = await req.payload.create({
        collection: 'media',
        data: { alt: `Read aloud: ${title}`.slice(0, 200) },
        file: {
          data: audio,
          mimetype: 'audio/mpeg',
          name: `${slugify(title)}-read-aloud-${textHash.slice(0, 8)}.mp3`,
          size: audio.length,
        },
        req,
      })

      req.payload.logger.info(
        `Read aloud: ${text.length} chars, ${chunks.length} chunk(s), voice ${voice}, media ${media.id}`,
      )

      return Response.json({
        ok: true,
        mediaId: media.id,
        url: media.url ?? null,
        chars: text.length,
        chunks: chunks.length,
        voice,
        textHash,
        generatedAt: new Date().toISOString(),
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)

      req.payload.logger.error(`Read aloud failed: ${message}`)

      return Response.json({ error: message }, { status: 502 })
    }
  },
}