import { describe, expect, it } from 'vitest'
import {
  clampFloorPlanView,
  fitFloorPlanView,
  FLOOR_PLAN_ZOOM_MAX,
  FLOOR_PLAN_ZOOM_STEP,
  floorPlanPressAction,
  floorPlanViewToPixels,
  floorPlanViewToPlan,
  floorPlanWheelZoom,
  floorPlanZoomLevel,
  isFittedFloorPlanView,
  panFloorPlanView,
  zoomFloorPlanView,
  type FloorPlanView,
} from '../../src/floor-plan/floorPlanViewport'

// The view of a drawing that fills its box (SIGN-2075): the numbers behind
// fit, zoom and pan, and the one rule for who gets a press. The drawing
// hit-tests, draws its marks and places its texts through these, so they are
// what keeps a press on the right wall when the view is zoomed and moved.

const bounds = { minX: 0, minY: 0, maxX: 6, maxY: 4.2 }
const box = { width: 1000, height: 700 }
const PADDING = 30

const fitted = fitFloorPlanView(bounds, box, PADDING)
const near = (actual: { x: number; y: number }, expected: { x: number; y: number }): void => {
  expect(actual.x).toBeCloseTo(expected.x, 6)
  expect(actual.y).toBeCloseTo(expected.y, 6)
}

describe('fitFloorPlanView', () => {
  it('shows the whole plan in the middle of the box, with the air around it — the tighter direction decides', () => {
    // Height is the tighter one: (700 − 60) / 4.2 < (1000 − 60) / 6.
    expect(fitted.scale).toBeCloseTo(640 / 4.2, 6)
    near(floorPlanViewToPixels(fitted, { x: 3, y: 2.1 }), { x: 500, y: 350 })
    expect(floorPlanViewToPixels(fitted, { x: 0, y: 0 }).y).toBeCloseTo(PADDING, 6)
    expect(floorPlanViewToPixels(fitted, { x: 6, y: 4.2 }).y).toBeCloseTo(box.height - PADDING, 6)
  })

  it('a wide box is limited by its height, a tall one by its width', () => {
    const tall = fitFloorPlanView(bounds, { width: 400, height: 900 }, PADDING)

    expect(tall.scale).toBeCloseTo(340 / 6, 6)
    near(floorPlanViewToPixels(tall, { x: 3, y: 2.1 }), { x: 200, y: 450 })
  })

  it('a plan without extent in one direction still gets a view', () => {
    const wall = fitFloorPlanView({ minX: 1, minY: 2, maxX: 4, maxY: 2 }, box, PADDING)

    expect(Number.isFinite(wall.scale)).toBe(true)
    expect(wall.scale).toBeGreaterThan(0)
  })
})

describe('screen ↔ plan', () => {
  const views: [string, FloorPlanView][] = [
    ['fitted', fitted],
    ['zoomed 2× about a corner', zoomFloorPlanView(fitted, 2, { x: 120, y: 90 }, bounds, box, PADDING)],
    ['zoomed 5× and moved', panFloorPlanView(zoomFloorPlanView(fitted, 5, { x: 800, y: 600 }, bounds, box, PADDING), -340, 210, bounds, box, PADDING)],
    ['at the limit', zoomFloorPlanView(fitted, 100, { x: 500, y: 350 }, bounds, box, PADDING)],
  ]

  it.each(views)('a point goes to the screen and back to itself — %s', (_name, view) => {
    for (const point of [{ x: 0, y: 0 }, { x: 2.4, y: 2.6 }, { x: 6, y: 4.2 }, { x: -1.5, y: 7 }]) {
      near(floorPlanViewToPlan(view, floorPlanViewToPixels(view, point)), point)
    }

    for (const pixel of [{ x: 0, y: 0 }, { x: 499.5, y: 12 }, { x: 1000, y: 700 }]) {
      near(floorPlanViewToPixels(view, floorPlanViewToPlan(view, pixel)), pixel)
    }
  })

  it.each(views)('a metre is `scale` pixels in both directions — %s', (_name, view) => {
    const origin = floorPlanViewToPixels(view, { x: 1, y: 1 })
    const along = floorPlanViewToPixels(view, { x: 2, y: 1 })
    const down = floorPlanViewToPixels(view, { x: 1, y: 2 })

    expect(along.x - origin.x).toBeCloseTo(view.scale, 6)
    expect(down.y - origin.y).toBeCloseTo(view.scale, 6)
    expect(along.y).toBeCloseTo(origin.y, 6)
  })
})

