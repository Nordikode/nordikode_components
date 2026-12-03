// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, ref, type Ref } from 'vue'
import FloorPlanDrawing from '../../src/floor-plan/FloorPlanDrawing.vue'
import { SPLIT_END_REACH } from '../../src/floor-plan/floorPlanEditing'
import type { FloorPlanZoomState } from '../../src/floor-plan/floorPlanViewport'
import { floorPlan } from './support/floorPlanFixture'
import { flush, mountWithApp } from './support/mount'

// Fill, zoom and pan in the drawing (SIGN-2075). With `fill` the drawing is
// the box it is given, and with `zoomable` the person can zoom and move the
// view — without that getting in the way of selecting, dragging, splitting a
// room or drawing in a layer. Without `fill` nothing has changed.
//
// happy-dom has no layout: the box is what `clientWidth`/`clientHeight` say
// here, and the screen's pixels are the drawing's.

type Exposed = { zoomIn: () => void; zoomOut: () => void; fit: () => void; zoomState: FloorPlanZoomState }

const sizes = { width: 0, height: 0 }

Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => sizes.width })
Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => sizes.height })

afterEach(() => {
  sizes.width = 0
  sizes.height = 0
})

const numbers = (text: string | null | undefined): number[] => (text ?? '').match(/-?\d+(\.\d+)?/g)?.map(Number) ?? []

const placement = (svg: SVGSVGElement): { x: number; y: number; scale: number } => {
  const [x, y, scale] = numbers(svg.querySelector('.fp-plan')?.getAttribute('transform'))

  return { x, y, scale }
}

/** Where a point of the plan (metres) is on the screen right now. */
const screen = (svg: SVGSVGElement, at: { x: number; y: number }): { clientX: number; clientY: number } => {
  const { x, y, scale } = placement(svg)

  return { clientX: at.x * scale + x, clientY: at.y * scale + y }
}

const pointer = (svg: SVGSVGElement, type: string, at: { clientX: number; clientY: number }, init: PointerEventInit = {}): PointerEvent => {
  const event = new PointerEvent(type, { bubbles: true, cancelable: true, button: 0, pointerId: 1, pointerType: 'mouse', ...at, ...init })

  svg.dispatchEvent(event)

  return event
}

const wheel = (svg: SVGSVGElement, at: { clientX: number; clientY: number }, deltaY: number, init: WheelEventInit = {}): WheelEvent => {
  // happy-dom's WheelEvent carries no pointer position: a mouse event named `wheel`, with the wheel's numbers, does.
  const event = Object.assign(new MouseEvent('wheel', { bubbles: true, cancelable: true, ...at, ...init }), { deltaY, deltaMode: 0 }) as unknown as WheelEvent

  svg.dispatchEvent(event)

  return event
}

const key = (svg: SVGSVGElement, name: string, type = 'keydown', init: KeyboardEventInit = {}): KeyboardEvent => {
  const event = new KeyboardEvent(type, { bubbles: true, cancelable: true, key: name, ...init })

  svg.dispatchEvent(event)

  return event
}

const mount = async (props: Record<string, unknown> = {}, box = { width: 1000, height: 700 }) => {
  sizes.width = box.width
  sizes.height = box.height

  const drawing: Ref<Exposed | null> = ref(null)
  const handlers = {
    onSelect: vi.fn(),
    onDrag: vi.fn(),
    onDragEnd: vi.fn(),
    onNudge: vi.fn(),
    onPlace: vi.fn(),
    onSplitPick: vi.fn(),
    onZoom: vi.fn(),
  }
  const el = document.createElement('div')
  document.body.appendChild(el)

  const app = createApp({
    setup: () => () => h(FloorPlanDrawing, { ref: drawing, plan: floorPlan(), label: 'Plan', locale: 'no', fill: true, zoomable: true, ...handlers, ...props }),
  })
  app.mount(el)
  await flush()

  return {
    el,
    svg: el.querySelector<SVGSVGElement>('svg')!,
    drawing: drawing as Ref<Exposed>,
    ...handlers,
    unmount: () => {
      app.unmount()
      el.remove()
    },
  }
}

