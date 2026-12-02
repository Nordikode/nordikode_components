import type { FloorPlanPoint } from './model'

/**
 * The view of a drawing that fills its box (SIGN-2075): how the plan's
 * numbers (metres, x to the right, y downwards) become pixels in the box the
 * drawing is given, and how that changes when the person zooms and pans.
 * Pure numbers — the drawing (`FloorPlanDrawing` with `fill`) holds the state.
 *
 * A view is `pixel = point × scale + (x, y)`. The FITTED view is the largest
 * one that shows the whole plan, with air around it, in the middle of the
 * box; the zoom level of any other view is its scale over the fitted one's.
 * A view is view state only: it is never stored and never part of the plan.
 */
export interface FloorPlanView {
  /** Pixels per metre. */
  scale: number
  /** Where the plan's origin (0, 0) is in the box, in pixels. */
  x: number
  y: number
}

/** The box the drawing fills, in pixels. */
export interface FloorPlanViewBox {
  width: number
  height: number
}

/** The plan's outer edge, in the plan's numbers (`floorPlanBounds`). */
export interface FloorPlanViewBounds {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

/** What a host needs to draw its zoom controls: the level, and what can be done from here. */
export interface FloorPlanZoomState {
  /** 1 is the whole plan fitted to the box; 2 is twice that. */
  zoom: number
  /** The view is the fitted one: «Fit» has nothing to do. */
  fitted: boolean
  canZoomIn: boolean
  canZoomOut: boolean
}

/** The fitted view is 1; the plan is never drawn smaller than that. */
export const FLOOR_PLAN_ZOOM_MIN = 1
export const FLOOR_PLAN_ZOOM_MAX = 8
/** One press on + or −: two presses double or halve, and six from fitted reach the limit. */
export const FLOOR_PLAN_ZOOM_STEP = Math.SQRT2

/** Nearer the fitted view than this, a view IS the fitted one. */
const FITTED_SLACK = 1e-3
/** A plan without extent in one direction (one wall) gets a little ground to stand on. */
const MIN_EXTENT = 0.01
/** How far past the plan's edge a zoomed view can be moved, as a share of the box — so what a host lays over a corner can be moved out of the way. */
const OVERSCROLL = 0.25

const extent = (bounds: FloorPlanViewBounds): { width: number; height: number } => ({
  width: Math.max(bounds.maxX - bounds.minX, MIN_EXTENT),
  height: Math.max(bounds.maxY - bounds.minY, MIN_EXTENT),
})

/** The view that shows the whole plan in the middle of the box, with `padding` pixels of air on every side. */
export const fitFloorPlanView = (bounds: FloorPlanViewBounds, box: FloorPlanViewBox, padding: number): FloorPlanView => {
  const plan = extent(bounds)
  const scale = Math.max(Math.min((box.width - padding * 2) / plan.width, (box.height - padding * 2) / plan.height), 0.01)

  return {
    scale,
    x: box.width / 2 - (bounds.minX + plan.width / 2) * scale,
    y: box.height / 2 - (bounds.minY + plan.height / 2) * scale,
  }
}

/** A point of the plan as a pixel in the box. */
export const floorPlanViewToPixels = (view: FloorPlanView, point: FloorPlanPoint): FloorPlanPoint => ({ x: point.x * view.scale + view.x, y: point.y * view.scale + view.y })

/** A pixel in the box as a point of the plan. */
export const floorPlanViewToPlan = (view: FloorPlanView, pixel: FloorPlanPoint): FloorPlanPoint => ({ x: (pixel.x - view.x) / view.scale, y: (pixel.y - view.y) / view.scale })

/** How many times the fitted view a view is. */
export const floorPlanZoomLevel = (view: FloorPlanView, fitted: FloorPlanView): number => view.scale / fitted.scale

/** Is the view the fitted one? */
export const isFittedFloorPlanView = (view: FloorPlanView, fitted: FloorPlanView): boolean =>
  Math.abs(floorPlanZoomLevel(view, fitted) - 1) <= FITTED_SLACK && Math.abs(view.x - fitted.x) <= 0.5 && Math.abs(view.y - fitted.y) <= 0.5

/**
 * A view kept inside what the drawing allows: never smaller than fitted,
 * never more than `FLOOR_PLAN_ZOOM_MAX` times it, and never moved so far that
 * the plan is lost — the plan (with its air) covers the box, give or take a
 * quarter of the box once it is zoomed. At zoom 1 the answer is the fitted
 * view itself: a fitted plan cannot be moved.
 */
export const clampFloorPlanView = (view: FloorPlanView, bounds: FloorPlanViewBounds, box: FloorPlanViewBox, padding: number): FloorPlanView => {
  const fitted = fitFloorPlanView(bounds, box, padding)
  const zoom = Math.min(Math.max(floorPlanZoomLevel(view, fitted), FLOOR_PLAN_ZOOM_MIN), FLOOR_PLAN_ZOOM_MAX)

  if (!(zoom > FLOOR_PLAN_ZOOM_MIN + FITTED_SLACK)) {
    return fitted
  }

  const scale = fitted.scale * zoom
  const plan = extent(bounds)
  // The more it is zoomed, the more of the slack past the edge is let out — nothing jumps on the way back to fitted.
  const slack = OVERSCROLL * Math.min(1, zoom - 1)
  const along = (origin: number, min: number, size: number, boxSize: number): number => {
    // Where the middle of the plan is, measured from the middle of the box.
    const middle = (min + size / 2) * scale + origin - boxSize / 2
    const limit = Math.max(0, (size * scale + padding * 2 - boxSize) / 2) + boxSize * slack

    return origin + (Math.min(Math.max(middle, -limit), limit) - middle)
  }

  return { scale, x: along(view.x, bounds.minX, plan.width, box.width), y: along(view.y, bounds.minY, plan.height, box.height) }
}

/**
 * The view zoomed by `factor` about a pixel in the box (where the pointer
 * is, or the middle of the box): the point of the plan under that pixel
 * stays under it, unless the limits move the view.
 */
export const zoomFloorPlanView = (
  view: FloorPlanView,
  factor: number,
  about: FloorPlanPoint,
  bounds: FloorPlanViewBounds,
  box: FloorPlanViewBox,
  padding: number,
): FloorPlanView => {
  const fitted = fitFloorPlanView(bounds, box, padding)
  const zoom = Math.min(Math.max(floorPlanZoomLevel(view, fitted) * factor, FLOOR_PLAN_ZOOM_MIN), FLOOR_PLAN_ZOOM_MAX)
  const scale = fitted.scale * zoom
  const held = floorPlanViewToPlan(view, about)

  return clampFloorPlanView({ scale, x: about.x - held.x * scale, y: about.y - held.y * scale }, bounds, box, padding)
}

/** The view moved so many pixels, inside the limits. */
export const panFloorPlanView = (view: FloorPlanView, dx: number, dy: number, bounds: FloorPlanViewBounds, box: FloorPlanViewBox, padding: number): FloorPlanView =>
  clampFloorPlanView({ scale: view.scale, x: view.x + dx, y: view.y + dy }, bounds, box, padding)

/** How much one notch of a wheel, or one stretch of a pinch on a trackpad, zooms. */
const WHEEL_ZOOM = 0.0015
const PINCH_ZOOM = 0.01
/** A wheel that reports lines or pages says how many; one line is about this many pixels. */
const WHEEL_LINE = 16
const WHEEL_MOST = 240

/**
 * The zoom factor of one wheel event. Away from the person zooms in. A pinch
 * on a trackpad arrives as a wheel with Ctrl held and small numbers, so it
 * counts for more per pixel.
 */
export const floorPlanWheelZoom = (event: { deltaY: number; deltaMode?: number; ctrlKey?: boolean }): number => {
  const pixels = event.deltaMode === 1 ? event.deltaY * WHEEL_LINE : event.deltaMode === 2 ? event.deltaY * WHEEL_MOST : event.deltaY
  const delta = Math.min(Math.max(pixels, -WHEEL_MOST), WHEEL_MOST)

  return Math.exp(-delta * (event.ctrlKey ? PINCH_ZOOM : WHEEL_ZOOM))
}

/** What a press in a drawing that can be zoomed becomes. */
export type FloorPlanPressAction =
  /** The view is moved: middle button, Space held, or a press on a drawing that is only a picture. */
  | 'pan'
  /** A place for the split line or for what is drawn in a layer. */
  | 'place'
  /** What is under the press is selected and can be dragged, as in a drawing without zoom. */
  | 'element'
  /** Nothing to drag under the press: a drag moves the view, and a press without a drag selects when it is let go. */
  | 'pan-or-select'
  | 'none'

/**
 * Who gets a press (SIGN-2075) — the one rule that lets zoom and pan live
 * with selecting, dragging, splitting and drawing in a layer:
 *
 * - the middle button, or Space held, always moves the view;
 * - while a room is split or something is drawn in a layer, a press places;
 * - a press on something that can be dragged selects it and drags it;
 * - any other press (empty space, a room, a wall, anything where the drawing
 *   only picks) moves the view when it is dragged, and selects what is under
 *   it when it is let go without a drag. With a mouse on a fitted view — which
 *   cannot be moved — the press selects at once, exactly as without zoom.
 */
export const floorPlanPressAction = (press: {
  /** The drawing can be zoomed (`fill` and `zoomable`). */
  zoomable: boolean
  /** `false` for a picture, `'pick'` or `true` as the drawing's `interactive`. */
  interactive: boolean | 'pick'
  /** `PointerEvent.button`: 0 is the main one, 1 the middle one. */
  button: number
  spaceHeld: boolean
  /** A room is being split, or an element of a layer is being drawn. */
  placing: boolean
  /** What is under the press can be dragged (a corner, an object, an opening, an element of a layer). */
  draggable: boolean
  /** The view is the fitted one. */
  fitted: boolean
  touch: boolean
}): FloorPlanPressAction => {
  if (press.zoomable && (press.button === 1 || (press.button === 0 && press.spaceHeld))) {
    return 'pan'
  }

  if (press.button !== 0) {
    return 'none'
  }

  if (press.interactive === false) {
    return press.zoomable ? 'pan' : 'none'
  }

  if (press.placing && press.interactive === true) {
    return 'place'
  }

  if (press.draggable && press.interactive === true) {
    return 'element'
  }

  // A fitted view cannot be moved by a mouse, so the press is what it always was. A finger may be the first of a pinch.
  return press.zoomable && (!press.fitted || press.touch) ? 'pan-or-select' : 'element'
}