describe('zoomFloorPlanView', () => {
  it('keeps the point of the plan under the pointer under the pointer', () => {
    const about = { x: 640, y: 410 }
    const held = floorPlanViewToPlan(fitted, about)
    const zoomed = zoomFloorPlanView(fitted, 3, about, bounds, box, PADDING)

    expect(floorPlanZoomLevel(zoomed, fitted)).toBeCloseTo(3, 6)
    near(floorPlanViewToPixels(zoomed, held), about)

    // And again from there, about another place.
    const next = { x: 300, y: 200 }
    const heldNext = floorPlanViewToPlan(zoomed, next)

    near(floorPlanViewToPixels(zoomFloorPlanView(zoomed, 1.5, next, bounds, box, PADDING), heldNext), next)
  })

  it('never goes below fitted or above the limit', () => {
    const most = zoomFloorPlanView(fitted, 1000, { x: 500, y: 350 }, bounds, box, PADDING)

    expect(floorPlanZoomLevel(most, fitted)).toBeCloseTo(FLOOR_PLAN_ZOOM_MAX, 6)
    expect(zoomFloorPlanView(fitted, 0.2, { x: 10, y: 10 }, bounds, box, PADDING)).toEqual(fitted)
  })

  it('zooming all the way out from anywhere is the fitted view again', () => {
    const away = panFloorPlanView(zoomFloorPlanView(fitted, 4, { x: 900, y: 650 }, bounds, box, PADDING), -200, -150, bounds, box, PADDING)
    const back = zoomFloorPlanView(away, 1 / 4, { x: 30, y: 30 }, bounds, box, PADDING)

    expect(isFittedFloorPlanView(back, fitted)).toBe(true)
    expect(back).toEqual(fitted)
  })

  it('six steps of the buttons reach the limit, and six back are fitted', () => {
    const middle = { x: 500, y: 350 }
    let view = fitted

    for (let step = 0; step < 6; step += 1) {
      view = zoomFloorPlanView(view, FLOOR_PLAN_ZOOM_STEP, middle, bounds, box, PADDING)
    }

    expect(floorPlanZoomLevel(view, fitted)).toBeCloseTo(FLOOR_PLAN_ZOOM_MAX, 6)

    for (let step = 0; step < 6; step += 1) {
      view = zoomFloorPlanView(view, 1 / FLOOR_PLAN_ZOOM_STEP, middle, bounds, box, PADDING)
    }

    expect(isFittedFloorPlanView(view, fitted)).toBe(true)
  })
})

describe('panFloorPlanView and the limits', () => {
  it('a fitted view cannot be moved', () => {
    expect(panFloorPlanView(fitted, 200, -80, bounds, box, PADDING)).toEqual(fitted)
  })

  it('a zoomed view moves by the pixels it is dragged', () => {
    const zoomed = zoomFloorPlanView(fitted, 4, { x: 500, y: 350 }, bounds, box, PADDING)
    const moved = panFloorPlanView(zoomed, 120, -60, bounds, box, PADDING)

    expect(moved.scale).toBe(zoomed.scale)
    expect(moved.x - zoomed.x).toBeCloseTo(120, 6)
    expect(moved.y - zoomed.y).toBeCloseTo(-60, 6)
  })

  it('the plan is never lost: however far it is dragged, part of it is in the box', () => {
    const zoomed = zoomFloorPlanView(fitted, 4, { x: 500, y: 350 }, bounds, box, PADDING)

    for (const [dx, dy] of [[1e6, 0], [-1e6, 0], [0, 1e6], [0, -1e6], [1e6, -1e6]]) {
      const view = panFloorPlanView(zoomed, dx, dy, bounds, box, PADDING)
      const topLeft = floorPlanViewToPixels(view, { x: bounds.minX, y: bounds.minY })
      const bottomRight = floorPlanViewToPixels(view, { x: bounds.maxX, y: bounds.maxY })

      // At most a quarter of the box is empty past the plan's edge (and its air).
      expect(topLeft.x).toBeLessThanOrEqual(box.width / 4 + PADDING + 1e-6)
      expect(topLeft.y).toBeLessThanOrEqual(box.height / 4 + PADDING + 1e-6)
      expect(bottomRight.x).toBeGreaterThanOrEqual(box.width * 0.75 - PADDING - 1e-6)
      expect(bottomRight.y).toBeGreaterThanOrEqual(box.height * 0.75 - PADDING - 1e-6)
    }
  })

  it('a view chosen for another plan or box is brought inside the limits of this one', () => {
    const wild: FloorPlanView = { scale: fitted.scale * 40, x: 9000, y: -9000 }
    const kept = clampFloorPlanView(wild, bounds, box, PADDING)

    expect(floorPlanZoomLevel(kept, fitted)).toBeCloseTo(FLOOR_PLAN_ZOOM_MAX, 6)
    expect(clampFloorPlanView(kept, bounds, box, PADDING)).toEqual(kept)
    // Smaller than fitted is fitted.
    expect(clampFloorPlanView({ scale: fitted.scale / 3, x: 0, y: 0 }, bounds, box, PADDING)).toEqual(fitted)
  })
})

