'use client'

import { useEffect } from 'react'
import { toast } from '@payloadcms/ui'

const DROPZONE = '.dropzone'
const DRAWER = '.drawer'
const UPLOAD_FIELD = '.field-type.upload, .file-field'
const TEXT_FIELD =
  'input:not([type="file"]):not([type="checkbox"]):not([type="radio"]), textarea, select'
const RICH_TEXT = '[contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"]'
const ARMED_ATTR = 'data-paste-armed'

const EDITOR_ROOT = '.rich-text-lexical, .lexical-block, .LexicalEditorTheme__block'

const PASTE_INPUT_ATTR = 'data-paste-input'

const FETCH_TIMEOUT_MS = 30_000

const EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/bmp': 'bmp',
  'image/svg+xml': 'svg',
}

const GENERIC_NAME = /^(image|blob|screenshot|unnamed|untitled|clipboard)([\s_-]*\(?\d+\)?)?(\.[a-z0-9]+)?$/i

let nameCounter = 0

const pad = (n: number, length = 2) => String(n).padStart(length, '0')

const timestamp = () => {
  const d = new Date()
  return (
    `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-` +
    `${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}-${pad(d.getMilliseconds(), 3)}`
  )
}

const withProperName = (file: File): File => {
  if (file.name && !GENERIC_NAME.test(file.name)) return file

  const ext = EXT_BY_MIME[file.type] ?? (file.type.split('/')[1] || 'png').split('+')[0]

  return new File([file], `pasted-image-${timestamp()}-${++nameCounter}.${ext}`, {
    type: file.type,
    lastModified: file.lastModified,
  })
}

const getImageFiles = (data: DataTransfer): File[] => {
  const files = Array.from(data.files ?? []).filter((f) => f.type.startsWith('image/'))
  if (files.length) return files

  const fromItems: File[] = []
  for (const item of Array.from(data.items ?? [])) {
    if (item.kind !== 'file' || !item.type.startsWith('image/')) continue
    const file = item.getAsFile()
    if (file) fromItems.push(file)
  }
  return fromItems
}

const looksLikeImageUrl = (text: string) => /^https?:\/\/\S+$/i.test(text)

const fetchRemoteImage = async (url: string): Promise<File> => {
  const res = await fetch('/api/media/fetch-image', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  })

  if (!res.ok) {
    const json = await res.json().catch(() => ({}))
    throw new Error(json?.error || `HTTP ${res.status}`)
  }

  const blob = await res.blob()

  let name = 'image'
  try {
    const last = decodeURIComponent(new URL(url).pathname.split('/').pop() || '')
    if (/^[\w.-]+\.(png|jpe?g|gif|webp|avif)$/i.test(last)) name = last
  } catch {
    name = 'image'
  }

  return withProperName(new File([blob], name, { type: blob.type }))
}

const isVisible = (el: Element) => {
  const node = el as HTMLElement & { checkVisibility?: () => boolean }
  return typeof node.checkVisibility === 'function'
    ? node.checkVisibility()
    : node.getClientRects().length > 0
}

const firstVisible = (list: Iterable<Element>): HTMLElement | null => {
  for (const el of list) if (isVisible(el)) return el as HTMLElement
  return null
}

const topmostDrawer = (): HTMLElement | null => {
  let top: HTMLElement | null = null
  let topZ = -Infinity

  document.querySelectorAll<HTMLElement>(DRAWER).forEach((drawer) => {
    const z = Number.parseInt(drawer.style.zIndex || '0', 10) || 0
    if (z >= topZ) {
      topZ = z
      top = drawer
    }
  })

  return top
}

const pageDropzones = (): HTMLElement[] =>
  Array.from(document.querySelectorAll<HTMLElement>(DROPZONE)).filter(
    (el) => isVisible(el) && !el.closest(DRAWER),
  )

let delivering = false

const deliver = (dropzone: HTMLElement, files: File[]): boolean => {
  const transfer = new DataTransfer()
  files.forEach((file) => transfer.items.add(file))

  let event: Event | null = null

  try {
    const paste = new ClipboardEvent('paste', {
      bubbles: true,
      cancelable: true,
      clipboardData: transfer,
    })
    if (paste.clipboardData?.files?.length) event = paste
  } catch {
    event = null
  }

  if (!event) {
    try {
      event = new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer })
    } catch {
      return false
    }
  }

  const holder = dropzone.parentElement
  const blocker = (e: Event) => {
    if (delivering) e.stopPropagation()
  }

  delivering = true
  holder?.addEventListener('paste', blocker)
  holder?.addEventListener('drop', blocker)
  try {
    return !dropzone.dispatchEvent(event)
  } finally {
    delivering = false
    holder?.removeEventListener('paste', blocker)
    holder?.removeEventListener('drop', blocker)
  }
}