describe('FloorPlanDrawing fill (SIGN-2075)', () => {
  it('without `fill` the drawing is as before: as large as the plan needs, at most `maxHeight`, and no zoom', async () => {
    sizes.width = 1000
    sizes.height = 700

    const { el, unmount } = mountWithApp(FloorPlanDrawing, { plan: floorPlan(), label: 'Plan', locale: 'no', zoomable: true, interactive: true })
    await flush()

    const svg = el.querySelector<SVGSVGElement>('svg')!
    const before = svg.querySelector('.fp-plan')?.getAttribute('transform')

    // The plan is 6 × 4.2 m: the height (520) decides, and the picture is only as wide as the plan.
    expect(Number(svg.getAttribute('height'))).toBe(520)
    expect(Number(svg.getAttribute('width'))).toBeLessThan(1000)
    expect(el.querySelector('.floor-plan--fill')).toBeNull()
    expect(el.querySelector('[data-testid="floor-plan-zoom-status"]')).toBeNull()

    expect(wheel(svg, { clientX: 100, clientY: 100 }, -300).defaultPrevented).toBe(false)
    key(svg, '+')
    await flush()

    expect(svg.querySelector('.fp-plan')?.getAttribute('transform')).toBe(before)
    unmount()
  })

  it('with `fill` the picture is the box, and the plan is fitted to its width AND height, in the middle', async () => {
    const { el, svg, unmount } = await mount({ zoomable: false })

    expect(el.querySelector('.floor-plan')?.classList.contains('floor-plan--fill')).toBe(true)
    expect(svg.getAttribute('viewBox')).toBe('0 0 1000 700')

    // 30 px of air: the height decides — (700 − 60) / 4.2 — and the plan's middle (3, 2.1) is the box's.
    const { x, y, scale } = placement(svg)

    expect(scale).toBeCloseTo(640 / 4.2, 3)
    expect(3 * scale + x).toBeCloseTo(500, 1)
    expect(2.1 * scale + y).toBeCloseTo(350, 1)
    // A picture that only fills is still a picture.
    expect(svg.getAttribute('role')).toBe('img')
    expect(svg.getAttribute('tabindex')).toBeNull()
    unmount()

    // A tall box: now the width decides.
    const tall = await mount({ zoomable: false }, { width: 400, height: 900 })

    expect(placement(tall.svg).scale).toBeCloseTo(340 / 6, 3)
    expect(tall.svg.getAttribute('viewBox')).toBe('0 0 400 900')
    tall.unmount()
  })

  it('`maxHeight` is not read with `fill`', async () => {
    const { svg, unmount } = await mount({ maxHeight: 200 })

    expect(placement(svg).scale).toBeCloseTo(640 / 4.2, 3)
    unmount()
  })
})

