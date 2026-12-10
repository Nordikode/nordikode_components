// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, reactive } from 'vue'
import NkCamera from '../../src/camera/NkCamera.vue'
import type { CameraCapture, CameraShot } from '../../src/camera/types'
import { button, flush, installCanvasStubs, mountWithApp, unmountAll } from './support'

/**
 * The full-screen camera (SIGN-1892, shared since SIGN-2195). It owns the
 * camera and the surface only: it says what the person did, and shows the
 * shots, the bubble and the marks it is handed. What is guarded: a photo
 * from the viewfinder is handed over with the phone's check, the row marks
 * every photo in words too, a photo is removed in two steps, the tools by
 * the last photo open the editor, and without a camera the same surface
 * offers the file choice — with the file types the app asks for.
 */

const camera = vi.hoisted(() => ({ available: true }))

vi.mock('../../src/camera/cameraStream', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/camera/cameraStream')>()
  // happy-dom's own MediaStream: the viewfinder only takes a real one.
  const stream = new MediaStream()

  return {
    ...actual,
    openCameraStream: vi.fn(async () =>
      camera.available ? { stream, reason: null, simulated: false } : { stream: null, reason: 'unsupported', simulated: false },
    ),
    hasSeveralCameras: vi.fn(async () => false),
    stopCameraStream: vi.fn(),
    captureVideoFrame: vi.fn(async (_video: HTMLVideoElement, name: string) => ({
      file: new File([new Uint8Array([1])], name, { type: 'image/jpeg' }),
      quality: { verdict: 'ok', sharpness: 120, brightness: 130 },
      width: 1920,
      height: 1440,
    })),
  }
})

const shot = (id: string, status: CameraShot['status'], extra: Partial<CameraShot> = {}): CameraShot => ({
  id,
  previewUrl: `blob:test/${id}`,
  kind: 'photo',
  status,
  editable: true,
  ...extra,
})

const mountCamera = async (initial: Record<string, unknown> = {}) => {
  const props = reactive<Record<string, unknown>>({ locale: 'no', shots: [], ...initial })
  const events: Array<[string, unknown[]]> = []
  const record = (name: string) => (...args: unknown[]) => events.push([name, args])
  const Host = defineComponent({
    setup: () => () =>
      h(NkCamera, {
        ...props,
        onCapture: record('capture'),
        onGallery: record('gallery'),
        onKeep: record('keep'),
        onRemove: record('remove'),
        onDone: record('done'),
        onEdit: record('edit'),
      }),
  })
  mountWithApp(Host)
  await flush()
  await flush()

  return { props, events, emitted: (name: string) => events.filter(([event]) => event === name).map(([, args]) => args) }
}

const testid = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)

