// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import NkPhotoEditor from '../../src/camera/NkPhotoEditor.vue'
import type { PhotoEditorInitialTool, PhotoEditorLabel, PhotoEditorResult } from '../../src/camera/types'
import { button, flush, installCanvasStubs, mountWithApp, unmountAll } from './support'

/**
 * The photo editor's contract (SIGN-1959, shared since SIGN-2195). It gets
 * one photo and the language, and answers «used» (a new photo and the
 * untouched original) or «skipped» (the original). It uploads nothing,
 * closes itself and gives the focus back. Ported from Sign's tests with the
 * texts from the package's own language files.
 */

const original = new File([new Uint8Array([1, 2, 3])], 'IMG_0042.jpg', { type: 'image/jpeg' })

type Mounted = {
  opener: HTMLButtonElement
  results: PhotoEditorResult[]
  skips: (File | Blob)[]
  unmount: () => void
}

const mountEditor = async (
  image: File | Blob = original,
  locale = 'no',
  initialTool?: PhotoEditorInitialTool,
  extra: { props?: Record<string, unknown>; slots?: Record<string, () => unknown> } = {},
): Promise<Mounted> => {
  const results: PhotoEditorResult[] = []
  const skips: (File | Blob)[] = []
  const open = ref(false)
  // As the one who opens the editor does: a button opens it, and the events close it.
  const Host = defineComponent({
    setup: () => () => [
      h('button', { type: 'button', class: 'opener', onClick: () => (open.value = true) }, 'Tegn på bildet'),
      open.value
        ? h(
            NkPhotoEditor,
            {
              image,
              locale,
              initialTool,
              ...extra.props,
              onUse: (result: PhotoEditorResult) => {
                results.push(result)
                open.value = false
              },
              onSkip: (skipped: File | Blob) => {
                skips.push(skipped)
                open.value = false
              },
            },
            extra.slots,
          )
        : null,
    ],
  })
  const { host, unmount } = mountWithApp(Host)
  const opener = host.querySelector<HTMLButtonElement>('.opener')!
  opener.focus()
  opener.click()
  await flush()
  await flush()

  return { opener, results, skips, unmount }
}

