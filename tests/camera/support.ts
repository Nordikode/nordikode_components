import { vi } from 'vitest'
import { createApp, nextTick, type App, type Component } from 'vue'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import { installBrowserStubs } from '../contacts/support'

/**
 * What the camera's and the editor's tests share (SIGN-2195): happy-dom has
 * neither canvas drawing, `createImageBitmap` nor a camera. A silent 2D
 * context is enough — the tests check the contract, not the pixels (the
 * geometry and the phone's check have tests of their own).
 */
export const fakeContext = (): CanvasRenderingContext2D =>
  new Proxy({} as Record<string | symbol, unknown>, {
    get: (target, key) => {
      if (key in target) return target[key]
      if (key === 'measureText') return (text: string) => ({ width: text.length * 10 })
      if (key === 'getImageData' || key === 'createImageData') return () => ({ data: new Uint8ClampedArray(4) })
      if (key === 'createLinearGradient' || key === 'createRadialGradient' || key === 'createPattern') {
        return () => ({ addColorStop: () => {} })
      }
      return () => {}
    },
    set: (target, key, value) => {
      target[key] = value
      return true
    },
  }) as unknown as CanvasRenderingContext2D

/** Canvas, bitmaps and object URLs as far as the tests need them. Call in `beforeEach`; `vi.restoreAllMocks()` and `vi.unstubAllGlobals()` after. */
export const installCanvasStubs = (): void => {
  installBrowserStubs()

  if (typeof Element.prototype.animate !== 'function') {
    Element.prototype.animate = (() => ({ finished: Promise.resolve(), cancel() {}, onfinish: null })) as never
  }

  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => fakeContext() as never)
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (callback) {
    callback(new Blob([new Uint8Array([9, 9])], { type: 'image/jpeg' }))
  })
  vi.stubGlobal('createImageBitmap', vi.fn(() => Promise.resolve({ width: 1200, height: 1600, close: () => {} })))

  let url = 0
  vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:test/${(url += 1)}`)
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
}

let mounted: Array<{ app: App; host: HTMLElement }> = []

/** Mounts a root component with every Vuetify component, the way the apps install it. */
export const mountWithApp = (root: Component): { host: HTMLElement; unmount: () => void } => {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const app = createApp(root)
  app.use(createVuetify({ components }))
  app.mount(host)
  const entry = { app, host }
  mounted.push(entry)

  return {
    host,
    unmount: () => {
      app.unmount()
      host.remove()
      mounted = mounted.filter((item) => item !== entry)
    },
  }
}

export const unmountAll = (): void => {
  mounted.forEach(({ app, host }) => {
    app.unmount()
    host.remove()
  })
  mounted = []
  document.body.innerHTML = ''
}

/** Lets Vue render, the dialog open and the awaited promises (bitmaps, blobs) settle. */
export const flush = async (): Promise<void> => {
  for (let i = 0; i < 4; i += 1) await nextTick()
  await new Promise((resolve) => setTimeout(resolve, 0))
  await nextTick()
}

/** A button anywhere in the page (dialogs and the camera are teleported), by its label or its text. */
export const button = (name: string): HTMLButtonElement | undefined =>
  [...document.querySelectorAll<HTMLButtonElement>('button')].find(
    (candidate) => candidate.getAttribute('aria-label') === name || candidate.textContent?.trim() === name,
  )
