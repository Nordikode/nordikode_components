// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, reactive } from 'vue'
import NkPhotoCapture from '../../src/camera/NkPhotoCapture.vue'
import type { PhotoQuality } from '../../src/camera/photoQuality'
import type { PhotoCaptureItem } from '../../src/camera/types'
import { button, flush, installCanvasStubs, mountWithApp, unmountAll } from './support'

/**
 * The finished camera (SIGN-2195): the camera and the editor from Sign put
 * together for every other place a photo is taken. What is guarded: every
 * photo gets the phone's mark, a photo the phone is unsure of gets a word in
 * the bubble and can be kept or replaced by the next one, a photo drawn on
 * replaces the one in the row, one-photo places keep only the last, and the
 * app gets the files in the order they were taken — never losing one — with
 * what the person did with each (`edited`, for Proof's photo page, SIGN-2205).
 */

const camera = vi.hoisted(() => ({
  qualities: [] as PhotoQuality[],
  count: 0,
}))

vi.mock('../../src/camera/cameraStream', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/camera/cameraStream')>()
  const stream = new MediaStream()

  return {
    ...actual,
    openCameraStream: vi.fn(async () => ({ stream, reason: null, simulated: false })),
    hasSeveralCameras: vi.fn(async () => false),
    stopCameraStream: vi.fn(),
    captureVideoFrame: vi.fn(async () => {
      camera.count += 1

      return {
        file: new File([new Uint8Array([camera.count])], `camera-${camera.count}.jpg`, { type: 'image/jpeg' }),
        quality: camera.qualities.shift() ?? { verdict: 'ok', sharpness: 120, brightness: 130 },
        width: 1920,
        height: 1440,
      }
    }),
  }
})

const sharp: PhotoQuality = { verdict: 'ok', sharpness: 120, brightness: 130 }
const blurry: PhotoQuality = { verdict: 'blurry', sharpness: 12, brightness: 130 }

const mountCapture = async (initial: Record<string, unknown> = {}) => {
  const props = reactive<Record<string, unknown>>({ locale: 'no', ...initial })
  const done: File[][] = []
  const items: PhotoCaptureItem[][] = []
  const onDone = (files: File[], captured: PhotoCaptureItem[]) => {
    done.push(files)
    items.push(captured)
  }
  const Host = defineComponent({
    setup: () => () => h(NkPhotoCapture, { ...props, onDone }),
  })
  mountWithApp(Host)
  await flush()
  await flush()

  return { props, done, items }
}

/** Opens the editor from the camera's «Draw» by the last photo. */
const openEditor = async () => {
  testid('nk-camera-edit-pen')!.click()
  await flush()
  await flush()
}

const useInEditor = async () => {
  button('Bruk bildet')!.click()
  await flush()
  await flush()
}

const testid = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const shotLabels = () => [...document.querySelectorAll('[data-testid="nk-camera-shot"]')].map((element) => element.getAttribute('aria-label'))

const shoot = async () => {
  testid('nk-camera-shutter')!.click()
  await flush()
}