describe('floorPlanWheelZoom', () => {
  it('away from the person zooms in, towards zooms out, and the two undo each other', () => {
    const inward = floorPlanWheelZoom({ deltaY: -100 })
    const outward = floorPlanWheelZoom({ deltaY: 100 })

    expect(inward).toBeGreaterThan(1)
    expect(outward).toBeLessThan(1)
    expect(inward * outward).toBeCloseTo(1, 9)
  })

  it('a pinch on a trackpad (Ctrl) counts for more per pixel, a wheel that counts lines is turned into pixels, and one event never jumps', () => {
    expect(floorPlanWheelZoom({ deltaY: -10, ctrlKey: true })).toBeGreaterThan(floorPlanWheelZoom({ deltaY: -10 }))
    expect(floorPlanWheelZoom({ deltaY: -3, deltaMode: 1 })).toBeCloseTo(floorPlanWheelZoom({ deltaY: -48 }), 9)
    expect(floorPlanWheelZoom({ deltaY: -100000 })).toBeLessThan(FLOOR_PLAN_ZOOM_STEP * 1.1)
  })
})

describe('floorPlanPressAction — who gets a press', () => {
  const press = (over: Partial<Parameters<typeof floorPlanPressAction>[0]> = {}) =>
    floorPlanPressAction({ zoomable: true, interactive: true, button: 0, spaceHeld: false, placing: false, draggable: false, fitted: false, touch: false, ...over })

  it('without zoom everything is as it was: a picture takes nothing, the editor selects and drags, a tool places', () => {
    expect(press({ zoomable: false, interactive: false })).toBe('none')
    expect(press({ zoomable: false, draggable: true })).toBe('element')
    expect(press({ zoomable: false })).toBe('element')
    expect(press({ zoomable: false, interactive: 'pick' })).toBe('element')
    expect(press({ zoomable: false, placing: true })).toBe('place')
    expect(press({ zoomable: false, button: 1 })).toBe('none')
    expect(press({ zoomable: false, spaceHeld: true, draggable: true })).toBe('element')
  })

  it('the middle button and Space always move the view — also on an element, and while a tool places', () => {
    expect(press({ button: 1, draggable: true })).toBe('pan')
    expect(press({ spaceHeld: true, draggable: true })).toBe('pan')
    expect(press({ spaceHeld: true, placing: true })).toBe('pan')
    expect(press({ button: 1, interactive: 'pick' })).toBe('pan')
    expect(press({ button: 2 })).toBe('none')
  })

  it('a drag that starts on something that can be dragged moves it; one that starts anywhere else moves the view', () => {
    expect(press({ draggable: true })).toBe('element')
    expect(press({ draggable: false })).toBe('pan-or-select')
    // Where the drawing only picks, nothing is dragged.
    expect(press({ interactive: 'pick', draggable: true })).toBe('pan-or-select')
  })

  it('while a room is split or something is drawn in a layer, a press places', () => {
    expect(press({ placing: true })).toBe('place')
    expect(press({ placing: true, draggable: true })).toBe('place')
  })

  it('a fitted view cannot be moved, so a mouse press selects at once — a finger may be the first of a pinch', () => {
    expect(press({ fitted: true })).toBe('element')
    expect(press({ fitted: true, interactive: 'pick' })).toBe('element')
    expect(press({ fitted: true, touch: true })).toBe('pan-or-select')
  })

  it('a picture that can be zoomed is moved by any drag', () => {
    expect(press({ interactive: false })).toBe('pan')
    expect(press({ interactive: false, fitted: true })).toBe('pan')
  })
})