describe('FloorPlanDrawing zoom and pan (SIGN-2075)', () => {
  it('the wheel zooms about the pointer: what is under it stays under it, and the page does not scroll', async () => {
    const { svg, drawing, onZoom, unmount } = await mount()
    const corner = { x: 2.4, y: 2.6 }
    const at = screen(svg, corner)

    expect(wheel(svg, at, -300).defaultPrevented).toBe(true)
    await flush()

    const after = screen(svg, corner)

    expect(drawing.value.zoomState.zoom).toBeGreaterThan(1)
    expect(after.clientX).toBeCloseTo(at.clientX, 0)
    expect(after.clientY).toBeCloseTo(at.clientY, 0)
    expect(onZoom).toHaveBeenLastCalledWith(expect.objectContaining({ fitted: false, canZoomOut: true, canZoomIn: true }))

    // Out again, all the way: fitted.
    wheel(svg, at, 5000)
    wheel(svg, at, 5000)
    wheel(svg, at, 5000)
    await flush()

    expect(drawing.value.zoomState).toEqual({ zoom: 1, fitted: true, canZoomIn: true, canZoomOut: false })
    expect(placement(svg).scale).toBeCloseTo(640 / 4.2, 3)
    unmount()
  })

  it('`zoomIn()`, `zoomOut()` and `fit()` are for the host\'s buttons; the level stops at the limit and is read aloud', async () => {
    const { el, svg, drawing, onZoom, unmount } = await mount()
    const status = (): string => (el.querySelector('[data-testid="floor-plan-zoom-status"]')?.textContent ?? '').replace(/\s/g, ' ')

    expect(drawing.value.zoomState).toEqual({ zoom: 1, fitted: true, canZoomIn: true, canZoomOut: false })
    expect(status()).toBe('')

    drawing.value.zoomIn()
    drawing.value.zoomIn()
    await flush()

    expect(drawing.value.zoomState.zoom).toBeCloseTo(2, 2)
    expect(placement(svg).scale).toBeCloseTo((640 / 4.2) * 2, 1)
    // About the middle of the box: the plan's middle is still there.
    expect(screen(svg, { x: 3, y: 2.1 }).clientX).toBeCloseTo(500, 0)
    expect(status()).toBe('Zoom 200 %')
    expect(el.querySelector('[data-testid="floor-plan-zoom-status"]')?.getAttribute('role')).toBe('status')

    for (let step = 0; step < 10; step += 1) {
      drawing.value.zoomIn()
    }
    await flush()

    expect(drawing.value.zoomState).toMatchObject({ zoom: 8, canZoomIn: false, canZoomOut: true })

    drawing.value.zoomOut()
    await flush()
    expect(drawing.value.zoomState.zoom).toBeCloseTo(8 / Math.SQRT2, 2)

    drawing.value.fit()
    await flush()

    expect(drawing.value.zoomState).toEqual({ zoom: 1, fitted: true, canZoomIn: true, canZoomOut: false })
    expect(onZoom).toHaveBeenLastCalledWith({ zoom: 1, fitted: true, canZoomIn: true, canZoomOut: false })
    expect(status()).toBe('Zoom 100 %')
    unmount()
  })

  it('the keyboard: + and − zoom, 0 and Home fit, and the arrows move a zoomed view — never the page\'s keys when there is nothing to do', async () => {
    const { svg, drawing, unmount } = await mount()

    // Fitted: an arrow has nothing to move, and is left to the page.
    expect(key(svg, 'ArrowRight').defaultPrevented).toBe(false)

    expect(key(svg, '+').defaultPrevented).toBe(true)
    key(svg, '=')
    await flush()
    expect(drawing.value.zoomState.zoom).toBeCloseTo(2, 2)

    const before = placement(svg)

    expect(key(svg, 'ArrowRight').defaultPrevented).toBe(true)
    key(svg, 'ArrowDown')
    await flush()

    // To see more to the right and further down, the plan moves left and up.
    expect(placement(svg).x).toBeCloseTo(before.x - 48, 1)
    expect(placement(svg).y).toBeCloseTo(before.y - 48, 1)

    key(svg, '-')
    await flush()
    expect(drawing.value.zoomState.zoom).toBeCloseTo(Math.SQRT2, 2)

    key(svg, 'Home')
    await flush()
    expect(drawing.value.zoomState.fitted).toBe(true)

    key(svg, '+')
    key(svg, '0')
    await flush()
    expect(drawing.value.zoomState.fitted).toBe(true)

    // The browser's own zoom (Cmd/Ctrl with + − 0) is not touched.
    expect(key(svg, '+', 'keydown', { metaKey: true }).defaultPrevented).toBe(false)
    expect(key(svg, '0', 'keydown', { ctrlKey: true }).defaultPrevented).toBe(false)
    expect(drawing.value.zoomState.fitted).toBe(true)
    unmount()
  })

  it('a picture that can be zoomed takes the keyboard and is moved by any drag', async () => {
    const { svg, drawing, onSelect, unmount } = await mount()

    expect(svg.getAttribute('role')).toBe('img')
    expect(svg.getAttribute('tabindex')).toBe('0')

    drawing.value.zoomIn()
    drawing.value.zoomIn()
    await flush()

    const before = placement(svg)

    pointer(svg, 'pointerdown', { clientX: 500, clientY: 350 })
    pointer(svg, 'pointermove', { clientX: 440, clientY: 380 })
    pointer(svg, 'pointerup', { clientX: 440, clientY: 380 })
    await flush()

    expect(placement(svg).x).toBeCloseTo(before.x - 60, 1)
    expect(placement(svg).y).toBeCloseTo(before.y + 30, 1)
    expect(onSelect).not.toHaveBeenCalled()
    unmount()
  })
})

