'use client'

import React, { useEffect, useState } from 'react'
import { useConfig, useField, useForm } from '@payloadcms/ui'

type Props = { path: string }

type GenerateResult = {
  ok?: boolean
  error?: string
  mediaId?: number | string
  url?: string | null
  chars?: number
  voice?: string
  textHash?: string
  generatedAt?: string
}

/**
 * "Generate audio" button for the Read aloud panel.
 * Sends the title + content currently on screen (no need to save first),
 * then fills the Read aloud fields. The audio is stored with the post on
 * Save draft / Publish.
 */
export const ReadAloudButton: React.FC<Props> = ({ path }) => {
  const { config } = useConfig()
  const { getData } = useForm()

  // sibling fields live next to this button, e.g. readAloud.audio
  const base = path.replace(/\.[^.]+$/, '')

  const audio = useField<number | string | null>({ path: `${base}.audio` })
  const voice = useField<string | null>({ path: `${base}.voice` })
  const chars = useField<number | null>({ path: `${base}.chars` })
  const generatedAt = useField<string | null>({ path: `${base}.generatedAt` })
  const textHash = useField<string | null>({ path: `${base}.textHash` })
  const stale = useField<boolean | null>({ path: `${base}.stale` })

  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const [audioUrl, setAudioUrl] = useState<string | null>(null)

  const api = `${config.serverURL || ''}${config.routes?.api || '/api'}`
  const audioId =
    typeof audio.value === 'object' && audio.value !== null
      ? (audio.value as { id?: number | string }).id
      : audio.value

  // show a player for the audio that is already attached
  useEffect(() => {
    if (audioId == null || audioId === '') {
      setAudioUrl(null)
      return
    }

    const controller = new AbortController()

    fetch(`${api}/media/${audioId}?depth=0`, { credentials: 'include', signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((doc: { url?: string | null } | null) => setAudioUrl(doc?.url || null))
      .catch(() => undefined)

    return () => controller.abort()
  }, [audioId, api])

  const generate = async () => {
    if (audioId && !window.confirm('This post already has audio. Replace it with new audio?')) return

    const data = getData() as { title?: string; content?: unknown }

    setBusy(true)
    setMessage(null)

    try {
      const res = await fetch(`${api}/posts/read-aloud`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: data.title, content: data.content }),
      })

      const json = (await res.json().catch(() => ({}))) as GenerateResult

      if (!res.ok || !json.ok || json.mediaId == null) {
        throw new Error(json.error || `Audio generation failed (${res.status}).`)
      }

      audio.setValue(json.mediaId)
      voice.setValue(json.voice ?? null)
      chars.setValue(json.chars ?? null)
      generatedAt.setValue(json.generatedAt ?? null)
      textHash.setValue(json.textHash ?? null)
      stale.setValue(false)
      if (json.url) setAudioUrl(json.url)

      setMessage({ kind: 'ok', text: 'Audio is ready. Click Save draft or Publish to keep it with this post.' })
    } catch (error) {
      setMessage({ kind: 'error', text: error instanceof Error ? error.message : String(error) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div style={{ marginBottom: 'var(--base, 24px)' }}>
      <button
        type="button"
        onClick={generate}
        disabled={busy}
        style={{
          width: '100%',
          padding: '10px 14px',
          font: 'inherit',
          fontWeight: 600,
          cursor: busy ? 'wait' : 'pointer',
          color: 'var(--theme-bg)',
          background: 'var(--theme-elevation-800)',
          border: 0,
          borderRadius: 'var(--style-radius-s, 4px)',
          opacity: busy ? 0.6 : 1,
        }}
      >
        {busy ? 'Generating audio… (can take up to a minute)' : audioId ? 'Regenerate audio' : 'Generate audio'}
      </button>

      {stale.value && !busy ? (
        <div style={{ marginTop: 8, fontSize: 13, color: 'var(--theme-warning-500, #b45309)' }}>
          The post changed after this audio was made. Regenerate it so the audio matches the text.
        </div>
      ) : null}

      {message ? (
        <div
          role="status"
          style={{
            marginTop: 8,
            fontSize: 13,
            color: message.kind === 'error' ? 'var(--theme-error-500)' : 'var(--theme-success-500, #15803d)',
          }}
        >
          {message.text}
        </div>
      ) : null}

      {audioUrl ? (
        // eslint-disable-next-line jsx-a11y/media-has-caption
        <audio controls preload="none" src={audioUrl} style={{ width: '100%', marginTop: 10 }} />
      ) : null}
    </div>
  )
}