describe('NkCamera', () => {
  beforeEach(() => {
    camera.available = true
    installCanvasStubs()
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve())
  })

  afterEach(() => {
    unmountAll()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('takes the photo in the viewfinder and hands it over with the phone’s check', async () => {
    const camera = await mountCamera()

    expect(testid('nk-camera')?.getAttribute('aria-label')).toBe('Kamera')
    testid('nk-camera-shutter')!.click()
    await flush()

    const [[capture]] = camera.emitted('capture') as [[CameraCapture]]
    expect(capture.file).toBeInstanceOf(File)
    expect(capture.quality?.verdict).toBe('ok')
    expect(capture.source).toBe('camera')
  })

  it('says «Not now» before the first photo and «Done» after, and both close', async () => {
    const camera = await mountCamera()

    expect(testid('nk-camera-not-now')?.textContent?.trim()).toBe('Ikke nå')
    camera.props.shots = [shot('a', 'good')]
    await flush()
    expect(testid('nk-camera-not-now')).toBeNull()

    testid('nk-camera-done')!.click()
    await flush()
    expect(camera.emitted('done')).toHaveLength(1)
  })

  it('marks every photo in the row, in words too', async () => {
    await mountCamera({
      shots: [shot('a', 'good'), shot('b', 'retake'), shot('c', 'neutral', { kind: 'document', previewUrl: null, editable: false })],
    })

    const labels = [...document.querySelectorAll('[data-testid="nk-camera-shot"]')].map((element) => element.getAttribute('aria-label'))
    expect(labels).toEqual(['Bilde 1. Ser bra ut', 'Bilde 2. Bør tas på nytt', 'Bilde 3.'])
    expect(document.querySelectorAll('.nk-camera__badge--good')).toHaveLength(1)
    expect(document.querySelectorAll('.nk-camera__badge--retake')).toHaveLength(1)
    expect(testid('nk-camera-count')?.textContent).toBe('3 bilder')
  })

  it('removes a photo in two steps, so nobody loses one by accident', async () => {
    const camera = await mountCamera({ shots: [shot('a', 'good')] })
    const first = document.querySelector<HTMLButtonElement>('[data-testid="nk-camera-shot"]')!

    first.click()
    await flush()
    expect(first.getAttribute('aria-label')).toBe('Fjern bilde 1')
    expect(camera.emitted('remove')).toHaveLength(0)

    first.click()
    await flush()
    expect(camera.emitted('remove')).toEqual([['a']])
  })

  it('the tools by the last photo open the editor in that tool', async () => {
    const camera = await mountCamera({ shots: [shot('a', 'good'), shot('b', 'good')] })

    expect(testid('nk-camera-edit')?.getAttribute('aria-label')).toBe('Marker på det siste bildet')
    testid('nk-camera-edit-arrow')!.click()
    await flush()

    expect(camera.emitted('edit')).toEqual([['b', 'arrow']])
  })

  it('shows the bubble only when there is something to say, with «Keep the photo» for a photo to retake', async () => {
    const camera = await mountCamera()
    expect(testid('nk-camera-message')).toBeNull()
    // The region a screen reader follows is there before the first word, so that word is read too.
    const live = document.querySelector('.nk-camera [aria-live="polite"]')
    expect(live).not.toBeNull()

    camera.props.speaker = 'Vernerunde'
    camera.props.message = 'Dette bildet ble litt uskarpt. Kan du ta et nytt?'
    camera.props.canKeep = true
    await flush()

    expect(live?.contains(testid('nk-camera-message'))).toBe(true)
    expect(testid('nk-camera-message')?.querySelector('strong')?.textContent).toBe('Vernerunde')
    expect(testid('nk-camera-message')?.querySelector('p')?.textContent).toBe('Dette bildet ble litt uskarpt. Kan du ta et nytt?')
    testid('nk-camera-keep')!.click()
    await flush()
    expect(camera.emitted('keep')).toHaveLength(1)
  })

  it('keeps Tab to itself, so a dialog it was opened from does not take the focus behind it', async () => {
    await mountCamera()
    const seen = vi.fn()
    document.addEventListener('keydown', seen)

    testid('nk-camera-shutter')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }))
    await flush()

    expect(seen).not.toHaveBeenCalled()
    document.removeEventListener('keydown', seen)
  })

  it('closes with Escape', async () => {
    const camera = await mountCamera()

    testid('nk-camera')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await flush()

    expect(camera.emitted('done')).toHaveLength(1)
  })

  it('without a camera offers the file choice on the same surface, with the file types the app asks for', async () => {
    camera.available = false
    const mounted = await mountCamera({ accept: 'image/*,video/*', multiple: false })

    expect(testid('nk-camera-fallback')).not.toBeNull()
    expect(testid('nk-camera-shutter')).toBeNull()
    expect(button('Ta bilder nå')).toBeDefined()
    expect(button('Velg bilder eller filer')).toBeDefined()

    const gallery = testid('nk-camera-gallery-input') as HTMLInputElement
    expect(gallery.getAttribute('accept')).toBe('image/*,video/*')
    expect(gallery.multiple).toBe(false)

    const file = new File([new Uint8Array([1])], 'plan.jpg', { type: 'image/jpeg' })
    Object.defineProperty(gallery, 'files', { value: [file], configurable: true })
    gallery.dispatchEvent(new Event('change'))
    await flush()

    expect(mounted.emitted('gallery')).toEqual([[[file]]])
  })

  it('speaks the language it is given', async () => {
    await mountCamera({ locale: 'en' })

    expect(testid('nk-camera')?.getAttribute('aria-label')).toBe('Camera')
    expect(testid('nk-camera-not-now')?.textContent?.trim()).toBe('Not now')
  })
})