describe('FloorPlanDrawing zoom with the editor (SIGN-2075)', () => {
  const editor = (props: Record<string, unknown> = {}, box?: { width: number; height: number }) => mount({ interactive: true, selection: null, ...props }, box)

  it('fitted, a mouse press is what it always was: the wall is selected at once', async () => {
    const { svg, onSelect, unmount } = await editor()

    pointer(svg, 'pointerdown', screen(svg, { x: 1.2, y: 0 }))

    expect(onSelect).toHaveBeenCalledWith({ kind: 'wall', roomId: 'room-bad', wallId: 'bad-n' })
    unmount()
  })

  it('zoomed and moved, a press still finds what is under it — the wall, the object, the corner', async () => {
    const { svg, drawing, onSelect, unmount } = await editor()

    wheel(svg, screen(svg, { x: 2, y: 0.5 }), -400)
    drawing.value.zoomIn()
    await flush()
    key(svg, 'ArrowLeft')
    key(svg, 'ArrowUp')
    await flush()

    expect(drawing.value.zoomState.zoom).toBeGreaterThan(2)

    // A wall cannot be dragged: the press selects when it is let go.
    const wall = screen(svg, { x: 1.2, y: 0 })

    pointer(svg, 'pointerdown', wall)
    expect(onSelect).not.toHaveBeenCalled()
    pointer(svg, 'pointerup', wall)
    expect(onSelect).toHaveBeenLastCalledWith({ kind: 'wall', roomId: 'room-bad', wallId: 'bad-n' })

    // An object and a corner can: they are selected at once, as without zoom.
    pointer(svg, 'pointerdown', screen(svg, { x: 2, y: 0.5 }))
    expect(onSelect).toHaveBeenLastCalledWith({ kind: 'object', roomId: 'room-bad', objectId: 'object-toilet' })
    pointer(svg, 'pointerup', screen(svg, { x: 2, y: 0.5 }))

    pointer(svg, 'pointerdown', screen(svg, { x: 0, y: 0 }))
    expect(onSelect).toHaveBeenLastCalledWith({ kind: 'corner', roomId: 'room-bad', index: 0 })
    pointer(svg, 'pointerup', screen(svg, { x: 0, y: 0 }))
    unmount()
  })

  it('a drag that starts on an element moves the element, in metres — and the view stands still under it', async () => {
    const { svg, drawing, onDrag, onDragEnd, unmount } = await editor()

    drawing.value.zoomIn()
    drawing.value.zoomIn()
    await flush()

    const view = placement(svg)
    const from = screen(svg, { x: 2, y: 0.5 })

    pointer(svg, 'pointerdown', from)
    // 80 px to the right at 2× is 80 / scale metres.
    pointer(svg, 'pointermove', { clientX: from.clientX + 80, clientY: from.clientY })

    const dragged = onDrag.mock.calls.at(-1)?.[0]

    expect(dragged.selection).toEqual({ kind: 'object', roomId: 'room-bad', objectId: 'object-toilet' })
    expect(dragged.to.x).toBeCloseTo(2 + 80 / view.scale, 4)
    expect(dragged.to.y).toBeCloseTo(0.5, 4)

    // The wheel does nothing while something is dragged.
    wheel(svg, from, -500)
    await flush()
    expect(placement(svg)).toEqual(view)

    pointer(svg, 'pointerup', { clientX: from.clientX + 80, clientY: from.clientY })
    expect(onDragEnd).toHaveBeenCalledTimes(1)
    expect(placement(svg)).toEqual(view)
    unmount()
  })

  it('a drag that starts on what cannot be dragged moves the view, and selects nothing', async () => {
    const { svg, drawing, onSelect, onDrag, unmount } = await editor()

    drawing.value.zoomIn()
    drawing.value.zoomIn()
    await flush()

    const before = placement(svg)
    // In the middle of the kitchen floor: a room, which cannot be dragged.
    const from = screen(svg, { x: 4.6, y: 1.3 })

    pointer(svg, 'pointerdown', from)
    // A shaky hand is not a drag.
    pointer(svg, 'pointermove', { clientX: from.clientX + 1, clientY: from.clientY + 1 })
    expect(placement(svg)).toEqual(before)

    pointer(svg, 'pointermove', { clientX: from.clientX - 90, clientY: from.clientY - 40 })
    await flush()
    expect(svg.classList.contains('floor-plan__svg--panning')).toBe(true)
    pointer(svg, 'pointerup', { clientX: from.clientX - 90, clientY: from.clientY - 40 })
    await flush()

    expect(placement(svg).x).toBeCloseTo(before.x - 90, 1)
    expect(placement(svg).y).toBeCloseTo(before.y - 40, 1)
    expect(onSelect).not.toHaveBeenCalled()
    expect(onDrag).not.toHaveBeenCalled()
    expect(svg.classList.contains('floor-plan__svg--panning')).toBe(false)
    unmount()
  })

  it('the middle button and Space move the view from anywhere — also from an element', async () => {
    const { svg, drawing, onSelect, onDrag, unmount } = await editor()

    drawing.value.zoomIn()
    drawing.value.zoomIn()
    await flush()

    let before = placement(svg)
    let from = screen(svg, { x: 2, y: 0.5 })

    expect(pointer(svg, 'pointerdown', from, { button: 1 }).defaultPrevented).toBe(true)
    pointer(svg, 'pointermove', { clientX: from.clientX + 50, clientY: from.clientY }, { button: 1 })
    pointer(svg, 'pointerup', { clientX: from.clientX + 50, clientY: from.clientY }, { button: 1 })
    await flush()

    expect(placement(svg).x).toBeCloseTo(before.x + 50, 1)

    expect(key(svg, ' ').defaultPrevented).toBe(true)
    await flush()
    expect(svg.classList.contains('floor-plan__svg--grab')).toBe(true)

    before = placement(svg)
    from = screen(svg, { x: 2, y: 0.5 })
    pointer(svg, 'pointerdown', from)
    pointer(svg, 'pointermove', { clientX: from.clientX, clientY: from.clientY + 70 })
    pointer(svg, 'pointerup', { clientX: from.clientX, clientY: from.clientY + 70 })
    key(svg, ' ', 'keyup')
    await flush()

    expect(placement(svg).y).toBeCloseTo(before.y + 70, 1)
    expect(svg.classList.contains('floor-plan__svg--grab')).toBe(false)
    expect(onSelect).not.toHaveBeenCalled()
    expect(onDrag).not.toHaveBeenCalled()

    // Space let go: the object is an object again.
    pointer(svg, 'pointerdown', screen(svg, { x: 2, y: 0.5 }))
    expect(onSelect).toHaveBeenCalledWith({ kind: 'object', roomId: 'room-bad', objectId: 'object-toilet' })
    unmount()
  })

  it('the arrows belong to what is selected: they nudge it, and never move the view', async () => {
    const selection = { kind: 'object', roomId: 'room-bad', objectId: 'object-toilet' }
    const { svg, drawing, onNudge, unmount } = await editor({ selection })

    drawing.value.zoomIn()
    drawing.value.zoomIn()
    await flush()

    const before = placement(svg)

    key(svg, 'ArrowRight')
    await flush()

    expect(onNudge).toHaveBeenCalledWith({ selection, dx: 0.01, dy: 0 })
    expect(placement(svg)).toEqual(before)

    // A room is selected too, though it cannot be nudged: the arrow is still not the view's.
    unmount()

    const room = await editor({ selection: { kind: 'room', roomId: 'room-bad' } })

    room.drawing.value.zoomIn()
    await flush()

    const stood = placement(room.svg)

    key(room.svg, 'ArrowRight')
    await flush()
    expect(placement(room.svg)).toEqual(stood)
    room.unmount()
  })

  it('while a room is split, a press places — at the right place in the plan when zoomed and moved — and Space still moves the view', async () => {
    const { svg, drawing, onSplitPick, onSelect, unmount } = await editor({ split: { roomId: 'room-kjokken', from: null } })

    wheel(svg, screen(svg, { x: 4, y: 1 }), -600)
    drawing.value.zoomIn()
    await flush()

    pointer(svg, 'pointerdown', screen(svg, { x: 4.2, y: 0 }))

    const [point, reach] = onSplitPick.mock.calls.at(-1)!

    expect(point.x).toBeCloseTo(4.2, 3)
    expect(point.y).toBeCloseTo(0, 3)
    // The reach is fourteen points on the screen, whatever the zoom — never under the rule's own.
    expect(reach).toBeCloseTo(Math.max(SPLIT_END_REACH, 14 / placement(svg).scale), 3)
    expect(onSelect).not.toHaveBeenCalled()

    const before = placement(svg)

    key(svg, ' ')
    pointer(svg, 'pointerdown', { clientX: 500, clientY: 350 })
    pointer(svg, 'pointermove', { clientX: 470, clientY: 350 })
    pointer(svg, 'pointerup', { clientX: 470, clientY: 350 })
    await flush()

    expect(onSplitPick).toHaveBeenCalledTimes(1)
    expect(placement(svg).x).toBeCloseTo(before.x - 30, 1)
    unmount()
  })

  it('while something is drawn in a layer, a press places it where the pointer is in the plan', async () => {
    const { svg, drawing, onPlace, onSelect, unmount } = await editor({ tool: { kind: 'run', layer: 'electrician', path: [] } })

    drawing.value.zoomIn()
    drawing.value.zoomIn()
    drawing.value.zoomIn()
    await flush()
    key(svg, 'ArrowRight')
    await flush()

    pointer(svg, 'pointerdown', screen(svg, { x: 3.3, y: 1.9 }))

    const [point, reach] = onPlace.mock.calls.at(-1)!

    expect(point.x).toBeCloseTo(3.3, 3)
    expect(point.y).toBeCloseTo(1.9, 3)
    expect(reach).toBeCloseTo(14 / placement(svg).scale, 3)
    expect(onSelect).not.toHaveBeenCalled()
    unmount()
  })

  it('texts and lines keep their size on the screen: a zoomed drawing has room for more measurements, not larger letters', async () => {
    const { svg, drawing, unmount } = await editor({}, { width: 160, height: 140 })
    const lineWidth = (): number => Number(svg.querySelector('.fp-wall')?.getAttribute('stroke-width')) * placement(svg).scale
    const labels = (): number => svg.querySelectorAll('text.fp-wall-label').length
    const fittedLabels = labels()

    expect(lineWidth()).toBeCloseTo(4, 1)

    drawing.value.zoomIn()
    drawing.value.zoomIn()
    drawing.value.zoomIn()
    drawing.value.zoomIn()
    await flush()

    expect(lineWidth()).toBeCloseTo(4, 1)
    expect(labels()).toBeGreaterThan(fittedLabels)
    unmount()
  })
})

