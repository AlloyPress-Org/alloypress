/**
 * Routing tests for components/admin/PasteToUpload.tsx (Ctrl+V into upload boxes).
 * Runs in jsdom, so Payload's <Dropzone> is replaced by a div with the SAME paste
 * handler Payload ships (preventDefault + stopPropagation + addFiles(clipboardData.files)).
 * No database needed.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const toast = vi.hoisted(() => ({
  info: vi.fn(),
  error: vi.fn(),
  loading: vi.fn(() => 'loading-id'),
  dismiss: vi.fn(),
}))

vi.mock('@payloadcms/ui', () => ({ toast }))

import { PasteToUpload } from '@/components/admin/PasteToUpload'

/* ---------- minimal browser APIs jsdom does not ship ---------- */

class FakeDataTransfer {
  private list: File[] = []
  private data: Record<string, string> = {}
  items = { add: (file: File) => void this.list.push(file) }
  get files() {
    return this.list as unknown as FileList
  }
  setData(type: string, value: string) {
    this.data[type] = value
  }
  getData(type: string) {
    return this.data[type] ?? ''
  }
}

class FakeClipboardEvent extends Event {
  clipboardData: FakeDataTransfer | null
  constructor(type: string, init: { bubbles?: boolean; cancelable?: boolean; clipboardData?: unknown }) {
    super(type, init)
    this.clipboardData = (init.clipboardData as FakeDataTransfer) ?? null
  }
}

const received: Array<{ box: string; files: File[] }> = []

// same behaviour as @payloadcms/ui Dropzone's own paste handler
const addDropzone = (parent: HTMLElement, id: string) => {
  const box = document.createElement('div')
  box.className = 'dropzone'
  box.id = id
  box.addEventListener('paste', (e) => {
    const ev = e as unknown as FakeClipboardEvent
    ev.preventDefault()
    ev.stopPropagation()
    if (ev.clipboardData?.files?.length) {
      received.push({ box: id, files: Array.from(ev.clipboardData.files as unknown as File[]) })
    }
  })
  parent.append(box)
  return box
}

const addField = (id: string) => {
  const field = document.createElement('div')
  field.className = 'field-type upload'
  document.body.append(field)
  const box = addDropzone(field, id)
  return { field, box }
}

const clipboard = (init: { files?: File[]; text?: string }) => {
  const dt = new FakeDataTransfer()
  init.files?.forEach((f) => dt.items.add(f))
  if (init.text) dt.setData('text/plain', init.text)
  return dt
}

// dispatches a user paste on `target`, returns true when someone called preventDefault
const paste = (target: Element, dt: FakeDataTransfer) => {
  const event = new FakeClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt })
  target.dispatchEvent(event)
  return event.defaultPrevented
}

const png = (name = 'image.png') => new File(['x'], name, { type: 'image/png' })

const fire = (type: 'pointerover' | 'pointerdown', target: Element) =>
  target.dispatchEvent(new Event(type, { bubbles: true }))

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