export const PasteToUpload = () => {
  useEffect(() => {
    let clickedField: HTMLElement | null = null
    let armed: HTMLElement | null = null
    let lastHovered: HTMLElement | null = null
    let lastX = -1
    let lastY = -1

    const clickedDropzone = () =>
      clickedField?.isConnected ? firstVisible(clickedField.querySelectorAll(DROPZONE)) : null

    const hovered = (): HTMLElement | null => {
      if (lastX < 0 || lastY < 0) return null
      const el = document.elementFromPoint(lastX, lastY)
      const box = (el?.closest(DROPZONE) as HTMLElement | null) ?? null
      return box && isVisible(box) ? box : null
    }

    const resolvePageDropzone = (inRichText: boolean, allowOnlyOne: boolean) => {
      const explicit = clickedDropzone()
      if (explicit) return explicit

      const hover = hovered()
      if (hover && (!inRichText || hover.closest(EDITOR_ROOT))) return hover

      if (inRichText) return null

      if (allowOnlyOne) {
        const all = pageDropzones()
        if (all.length === 1) return all[0]
      }
      return null
    }

    const refreshArmed = () => {
      const inRichText = Boolean(document.activeElement?.closest(RICH_TEXT))
      const next = topmostDrawer() ? null : resolvePageDropzone(inRichText, false)

      if (next === armed) return
      armed?.removeAttribute(ARMED_ATTR)
      next?.setAttribute(ARMED_ATTR, 'true')
      armed = next
    }

    const ensureInputs = () => {
      document.querySelectorAll<HTMLElement>(DROPZONE).forEach((box) => {
        if (box.closest(DRAWER)) return
        if (box.querySelector(`[${PASTE_INPUT_ATTR}]`)) return

        const input = document.createElement('input')
        input.type = 'text'
        input.readOnly = true
        input.setAttribute(PASTE_INPUT_ATTR, 'true')
        input.placeholder = 'Click here, then Ctrl+V'
        input.title = 'Click here and press Ctrl+V to paste an image into this box'
        input.autocomplete = 'off'
        input.style.cssText =
          'flex:0 0 auto;display:inline-block;box-sizing:border-box;width:160px;height:30px;' +
          'margin:0 0 0 8px;padding:4px 10px;font-size:12px;line-height:1;' +
          'border:1px dashed var(--theme-elevation-300,#9ca3af);border-radius:4px;' +
          'background:transparent;color:inherit;cursor:pointer;'
        input.addEventListener('focus', () => {
          input.style.borderColor = '#16a34a'
          input.style.background = 'rgba(22,163,74,0.08)'
        })
        input.addEventListener('blur', () => {
          input.style.borderColor = ''
          input.style.background = 'transparent'
        })

        const group = box.querySelector('button')?.parentElement
        if (group && group !== box && box.contains(group)) {
          group.insertAdjacentElement('afterend', input)
        } else {
          box.appendChild(input)
        }
      })
    }

    let raf = 0
    const scheduleEnsure = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(ensureInputs)
    }
    ensureInputs()
    const observer = new MutationObserver(scheduleEnsure)
    observer.observe(document.body, { childList: true, subtree: true })

    const onPointerMove = (event: PointerEvent) => {
      lastX = event.clientX
      lastY = event.clientY

      const target = event.target instanceof Element ? event.target : null
      const next = (target?.closest(DROPZONE) as HTMLElement | null) ?? null
      if (next === lastHovered) return
      lastHovered = next
      refreshArmed()
    }

    const onPointerDown = (event: PointerEvent) => {
      lastX = event.clientX
      lastY = event.clientY

      const target = event.target instanceof Element ? event.target : null
      clickedField = (target?.closest(UPLOAD_FIELD) as HTMLElement | null) ?? null
      refreshArmed()
    }

    const onPaste = (event: ClipboardEvent) => {
      if (delivering) return

      const data = event.clipboardData
      if (!data) return

      const plain = data.getData('text/plain').trim()
      const images = getImageFiles(data)
      const imageUrl = !images.length && !plain.includes('\n') && looksLikeImageUrl(plain) ? plain : ''

      if (!images.length && !imageUrl) return

      const target = event.target instanceof Element ? event.target : null
      const pasteInput = target?.closest(`[${PASTE_INPUT_ATTR}]`) ?? null
      const inRichText = Boolean(target?.closest(RICH_TEXT))
      const inTextField = !pasteInput && Boolean(target?.closest(TEXT_FIELD))

      if (inTextField && plain) return

      let dropzone: HTMLElement | null

      const drawer = topmostDrawer()

      if (pasteInput) {
        dropzone = pasteInput.closest<HTMLElement>(DROPZONE)
        if (!dropzone) return
      } else if (drawer) {
        dropzone = firstVisible(drawer.querySelectorAll(DROPZONE))
        if (!dropzone || inRichText) return
      } else {
        dropzone = resolvePageDropzone(inRichText, true)

        if (!dropzone) {
          if (inRichText || pageDropzones().length === 0) return

          event.preventDefault()
          event.stopImmediatePropagation()
          toast.info(
            'Which upload box should get this image? Move the mouse over a box (or click its paste field) and press Ctrl+V again.',
          )
          return
        }
      }

      event.preventDefault()
      event.stopImmediatePropagation()

      const box = dropzone

      if (images.length) {
        if (!deliver(box, images.map(withProperName))) {
          toast.error('Could not paste into this upload box (it may be read-only, or you may not have permission).')
        }
        return
      }

      void (async () => {
        const loading = toast.loading('Downloading image…')
        try {
          const file = await fetchRemoteImage(imageUrl)
          toast.dismiss(loading)

          if (!box.isConnected) {
            toast.error('The upload box was closed. Reopen it and paste again.')
            return
          }
          if (!deliver(box, [file])) {
            toast.error('Could not paste into this upload box (it may be read-only, or you may not have permission).')
          }
        } catch (e) {
          toast.dismiss(loading)
          toast.error(`Could not download the image: ${e instanceof Error ? e.message : 'unknown error'}`)
        }
      })()
    }

    window.addEventListener('paste', onPaste, true)
    window.addEventListener('pointermove', onPointerMove, true)
    window.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('focusin', refreshArmed, true)

    return () => {
      window.removeEventListener('paste', onPaste, true)
      window.removeEventListener('pointermove', onPointerMove, true)
      window.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('focusin', refreshArmed, true)
      armed?.removeAttribute(ARMED_ATTR)
      observer.disconnect()
      cancelAnimationFrame(raf)
      document.querySelectorAll(`[${PASTE_INPUT_ATTR}]`).forEach((el) => el.remove())
    }
  }, [])

  return null
}