// app/api/helpful/route.ts
//
// Browser -> this route (server side) -> Payload POST /api/post-feedback/vote
// The internal key stays on the server, it never reaches the browser.

import { NextResponse } from 'next/server'

const VISITOR_RE = /^[A-Za-z0-9_-]{8,64}$/
const MAX_COMMENT = 200

/** "/reviews/canva-ai?x=1" -> "canva-ai" (last path segment = post slug) */
function slugFromPath(value: unknown): string {
  if (typeof value !== 'string') return ''

  try {
    const pathname = new URL(value, 'http://localhost').pathname
    const last = pathname.split('/').filter(Boolean).pop() || ''
    return decodeURIComponent(last).trim().slice(0, 200)
  } catch {
    return ''
  }
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null)

  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  }

  const slug = slugFromPath(body.path)
  const vote = body.vote === 'yes' || body.vote === 'no' ? body.vote : null
  const visitorId = String(body.visitorId || '')

  if (!slug || !vote || !VISITOR_RE.test(visitorId)) {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  }

  // Comment is only for "Not really": one line, max 200 characters
  const comment =
    vote === 'no'
      ? String(body.comment || '')
          .replace(/[\u0000-\u001F\u007F]+/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, MAX_COMMENT)
      : ''

  const baseUrl = process.env.PAYLOAD_API_URL || 'http://localhost:3001/api'
  const key = process.env.PAYLOAD_INTERNAL_KEY

  if (!baseUrl || !key) {
    console.error('Helpful: PAYLOAD_API_URL / PAYLOAD_INTERNAL_KEY missing')
    return NextResponse.json({ error: 'Server misconfigured.' }, { status: 500 })
  }

  try {
    const res = await fetch(`${baseUrl.replace(/\/$/, '')}/post-feedback/vote`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-internal-key': key,
      },
      body: JSON.stringify({ slug, vote, comment, visitorId, website: '' }),
      cache: 'no-store',
    })

    if (!res.ok) {
      console.error('Helpful: Payload responded', res.status)
      return NextResponse.json(
        { error: 'Could not save your feedback.' },
        { status: res.status === 400 || res.status === 404 ? res.status : 502 },
      )
    }

    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('Helpful: request failed', err)
    return NextResponse.json({ error: 'Could not save your feedback.' }, { status: 502 })
  }
}