// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { createApp, h, ref, type Ref } from 'vue'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import FloorPlan3dView from '../../src/floor-plan/FloorPlan3dView.vue'
import FloorPlanLayerLegend from '../../src/floor-plan/FloorPlanLayerLegend.vue'
import { floorPlan3dTexts } from '../../src/floor-plan/floorPlan3dTexts'
import { floorPlan } from './support/floorPlanFixture'
import { flush, mountWithApp } from './support/mount'

// The 3D view in a box it fills (SIGN-2075): the stage is the whole box, and
// the hint and «Reset» lie over its bottom edge with whatever the page lays
// over the stage above them. The camera and the snapshots are untouched.
// happy-dom has no WebGL, so the renderer is replaced here.

const three = vi.hoisted(() => ({ renderers: [] as { reset: ReturnType<typeof vi.fn>; snapshot: ReturnType<typeof vi.fn> }[] }))

vi.mock('../../src/floor-plan/webgl', () => ({ isWebGlAvailable: () => true }))

vi.mock('../../src/floor-plan/floorPlan3dRenderer', () => ({
  createFloorPlan3dRenderer: () => {
    const renderer = {
      setScene: vi.fn(),
      resize: vi.fn(),
      orbit: vi.fn(),
      zoom: vi.fn(),
      reset: vi.fn(),
      dispose: vi.fn(),
      camera: vi.fn(() => ({ position: { x: 1, y: 7.5, height: 6 }, target: { x: 3, y: 2.1, height: 1.2 }, fieldOfView: 40 })),
      snapshot: vi.fn(async () => new Blob(['png'], { type: 'image/png' })),
    }
    three.renderers.push(renderer)

    return renderer
  },
}))

type View = { snapshot: () => Promise<Blob | null>; status: string }

const mount = async (props: Record<string, unknown>, overlay = false) => {
  const view: Ref<View | null> = ref(null)
  const el = document.createElement('div')
  document.body.appendChild(el)
  ;(globalThis as Record<string, unknown>).ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }

  const app = createApp({
    setup: () => () =>
      h(FloorPlan3dView, { ref: view, plan: floorPlan(), label: 'Plan i 3D', locale: 'no', ...props }, overlay ? { overlay: () => h('ul', { class: 'host-legend' }, 'Elektriker') } : {}),
  })
  app.use(createVuetify({ components, directives }))
  app.mount(el)
  await flush()
  await flush()

  return {
    el,
    view: view as Ref<View>,
    unmount: () => {
      app.unmount()
      el.remove()
    },
  }
}

describe('FloorPlan3dView fill (SIGN-2075)', () => {
  it('without `fill` the view is as before: the stage, then the hint and the reset under it — and no place for an overlay', async () => {
    const { el, unmount } = await mount({}, true)
    const root = el.querySelector('[data-testid="floor-plan-3d"]')!

    expect(root.getAttribute('data-status')).toBe('ready')
    expect(root.classList.contains('plan-3d--fill')).toBe(false)
    expect([...root.children].map((child) => child.className)).toEqual(['plan-3d-stage', 'plan-3d-foot'])
    expect(el.querySelector('.host-legend')).toBeNull()
    expect([...el.querySelector('.plan-3d-foot')!.children].map((child) => child.tagName.toLowerCase())).toEqual(['p', 'button'])
    unmount()
  })

  it('with `fill` the same parts are there — the hint and the reset now lie over the stage — and the page\'s overlay stands above them', async () => {
    const { el, view, unmount } = await mount({ fill: true }, true)
    const root = el.querySelector('[data-testid="floor-plan-3d"]')!
    const text = floorPlan3dTexts('no')

    expect(root.classList.contains('plan-3d--fill')).toBe(true)
    expect([...root.children].map((child) => child.className)).toEqual(['plan-3d-stage', 'plan-3d-foot'])

    const foot = [...el.querySelector('.plan-3d-foot')!.children]

    expect(foot.map((child) => child.className.split(' ')[0])).toEqual(['plan-3d-overlay', 'plan-3d-hint', 'v-btn'])
    expect(foot[0].querySelector('.host-legend')?.textContent).toBe('Elektriker')
    expect(foot[1].textContent).toContain(text.hint)

    // «Reset» still resets, and the snapshot is still the camera's.
    el.querySelector<HTMLButtonElement>('[data-testid="floor-plan-3d-reset"]')!.click()
    expect(three.renderers.at(-1)?.reset).toHaveBeenCalledTimes(1)
    expect(await view.value.snapshot()).toBeInstanceOf(Blob)
    unmount()
  })

  it('with `fill` and nothing to lay over the stage, there is no empty overlay', async () => {
    const { el, unmount } = await mount({ fill: true })

    expect(el.querySelector('.plan-3d-overlay')).toBeNull()
    unmount()
  })
})

describe('FloorPlanLayerLegend dense (SIGN-2075)', () => {
  const plan = () => {
    const document = floorPlan()

    document.rooms[0] = { ...document.rooms[0], points: [{ id: 'p1', layer: 'electrician', type: null, label: 'Stikk', at: { x: 1, y: 1 } }] } as never

    return document
  }

  it('is the same legend, tighter — the entries, the names and the toggles are untouched', async () => {
    const onUpdate = vi.fn()
    const plain = mountWithApp(FloorPlanLayerLegend, { plan: plan(), locale: 'no', names: { electrician: 'Elektriker' }, toggle: true })
    const dense = mountWithApp(FloorPlanLayerLegend, { plan: plan(), locale: 'no', names: { electrician: 'Elektriker' }, toggle: true, dense: true, 'onUpdate:hidden': onUpdate })
    await flush()

    const list = (el: HTMLElement): HTMLElement => el.querySelector<HTMLElement>('[data-testid="floor-plan-layer-legend"]')!

    expect(list(plain.el).classList.contains('layer-legend--dense')).toBe(false)
    expect(list(dense.el).classList.contains('layer-legend--dense')).toBe(true)
    expect(list(dense.el).innerHTML.replace(/ data-v-[a-z0-9]+=""/g, '')).toBe(list(plain.el).innerHTML.replace(/ data-v-[a-z0-9]+=""/g, ''))
    expect(list(dense.el).textContent).toContain('Elektriker')

    dense.el.querySelector<HTMLButtonElement>('[data-testid="floor-plan-layer-legend-electrician"]')!.click()
    expect(onUpdate).toHaveBeenCalledWith(['electrician'])

    plain.unmount()
    dense.unmount()
  })
})