describe('FloorPlanDrawing zoom where the drawing only picks (SIGN-2075)', () => {
  it('zoomed, a press picks when it is let go, and a drag moves the view without picking', async () => {
    const marks = { elements: {}, ghosts: [], attention: ['object:object-toilet'] }
    const { svg, drawing, onSelect, unmount } = await mount({ interactive: 'pick', marks })

    // The candidates pulse as before.
    expect(svg.querySelector('.fp-attention')).not.toBeNull()

    drawing.value.zoomIn()
    drawing.value.zoomIn()
    await flush()

    const toilet = screen(svg, { x: 2, y: 0.5 })

    pointer(svg, 'pointerdown', toilet)
    expect(onSelect).not.toHaveBeenCalled()
    pointer(svg, 'pointerup', toilet)
    expect(onSelect).toHaveBeenCalledWith({ kind: 'object', roomId: 'room-bad', objectId: 'object-toilet' })
    expect(svg.querySelector('.fp-attention')).not.toBeNull()

    onSelect.mockClear()

    const before = placement(svg)

    pointer(svg, 'pointerdown', toilet)
    pointer(svg, 'pointermove', { clientX: toilet.clientX + 40, clientY: toilet.clientY + 25 })
    pointer(svg, 'pointerup', { clientX: toilet.clientX + 40, clientY: toilet.clientY + 25 })
    await flush()

    expect(onSelect).not.toHaveBeenCalled()
    expect(placement(svg).x).toBeCloseTo(before.x + 40, 1)
    unmount()
  })

  it('two fingers pinch: the view zooms about the place between them, and nothing is picked', async () => {
    const { svg, drawing, onSelect, unmount } = await mount({ interactive: 'pick' })
    const touch = (id: number): PointerEventInit => ({ pointerId: id, pointerType: 'touch' })
    const held = { x: (500 - placement(svg).x) / placement(svg).scale, y: (350 - placement(svg).y) / placement(svg).scale }

    pointer(svg, 'pointerdown', { clientX: 450, clientY: 350 }, touch(1))
    pointer(svg, 'pointerdown', { clientX: 550, clientY: 350 }, touch(2))
    // The fingers move apart to three times the distance, about the same middle.
    pointer(svg, 'pointermove', { clientX: 350, clientY: 350 }, touch(1))
    pointer(svg, 'pointermove', { clientX: 650, clientY: 350 }, touch(2))
    await flush()

    expect(drawing.value.zoomState.zoom).toBeCloseTo(3, 1)
    expect(screen(svg, held).clientX).toBeCloseTo(500, 0)
    expect(screen(svg, held).clientY).toBeCloseTo(350, 0)

    pointer(svg, 'pointerup', { clientX: 350, clientY: 350 }, touch(1))
    pointer(svg, 'pointerup', { clientX: 650, clientY: 350 }, touch(2))

    expect(onSelect).not.toHaveBeenCalled()

    // One finger, let go where it landed, is a press.
    const toilet = screen(svg, { x: 2, y: 0.5 })

    pointer(svg, 'pointerdown', toilet, touch(3))
    pointer(svg, 'pointerup', toilet, touch(3))
    expect(onSelect).toHaveBeenCalledWith({ kind: 'object', roomId: 'room-bad', objectId: 'object-toilet' })
    unmount()
  })
})