describe('NkPhotoCapture', () => {
  beforeEach(() => {
    camera.qualities = []
    camera.count = 0
    installCanvasStubs()
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve())
  })

  afterEach(() => {
    unmountAll()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('marks a sharp photo as good, and gives the app the photos in the order they were taken', async () => {
    const { done } = await mountCapture()

    await shoot()
    await shoot()

    expect(shotLabels()).toEqual(['Bilde 1. Ser bra ut', 'Bilde 2. Ser bra ut'])
    testid('nk-camera-done')!.click()
    await flush()

    expect(done).toHaveLength(1)
    expect(done[0].map((file) => file.name)).toEqual(['camera-1.jpg', 'camera-2.jpg'])
  })

  it('«Not now» before any photo gives an empty list', async () => {
    const { done } = await mountCapture()

    testid('nk-camera-not-now')!.click()
    await flush()

    expect(done).toEqual([[]])
  })

  it('says what is wrong with a blurry photo, and the next photo replaces it', async () => {
    camera.qualities = [blurry, sharp]
    const { done } = await mountCapture({ message: 'Rømningsvei merket' })

    expect(testid('nk-camera-message')?.textContent).toContain('Rømningsvei merket')
    await shoot()

    expect(shotLabels()).toEqual(['Bilde 1. Bør tas på nytt'])
    expect(testid('nk-camera-message')?.textContent).toContain('Dette bildet ble litt uskarpt. Kan du ta et nytt?')
    expect(testid('nk-camera-keep')).not.toBeNull()

    await shoot()

    expect(shotLabels()).toEqual(['Bilde 1. Ser bra ut'])
    expect(testid('nk-camera-message')?.textContent).toContain('Rømningsvei merket')
    testid('nk-camera-done')!.click()
    await flush()
    expect(done[0].map((file) => file.name)).toEqual(['camera-2.jpg'])
  })

  it('«Keep the photo» keeps a photo the phone was unsure of', async () => {
    camera.qualities = [blurry]
    await mountCapture()

    await shoot()
    testid('nk-camera-keep')!.click()
    await flush()

    expect(shotLabels()).toEqual(['Bilde 1. Ser bra ut'])
    expect(testid('nk-camera-message')).toBeNull()
  })

  it('never loses a photo: one the phone was unsure of goes with «Done» too', async () => {
    camera.qualities = [blurry]
    const { done } = await mountCapture()

    await shoot()
    testid('nk-camera-done')!.click()
    await flush()

    expect(done[0].map((file) => file.name)).toEqual(['camera-1.jpg'])
  })

  it('a one-photo place keeps only the last photo', async () => {
    const { done } = await mountCapture({ multiple: false })

    await shoot()
    await shoot()

    expect(shotLabels()).toEqual(['Bilde 1. Ser bra ut'])
    testid('nk-camera-done')!.click()
    await flush()
    expect(done[0].map((file) => file.name)).toEqual(['camera-2.jpg'])
  })

  it('takes files from the gallery with the file types the place asks for', async () => {
    const { done } = await mountCapture({ accept: 'image/*,application/pdf' })
    const gallery = testid('nk-camera-gallery-input') as HTMLInputElement
    const photo = new File([new Uint8Array([1])], 'skilt.jpg', { type: 'image/jpeg' })
    const sheet = new File([new Uint8Array([2])], 'rutine.pdf', { type: 'application/pdf' })

    expect(gallery.getAttribute('accept')).toBe('image/*,application/pdf')
    Object.defineProperty(gallery, 'files', { value: [photo, sheet], configurable: true })
    gallery.dispatchEvent(new Event('change'))
    await flush()

    expect(document.querySelectorAll('[data-testid="nk-camera-shot"][data-kind="document"]')).toHaveLength(1)
    testid('nk-camera-done')!.click()
    await flush()
    expect(done[0]).toEqual([photo, sheet])
  })

  it('a photo drawn on replaces the one in the row', async () => {
    const { done } = await mountCapture()

    await shoot()
    testid('nk-camera-edit-pen')!.click()
    await flush()
    await flush()

    // The editor opened right in «Draw», on the photo (the camera's own «Draw» stays under it).
    const editor = document.querySelector<HTMLElement>('.photo-editor')!
    expect(editor.querySelector('button[aria-label="Tegn"]')?.getAttribute('aria-pressed')).toBe('true')
    button('Emoji og merkelapper')!.click()
    await flush()
    button('Her!')!.click()
    await flush()
    button('Bruk bildet')!.click()
    await flush()
    await flush()

    expect(button('Bruk bildet')).toBeUndefined()
    testid('nk-camera-done')!.click()
    await flush()

    expect(done[0]).toHaveLength(1)
    expect(done[0][0].name).toBe('camera-1.jpg')
    expect(done[0][0].size).toBe(2)
  })

  it('tells the app which photos were drawn on, file by file in the same order', async () => {
    const { done, items } = await mountCapture()

    // The first photo gets a label…
    await shoot()
    await openEditor()
    button('Emoji og merkelapper')!.click()
    await flush()
    button('Her!')!.click()
    await flush()
    await useInEditor()

    // …the second is opened in the editor and used as it was, and the third is never opened.
    await shoot()
    await openEditor()
    await useInEditor()
    await shoot()

    testid('nk-camera-done')!.click()
    await flush()

    expect(done[0].map((file) => file.name)).toEqual(['camera-1.jpg', 'camera-2.jpg', 'camera-3.jpg'])
    expect(items[0].map((item) => item.edited)).toEqual([true, false, false])
    expect(items[0].map((item) => item.file)).toEqual(done[0])
    expect(items[0][0].file.size).toBe(2)
  })

  it('a new photo in a one-photo place is not edited, even when the one it replaces was', async () => {
    const { items } = await mountCapture({ multiple: false })

    await shoot()
    await openEditor()
    button('Emoji og merkelapper')!.click()
    await flush()
    button('Her!')!.click()
    await flush()
    await useInEditor()
    await shoot()

    testid('nk-camera-done')!.click()
    await flush()

    expect(items[0]).toHaveLength(1)
    expect(items[0][0]).toMatchObject({ edited: false })
    expect(items[0][0].file.name).toBe('camera-2.jpg')
  })

  it('shows what the photo belongs to in the bubble', async () => {
    await mountCapture({ title: 'Vernerunde', message: 'Brannslukker kontrollert' })

    expect(testid('nk-camera-message')?.querySelector('strong')?.textContent).toBe('Vernerunde')
    expect(testid('nk-camera-message')?.querySelector('p')?.textContent).toBe('Brannslukker kontrollert')
  })
})