describe('PasteToUpload', () => {
  let root: Root
  let host: HTMLElement

  beforeEach(async () => {
    received.length = 0
    vi.clearAllMocks()
    vi.stubGlobal('DataTransfer', FakeDataTransfer)
    vi.stubGlobal('ClipboardEvent', FakeClipboardEvent)
    // jsdom has no layout: every element counts as visible unless it is display:none
    HTMLElement.prototype.checkVisibility = function (this: HTMLElement) {
      return this.style.display !== 'none'
    }
    host = document.createElement('div')
    root = createRoot(host)
    await act(async () => {
      root.render(createElement(PasteToUpload))
    })
  })

  afterEach(async () => {
    await act(async () => {
      root.unmount()
    })
    document.body.innerHTML = ''
    vi.unstubAllGlobals()
  })

  it('sends a screenshot to the only upload box and gives it a unique name', () => {
    addField('featured')
    expect(paste(document.body, clipboard({ files: [png()] }))).toBe(true)

    expect(received).toHaveLength(1)
    expect(received[0].box).toBe('featured')
    expect(received[0].files[0].name).toMatch(/^pasted-image-\d{8}-\d{6}-\d{3}-\d+\.png$/)
  })

  it('keeps a real file name', () => {
    addField('featured')
    paste(document.body, clipboard({ files: [png('my-photo.png')] }))
    expect(received[0].files[0].name).toBe('my-photo.png')
  })

  it('ignores plain text and non-image files', () => {
    addField('featured')
    expect(paste(document.body, clipboard({ text: 'hello world' }))).toBe(false)
    expect(paste(document.body, clipboard({ files: [new File(['x'], 'a.txt', { type: 'text/plain' })] }))).toBe(false)
    expect(received).toHaveLength(0)
  })

  it('asks which box when there are several and nothing is hovered or clicked', () => {
    addField('featured')
    addField('slider')

    expect(paste(document.body, clipboard({ files: [png()] }))).toBe(true)
    expect(received).toHaveLength(0)
    expect(toast.info).toHaveBeenCalledTimes(1)
  })

  it('uses the box under the mouse', () => {
    addField('featured')
    const { box } = addField('slider')

    fire('pointerover', box)
    paste(document.body, clipboard({ files: [png()] }))

    expect(received.map((r) => r.box)).toEqual(['slider'])
  })

  it('uses the field that was clicked last', () => {
    const { box } = addField('featured')
    addField('slider')

    fire('pointerdown', box)
    fire('pointerover', document.body) // mouse moved away
    paste(document.body, clipboard({ files: [png()] }))

    expect(received.map((r) => r.box)).toEqual(['featured'])
  })

  it('highlights the box that Ctrl+V will use', () => {
    addField('featured')
    const { box } = addField('slider')

    fire('pointerover', box)
    expect(box.getAttribute('data-paste-armed')).toBe('true')

    fire('pointerover', document.body)
    expect(box.hasAttribute('data-paste-armed')).toBe(false)
  })

  describe('cursor inside the rich-text editor', () => {
    let editor: HTMLElement

    beforeEach(() => {
      editor = document.createElement('div')
      editor.setAttribute('contenteditable', 'true')
      document.body.append(editor)
    })

    it('leaves the paste to the editor when the mouse merely rests on an upload box', () => {
      const { box } = addField('featured')
      fire('pointerover', box)

      expect(paste(editor, clipboard({ files: [png()] }))).toBe(false)
      expect(received).toHaveLength(0)
    })

    it('leaves the paste to the editor when there is no upload box at all', () => {
      expect(paste(editor, clipboard({ files: [png()] }))).toBe(false)
      expect(toast.info).not.toHaveBeenCalled()
    })

    it('sends the image to an upload box the user clicked (Image Slider block in the editor)', () => {
      const field = document.createElement('div')
      field.className = 'field-type upload'
      editor.append(field)
      const box = addDropzone(field, 'slider')

      fire('pointerdown', box)
      expect(paste(editor, clipboard({ files: [png()] }))).toBe(true)
      expect(received.map((r) => r.box)).toEqual(['slider'])
    })

    it('goes back to the editor after the user clicks somewhere else', () => {
      const { box } = addField('featured')
      fire('pointerdown', box)
      fire('pointerdown', editor)

      expect(paste(editor, clipboard({ files: [png()] }))).toBe(false)
      expect(received).toHaveLength(0)
    })
  })

  describe('drawers', () => {
    const openDrawer = (zIndex: number, withDropzone: boolean) => {
      const drawer = document.createElement('div')
      drawer.className = 'drawer drawer--is-open'
      drawer.style.zIndex = String(zIndex)
      document.body.append(drawer)
      if (withDropzone) addDropzone(drawer, `drawer-${zIndex}`)
      return drawer
    }

    it('targets the upload box of the open drawer, not the page behind it', () => {
      addField('featured')
      openDrawer(101, true)

      paste(document.body, clipboard({ files: [png()] }))
      expect(received.map((r) => r.box)).toEqual(['drawer-101'])
    })

    it('targets the top-most drawer', () => {
      openDrawer(101, true)
      openDrawer(102, true)

      paste(document.body, clipboard({ files: [png()] }))
      expect(received.map((r) => r.box)).toEqual(['drawer-102'])
    })

    it('does nothing when the open drawer has no upload box (e.g. the media list)', () => {
      addField('featured')
      openDrawer(101, false)

      expect(paste(document.body, clipboard({ files: [png()] }))).toBe(false)
      expect(received).toHaveLength(0)
    })
  })

  describe('image URLs', () => {
    it('keeps a URL pasted into a text input as a normal paste', () => {
      addField('featured')
      const input = document.createElement('input')
      document.body.append(input)

      expect(paste(input, clipboard({ text: 'https://example.com/a.png' }))).toBe(false)
    })

    it('downloads the image through the server and sends it to the box', async () => {
      addField('featured')

      const fetchMock = vi.fn(async () => new Response('img', { status: 200, headers: { 'Content-Type': 'image/jpeg' } }))
      vi.stubGlobal('fetch', fetchMock)

      expect(paste(document.body, clipboard({ text: 'https://cdn.example.com/photos/cat.jpg' }))).toBe(true)

      await vi.waitFor(() => expect(received).toHaveLength(1))

      expect(fetchMock).toHaveBeenCalledWith(
        '/api/media/fetch-image',
        expect.objectContaining({ method: 'POST' }),
      )
      expect(received[0].files[0].name).toBe('cat.jpg')
      expect(received[0].files[0].type).toBe('image/jpeg')
    })

    it('shows the server error when the URL is not an image', async () => {
      addField('featured')
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => Response.json({ error: 'URL is not an image' }, { status: 422 })),
      )

      paste(document.body, clipboard({ text: 'https://example.com/page' }))

      await vi.waitFor(() => expect(toast.error).toHaveBeenCalled())
      expect(String((toast.error.mock.calls as unknown[][])[0][0])).toContain('URL is not an image')
      expect(received).toHaveLength(0)
    })
  })
})