describe('NkPhotoEditor', () => {
  beforeEach(() => {
    installCanvasStubs()
  })

  afterEach(() => {
    unmountAll()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('gives the original back untouched when nothing was changed', async () => {
    const mounted = await mountEditor()

    button('Bruk bildet')!.click()
    await flush()

    expect(mounted.results).toHaveLength(1)
    expect(mounted.results[0]).toEqual({ file: original, original, edited: false })
  })

  it('gives a new photo and the untouched original when something was put on it', async () => {
    const mounted = await mountEditor()

    button('Emoji og merkelapper')!.click()
    await flush()
    button('Lekkasje')!.click()
    await flush()
    button('Bruk bildet')!.click()
    await flush()
    await flush()

    const [result] = mounted.results
    expect(result.edited).toBe(true)
    expect(result.original).toBe(original)
    expect(result.file).not.toBe(original)
    expect(result.file).toBeInstanceOf(File)
    expect((result.file as File).name).toBe('IMG_0042.jpg')
    expect(result.file.type).toBe('image/jpeg')
  })

  it('takes a Blob and gives it back as the original', async () => {
    const blob = new Blob([new Uint8Array([4, 5])], { type: 'image/png' })
    const mounted = await mountEditor(blob)

    button('Emoji og merkelapper')!.click()
    await flush()
    button('Her!')!.click()
    await flush()
    button('Bruk bildet')!.click()
    await flush()
    await flush()

    const [result] = mounted.results
    expect(result.original).toBe(blob)
    expect((result.file as File).name).toBe('photo.jpg')
  })

  it('«Skip» gives the original', async () => {
    const mounted = await mountEditor()

    button('Hopp over')!.click()
    await flush()

    expect(mounted.skips).toEqual([original])
    expect(mounted.results).toHaveLength(0)
  })

  it('skips with the original when the browser cannot open the photo', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn(() => Promise.reject(new Error('HEIC'))))
    const mounted = await mountEditor()

    expect(mounted.skips).toEqual([original])
  })

  it('closes and gives the focus back to what opened it', async () => {
    const mounted = await mountEditor()
    expect(document.activeElement).not.toBe(mounted.opener)

    button('Hopp over')!.click()
    await flush()

    expect(button('Bruk bildet')).toBeUndefined()
    expect(document.activeElement).toBe(mounted.opener)
  })

  it('the emoji sheet works with a keyboard: focus in, Escape closes, focus back', async () => {
    const mounted = await mountEditor()
    const tool = button('Emoji og merkelapper')!
    tool.focus()

    tool.click()
    await flush()
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Lukk')

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await flush()
    expect(button('Lekkasje')).toBeUndefined()
    expect(document.activeElement).toBe(tool)
    // Escape closes the sheet only, not the editor.
    expect(mounted.skips).toHaveLength(0)
  })

  it('a tap outside the sheet is a button with a label', async () => {
    await mountEditor()

    button('Emoji og merkelapper')!.click()
    await flush()
    const scrim = document.querySelector<HTMLButtonElement>('.photo-editor__sheet-scrim')!
    expect(scrim.tagName).toBe('BUTTON')
    expect(scrim.type).toBe('button')
    expect(scrim.getAttribute('aria-label')).toBe('Lukk')

    scrim.click()
    await flush()
    expect(button('Lekkasje')).toBeUndefined()
  })

  it('shows the labels it is given instead of the default set', async () => {
    await mountEditor(original, 'en', undefined, { props: { labels: [{ text: 'Cut here', color: '#e5322d' }] satisfies PhotoEditorLabel[] } })

    button('Emoji and labels')!.click()
    await flush()
    expect(button('Cut here')).toBeDefined()
    expect(button('Leak')).toBeUndefined()
  })

  it('opens the photo the way the camera meant it (the EXIF orientation)', async () => {
    await mountEditor()

    expect(createImageBitmap).toHaveBeenCalledWith(original, { imageOrientation: 'from-image' })
  })

  it('the drawing surface is a picture with a label, not a button', async () => {
    await mountEditor()

    const canvas = document.querySelector('canvas')!
    expect(canvas.getAttribute('role')).toBe('img')
    expect(canvas.getAttribute('aria-label')).toBe('Bildet du redigerer. Tegn med fingeren.')
  })

  it('shows the texts and the labels in the language it is given', async () => {
    await mountEditor(original, 'en')

    expect(button('Use photo')).toBeDefined()
    expect(button('Bruk bildet')).toBeUndefined()

    button('Emoji and labels')!.click()
    await flush()
    expect(button('Leak')).toBeDefined()
    expect(button('Lekkasje')).toBeUndefined()
  })

  it('falls back to the source language, never to Norwegian, without a language', async () => {
    await mountEditor(original, '')

    expect(button('Use photo')).toBeDefined()
  })

  // SIGN-1860: the one who opens the editor from a choice — «Arrow» by the
  // photo in the camera — lands right in the tool.
  it('opens right in the tool it is given: draw, arrow and blur', async () => {
    let mounted = await mountEditor(original, 'no', 'pen')
    expect(button('Tegn')!.getAttribute('aria-pressed')).toBe('true')
    expect(button('Fri tegning')!.getAttribute('aria-pressed')).toBe('true')
    mounted.unmount()

    mounted = await mountEditor(original, 'no', 'arrow')
    expect(button('Tegn')!.getAttribute('aria-pressed')).toBe('true')
    expect(button('Pil')!.getAttribute('aria-pressed')).toBe('true')
    mounted.unmount()

    await mountEditor(original, 'no', 'blur')
    expect(button('Sladd')!.getAttribute('aria-pressed')).toBe('true')
  })

  // SIGN-1860 (lab 9): what the person was asked to show, and the photos to switch between.
  it('shows the question the drawing answers, and the photos the opener puts in', async () => {
    await mountEditor(original, 'no', 'pen', {
      props: { hint: 'Kan du vise på bildet hvor det lekker?' },
      slots: { photos: () => h('button', { type: 'button', class: 'other-photo' }, 'Bilde 1') },
    })

    expect(document.querySelector('.photo-editor__hint')?.textContent).toBe('Kan du vise på bildet hvor det lekker?')
    expect(document.querySelector('.photo-editor__photos .other-photo')).not.toBeNull()

    // Cropping has its own choices in the same place: the photos give way.
    button('Beskjær')!.click()
    await flush()
    expect(document.querySelector('.photo-editor__photos')).toBeNull()
  })

  it('shows neither a question nor a row of photos when it is given none', async () => {
    await mountEditor()

    expect(document.querySelector('.photo-editor__hint')).toBeNull()
    expect(document.querySelector('.photo-editor__photos')).toBeNull()
  })

  it('opens without a tool chosen when it is given none', async () => {
    await mountEditor()

    expect(button('Tegn')!.getAttribute('aria-pressed')).toBe('false')
    expect(button('Sladd')!.getAttribute('aria-pressed')).toBe('false')
  })
})
