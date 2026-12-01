import catalog from './floorPlanLayers.json'
import symbols from './floorPlanLayerSymbols.json'
import { distance, distanceToSegment, isInside, midpoint, polygonArea, roundMeasurement } from './floorPlanGeometry'
import type { FloorPlanDocument, FloorPlanOpening, FloorPlanPoint, FloorPlanRoom, FloorPlanWall } from './model'

/**
 * The trades' layers on a room (SIGN-2033, drawn since SIGN-2034): what an
 * electrician, a plumber, a ventilation fitter, a painter or a tiler draws
 * on top of the room the carpenter sees. Three lists per room:
 *
 * - `points` — something on a wall, in the ceiling or in the floor at a
 *   height: a socket, a switch, a floor drain, a valve.
 * - `runs`   — a line between places: a pipe, a cable, a duct. Schematic.
 * - `zones`  — a surface or a part of one: tiles up to 1.2 m, underfloor
 *   heating in a field of the floor.
 *
 * Every element belongs to one `layer` — a trade key from the platform's
 * trade list, which the app has; this package has no list of trades — and
 * has a `type` from the catalogue or no type and a `label` the person
 * wrote. Layer and type are keys; the label is text and is never read to
 * find out what the element is (SIGN-1899).
 *
 * The catalogue (`floorPlanLayers.json`) is the server's file, byte for
 * byte (`nordikode/floor-plan`, `resources/layers.json`); the test locks
 * its fingerprint. The symbols (`floorPlanLayerSymbols.json`) are this
 * package's own.
 *
 * The rules here are the server's (`FloorPlanLayers`, `SketchLayerEditing`):
 * the same limits, the same measures, and the same answer to what happens
 * to an element when the room around it changes shape.
 */
export type FloorPlanLayerPoint = {
  id: string
  /** A trade key from the platform's trade list. */
  layer: string
  /** A key from the catalogue of points; null when the point has only a label. */
  type: string | null
  label: string | null
  position: FloorPlanPoint
  /** `wall`, `floor` or `ceiling` — see `toFloorPlanLayerMount`. */
  mount: string
  /** Metres above the floor. Null = nobody said. */
  height: number | null
}

export type FloorPlanLayerRun = {
  id: string
  layer: string
  type: string | null
  label: string | null
  /** The places it goes through, 2–50, in order. */
  path: FloorPlanPoint[]
  mount: string | null
  height: number | null
  /** Metres, computed by the server on every save. */
  length: number | null
}

export type FloorPlanLayerZone = {
  id: string
  layer: string
  type: string | null
  label: string | null
  /** `floor`, `ceiling` or `wall`. */
  surface: string
  /** On a floor or a ceiling: the zone as a polygon. Null on a wall. */
  outline: FloorPlanPoint[] | null
  /** On a wall: the stretch along the wall, and the heights it lies between. Null otherwise. */
  start: FloorPlanPoint | null
  end: FloorPlanPoint | null
  bottom: number | null
  top: number | null
  /** m², computed by the server on every save. */
  area: number | null
}

/** The three lists of a room, as the room carries them. A room read without them has none. */
export type FloorPlanLayers = {
  points?: FloorPlanLayerPoint[]
  runs?: FloorPlanLayerRun[]
  zones?: FloorPlanLayerZone[]
}

export const FLOOR_PLAN_LAYER_LISTS = ['points', 'runs', 'zones'] as const
export type FloorPlanLayerList = (typeof FLOOR_PLAN_LAYER_LISTS)[number]

/** What an element of a layer is, in a selection and in a change. */
export const FLOOR_PLAN_LAYER_KINDS = ['point', 'run', 'zone'] as const
export type FloorPlanLayerKind = (typeof FLOOR_PLAN_LAYER_KINDS)[number]

export const LAYER_LIST_OF: Record<FloorPlanLayerKind, FloorPlanLayerList> = { point: 'points', run: 'runs', zone: 'zones' }

export const FLOOR_PLAN_LAYER_MOUNTS = ['wall', 'floor', 'ceiling'] as const
export type FloorPlanLayerMount = (typeof FLOOR_PLAN_LAYER_MOUNTS)[number]

export const toFloorPlanLayerMount = (mount: string | null | undefined): FloorPlanLayerMount | null =>
  FLOOR_PLAN_LAYER_MOUNTS.find((known) => known === mount) ?? null

/** The limits of the contract. */
export const ROOM_MAX_POINTS = 300
export const ROOM_MAX_RUNS = 100
export const ROOM_MAX_ZONES = 100
export const RUN_PATH_RANGE = { min: 2, max: 50 } as const
export const ZONE_OUTLINE_RANGE = { min: 3, max: 50 } as const
export const LAYER_LABEL_MAX_LENGTH = 120
export const LAYER_HEIGHT_RANGE = { min: 0, max: 20 } as const
/** How far from a wall's line something on the wall may be, in metres. */
export const LAYER_WALL_TOLERANCE = 0.15
/** A place this near a wall's end stands in the corner. */
const CORNER_TOLERANCE = 0.05
/** How near a wall a new point must be put to sit on it, in metres. */
export const LAYER_WALL_REACH = 0.3
/** How high a new zone on a wall reaches when the wall's height is not known. */
const WALL_ZONE_DEFAULT_TOP = 1.2

const EPSILON = 1e-9

const snap = (value: number): number => {
  const cents = Math.round(Math.abs(value) * 100) / 100

  return value < 0 ? -cents : cents
}

const snapped = (point: FloorPlanPoint): FloorPlanPoint => ({ x: snap(point.x), y: snap(point.y) })

/* ------------------------------------------------------------------ */
/* The catalogue                                                       */
/* ------------------------------------------------------------------ */

export interface FloorPlanLayerPointType {
  /** The trade the type belongs to by default. */
  layer: string
  mounts: readonly string[]
  mount: string
  /** How high it usually sits; null = no usual height. */
  height: number | null
}

export interface FloorPlanLayerType {
  layer: string
}

type Catalog = {
  version: number
  points: Record<string, FloorPlanLayerPointType>
  runs: Record<string, FloorPlanLayerType>
  zones: Record<string, FloorPlanLayerType>
}

const CATALOG = catalog as Catalog

/** The type keys of one list, in the catalogue's order. */
export const layerTypes = (list: FloorPlanLayerList): string[] => Object.keys(CATALOG[list])

/** What the catalogue knows about a point type; null for a type it does not have. */
export const layerPointType = (type: string | null | undefined): FloorPlanLayerPointType | null => (type ? (CATALOG.points[type] ?? null) : null)

/** The trade a type belongs to by default; null for a type the catalogue does not have. */
export const layerOfType = (list: FloorPlanLayerList, type: string | null | undefined): string | null => (type ? (CATALOG[list][type]?.layer ?? null) : null)

/** The type keys of a list that belong to a layer by default. */
export const layerTypesOf = (list: FloorPlanLayerList, layer: string): string[] => layerTypes(list).filter((type) => CATALOG[list][type]?.layer === layer)

/**
 * The layers the catalogue has types for, in the order they first appear —
 * the order that gives a layer its colour, so the same trade has the same
 * colour in every drawing.
 */
export const CATALOG_LAYERS: readonly string[] = [...new Set(FLOOR_PLAN_LAYER_LISTS.flatMap((list) => Object.values(CATALOG[list]).map((entry) => entry.layer)))]

/* ------------------------------------------------------------------ */
/* Colours                                                             */
/* ------------------------------------------------------------------ */

/**
 * The colours the layers are drawn in. Like a floor colour they are part
 * of the drawing, not of the app's theme: the same in the editor, in a
 * downloaded picture and in the offer's PDF (the server has the same list).
 * Dark enough to read on a light drawing, light enough on a dark one.
 */
export const FLOOR_PLAN_LAYER_TONES: readonly string[] = ['#c2410c', '#1d6fb8', '#0f8a7e', '#7c4dbd', '#a16207', '#be185d', '#3f7d20', '#52607a', '#b3261e', '#0e7490']

/** The colour of a layer: its place in the catalogue's layers, and for any other trade a place worked out from its key. */
export const layerTone = (layer: string): string => {
  const known = CATALOG_LAYERS.indexOf(layer)

  if (known >= 0) {
    return FLOOR_PLAN_LAYER_TONES[known % FLOOR_PLAN_LAYER_TONES.length]
  }

  let sum = 0

  for (const char of layer) {
    sum += char.codePointAt(0) ?? 0
  }

  return FLOOR_PLAN_LAYER_TONES[sum % FLOOR_PLAN_LAYER_TONES.length]
}

/* ------------------------------------------------------------------ */
/* Symbols                                                             */
/* ------------------------------------------------------------------ */

export type LayerGlyphShape =
  | { kind: 'circle'; cx: number; cy: number; r: number; fill: boolean }
  | { kind: 'line'; x1: number; y1: number; x2: number; y2: number }
  | { kind: 'path'; points: number[][]; closed: boolean; fill: boolean }

export const RUN_STYLES = ['solid', 'dashed', 'dotted', 'dash_dot', 'double', 'double_dashed'] as const
export type RunStyle = (typeof RUN_STYLES)[number]

export const ZONE_PATTERNS = ['plain', 'lines', 'diagonal', 'cross', 'grid', 'dots', 'waves'] as const
export type ZonePattern = (typeof ZONE_PATTERNS)[number]

type Symbols = { glyphs: Record<string, LayerGlyphShape[]>; points: Record<string, string>; runs: Record<string, string>; zones: Record<string, string> }

const SYMBOLS = symbols as unknown as Symbols

/** The symbol of a point, in a box from −1 to 1 around its position. A point without a type the symbols know is a diamond. */
export const pointGlyph = (type: string | null | undefined): LayerGlyphShape[] => SYMBOLS.glyphs[(type && SYMBOLS.points[type]) || 'custom'] ?? SYMBOLS.glyphs.custom

/** How the line of a run is drawn. */
export const runStyle = (type: string | null | undefined): RunStyle => RUN_STYLES.find((style) => style === (type ? SYMBOLS.runs[type] : undefined)) ?? 'solid'

/** How the surface of a zone is filled. */
export const zonePattern = (type: string | null | undefined): ZonePattern => ZONE_PATTERNS.find((pattern) => pattern === (type ? SYMBOLS.zones[type] : undefined)) ?? 'plain'

/* ------------------------------------------------------------------ */
/* Reading                                                             */
/* ------------------------------------------------------------------ */

export const roomPoints = (room: FloorPlanLayers): FloorPlanLayerPoint[] => room.points ?? []
export const roomRuns = (room: FloorPlanLayers): FloorPlanLayerRun[] => room.runs ?? []
export const roomZones = (room: FloorPlanLayers): FloorPlanLayerZone[] => room.zones ?? []

/** Does the room have anything in the trades' layers? */
export const hasLayers = (room: FloorPlanLayers): boolean => roomPoints(room).length + roomRuns(room).length + roomZones(room).length > 0

/** Every layer key the plan uses, each once: the catalogue's layers first in their order, then the rest by key. */
export const layersUsed = (plan: FloorPlanDocument): string[] => {
  const used = new Set<string>()

  for (const room of plan.rooms) {
    for (const element of [...roomPoints(room), ...roomRuns(room), ...roomZones(room)]) {
      used.add(element.layer)
    }
  }

  return [...CATALOG_LAYERS.filter((layer) => used.has(layer)), ...[...used].filter((layer) => !CATALOG_LAYERS.includes(layer)).sort()]
}

/** How many elements each layer has in the plan. */
export const layerCounts = (plan: FloorPlanDocument): Record<string, number> => {
  const counts: Record<string, number> = {}

  for (const room of plan.rooms) {
    for (const element of [...roomPoints(room), ...roomRuns(room), ...roomZones(room)]) {
      counts[element.layer] = (counts[element.layer] ?? 0) + 1
    }
  }

  return counts
}

/** The length of a path, in metres. */
export const pathLength = (path: readonly FloorPlanPoint[]): number => {
  let length = 0

  for (let index = 1; index < path.length; index += 1) {
    length += distance(path[index - 1], path[index])
  }

  return length
}

/** How much of a wall zone an opening takes: its stretch along the zone's line, times the part of its height inside the zone. */
const openingInZone = (opening: Pick<FloorPlanOpening, 'start' | 'end' | 'height' | 'sill'>, start: FloorPlanPoint, end: FloorPlanPoint, length: number, bottom: number, top: number): number => {
  const ux = (end.x - start.x) / length
  const uy = (end.y - start.y) / length
  const along: number[] = []

  for (const place of [opening.start, opening.end]) {
    const dx = place.x - start.x
    const dy = place.y - start.y

    // Off the zone's line: the opening stands on another wall.
    if (Math.abs(dx * uy - dy * ux) > LAYER_WALL_TOLERANCE) {
      return 0
    }

    along.push(dx * ux + dy * uy)
  }

  const stretch = Math.min(length, Math.max(...along)) - Math.max(0, Math.min(...along))

  if (stretch <= 0) {
    return 0
  }

  const sill = opening.sill ?? 0
  const height = Math.min(top, sill + (opening.height ?? 0)) - Math.max(bottom, sill)

  return height <= 0 ? 0 : stretch * height
}

/** The area of a zone, in m². On a wall the openings that stand in the zone are taken out. */
export const zoneArea = (zone: Pick<FloorPlanLayerZone, 'surface' | 'outline' | 'start' | 'end' | 'bottom' | 'top'>, openings: readonly FloorPlanOpening[] = []): number => {
  if (zone.surface !== 'wall') {
    return polygonArea(zone.outline ?? [])
  }

  if (zone.start === null || zone.end === null || zone.bottom === null || zone.top === null) {
    return 0
  }

  const length = distance(zone.start, zone.end)

  if (length <= 0 || zone.top <= zone.bottom) {
    return 0
  }

  let area = length * (zone.top - zone.bottom)

  for (const opening of openings) {
    area -= openingInZone(opening, zone.start, zone.end, length, zone.bottom, zone.top)
  }

  return Math.max(0, area)
}

/** The room with the lengths of its runs and the areas of its zones computed from the geometry — for showing; the server's are the answer. */
export const withLayerMeasures = <R extends FloorPlanRoom>(room: R): R => {
  if (room.runs === undefined && room.zones === undefined) {
    return room
  }

  return {
    ...room,
    ...(room.runs === undefined ? {} : { runs: room.runs.map((run) => ({ ...run, length: roundMeasurement(pathLength(run.path)) })) }),
    ...(room.zones === undefined ? {} : { zones: room.zones.map((zone) => ({ ...zone, area: roundMeasurement(zoneArea(zone, room.openings)) })) }),
  }
}

/** The place an element is counted to lie at: a point's position, the middle of a run or a zone. */
export const layerElementMiddle = (kind: FloorPlanLayerKind, element: FloorPlanLayerPoint | FloorPlanLayerRun | FloorPlanLayerZone): FloorPlanPoint => {
  if (kind === 'point') {
    return (element as FloorPlanLayerPoint).position
  }

  if (kind === 'zone' && (element as FloorPlanLayerZone).surface === 'wall') {
    const zone = element as FloorPlanLayerZone

    return midpoint(zone.start ?? { x: 0, y: 0 }, zone.end ?? { x: 0, y: 0 })
  }

  const places = kind === 'run' ? (element as FloorPlanLayerRun).path : ((element as FloorPlanLayerZone).outline ?? [])
  const count = Math.max(1, places.length)

  return { x: places.reduce((sum, place) => sum + place.x, 0) / count, y: places.reduce((sum, place) => sum + place.y, 0) / count }
}

/* ------------------------------------------------------------------ */
/* Walls                                                               */
/* ------------------------------------------------------------------ */

/** The wall nearest a place and the place on it; null when no wall is within `reach`. */
export const nearestWall = (room: Pick<FloorPlanRoom, 'walls'>, place: FloorPlanPoint, reach: number = LAYER_WALL_REACH): { wall: FloorPlanWall; point: FloorPlanPoint } | null => {
  let best: { wall: FloorPlanWall; point: FloorPlanPoint; distance: number } | null = null

  for (const wall of room.walls) {
    const hit = distanceToSegment(place, wall.start, wall.end)

    if (hit.distance <= reach + EPSILON && (best === null || hit.distance < best.distance - EPSILON)) {
      best = {
        wall,
        distance: hit.distance,
        point: { x: wall.start.x + (wall.end.x - wall.start.x) * hit.share, y: wall.start.y + (wall.end.y - wall.start.y) * hit.share },
      }
    }
  }

  return best === null ? null : { wall: best.wall, point: best.point }
}

/**
 * Where a place on a wall is after the wall moved: on the moved wall nearest
 * to it (within 0.15 m of the wall's old line), at the same distance from
 * the wall's start — never past the wall's new end — and the same distance
 * out from its line. What stands in a corner goes where the corner goes. A
 * place on no moved wall stays (server: `SketchLayerEditing::followed`).
 */
const followed = (place: FloorPlanPoint, before: ReadonlyMap<string, FloorPlanWall>, after: ReadonlyMap<string, FloorPlanWall>, startShift: ReadonlyMap<string, number> = new Map()): FloorPlanPoint => {
  let nearest: string | null = null
  let closest = LAYER_WALL_TOLERANCE

  for (const [id, wall] of before) {
    const hit = distanceToSegment(place, wall.start, wall.end).distance

    // The first wall wins a tie, so the answer is the same on every run.
    if ((hit < closest || (nearest === null && hit <= closest)) && after.has(id)) {
      closest = hit
      nearest = id
    }
  }

  const was = nearest === null ? undefined : before.get(nearest)
  const is = nearest === null ? undefined : after.get(nearest)

  if (was === undefined || is === undefined) {
    return place
  }

  for (const corner of ['start', 'end'] as const) {
    if (distance(place, was[corner]) <= CORNER_TOLERANCE) {
      return { x: is[corner].x, y: is[corner].y }
    }
  }

  const oldLength = distance(was.start, was.end)
  const newLength = distance(is.start, is.end)

  if (oldLength <= 0 || newLength <= 0) {
    return place
  }

  const ux = (was.end.x - was.start.x) / oldLength
  const uy = (was.end.y - was.start.y) / oldLength
  const dx = place.x - was.start.x
  const dy = place.y - was.start.y
  // A wall whose start moved along its own line only got longer or shorter there: what sits on it stays in its place.
  const along = Math.min(newLength, Math.max(0, dx * ux + dy * uy - (startShift.get(nearest as string) ?? 0)))
  // How far out from the wall's line, to the left of its direction.
  const out = dx * uy - dy * ux
  const vx = (is.end.x - is.start.x) / newLength
  const vy = (is.end.y - is.start.y) / newLength

  return snapped({ x: is.start.x + vx * along + vy * out, y: is.start.y + vy * along - vx * out })
}

/**
 * The room's layers after some of its walls moved: what sits on a wall — a
 * point mounted on it, a zone on it, the places of a run that goes along
 * it — follows the wall. What sits in the floor or the ceiling stays.
 */
export const layersFollowingWalls = (
  room: FloorPlanRoom,
  walls: readonly FloorPlanWall[],
  moved: ReadonlySet<string>,
  /** Per wall: how far its start moved along the wall's own line — the same number the openings on it are put back with. */
  startShift?: ReadonlyMap<string, number>,
): FloorPlanLayers => {
  if (!hasLayers(room) || moved.size === 0) {
    return {}
  }

  const before = new Map(room.walls.filter((wall) => moved.has(wall.id)).map((wall) => [wall.id, wall]))
  const after = new Map(walls.map((wall) => [wall.id, wall]))
  const place = (point: FloorPlanPoint): FloorPlanPoint => followed(point, before, after, startShift)

  return {
    ...(room.points === undefined ? {} : { points: room.points.map((point) => (point.mount === 'wall' ? { ...point, position: place(point.position) } : point)) }),
    ...(room.runs === undefined ? {} : { runs: room.runs.map((run) => (run.mount === 'wall' ? { ...run, path: run.path.map(place) } : run)) }),
    ...(room.zones === undefined
      ? {}
      : { zones: room.zones.map((zone) => (zone.surface === 'wall' && zone.start !== null && zone.end !== null ? { ...zone, start: place(zone.start), end: place(zone.end) } : zone)) }),
  }
}

/** The layers of one part of a divided room: every element goes to the part it lies in. */
export const layersInPart = (room: FloorPlanRoom, part: number, partOf: (place: FloorPlanPoint) => number): FloorPlanLayers => ({
  ...(room.points === undefined ? {} : { points: room.points.filter((point) => partOf(layerElementMiddle('point', point)) === part) }),
  ...(room.runs === undefined ? {} : { runs: room.runs.filter((run) => partOf(layerElementMiddle('run', run)) === part) }),
  ...(room.zones === undefined ? {} : { zones: room.zones.filter((zone) => partOf(layerElementMiddle('zone', zone)) === part) }),
})

/** The layers of two rooms that became one; null when the room would hold more than a room can. */
export const layersMerged = (room: FloorPlanRoom, other: FloorPlanRoom): FloorPlanLayers | null => {
  if (!hasLayers(room) && !hasLayers(other)) {
    return {}
  }

  const points = [...roomPoints(room), ...roomPoints(other)]
  const runs = [...roomRuns(room), ...roomRuns(other)]
  const zones = [...roomZones(room), ...roomZones(other)]

  return points.length > ROOM_MAX_POINTS || runs.length > ROOM_MAX_RUNS || zones.length > ROOM_MAX_ZONES ? null : { points, runs, zones }
}

/* ------------------------------------------------------------------ */
/* Editing                                                             */
/* ------------------------------------------------------------------ */

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value))

const cleanLabel = (label: string | null | undefined): string | null => {
  const text = (label ?? '').trim().slice(0, LAYER_LABEL_MAX_LENGTH)

  return text === '' ? null : text
}

/** What a new element is: its layer, and its type or — without one — the text the person wrote. */
export interface NewLayerElement {
  id: string
  layer: string
  type: string | null
  label?: string | null
}

/** An element needs a type from its list's catalogue, or a label. */
const identity = (list: FloorPlanLayerList, element: NewLayerElement): { id: string; layer: string; type: string | null; label: string | null } | null => {
  const type = element.type !== null && CATALOG[list][element.type] !== undefined ? element.type : null
  const label = cleanLabel(element.label)

  return element.layer === '' || (type === null && label === null) ? null : { id: element.id, layer: element.layer, type, label }
}

/**
 * A new point at `at`. Near a wall (0.3 m) a type that can sit on a wall is
 * put on the wall's line; otherwise it sits where the type usually does and
 * is allowed to. The height is the type's usual one.
 */
export const addLayerPoint = <R extends FloorPlanRoom>(room: R, element: NewLayerElement, at: FloorPlanPoint): R => {
  const base = identity('points', element)

  if (base === null || roomPoints(room).length >= ROOM_MAX_POINTS || !Number.isFinite(at.x) || !Number.isFinite(at.y)) {
    return room
  }

  const known = layerPointType(base.type)
  const mounts = known?.mounts ?? FLOOR_PLAN_LAYER_MOUNTS
  const seat = mounts.includes('wall') ? nearestWall(room, at) : null
  const mount = seat !== null ? 'wall' : known !== null && known.mount !== 'wall' ? known.mount : (mounts.find((candidate) => candidate !== 'wall') ?? 'wall')

  const point: FloorPlanLayerPoint = {
    ...base,
    position: snapped(seat?.point ?? at),
    mount,
    height: known !== null && known.mount === mount ? known.height : null,
  }

  return { ...room, points: [...roomPoints(room), point] }
}

const editElement = <R extends FloorPlanRoom, K extends FloorPlanLayerList>(room: R, list: K, id: string, edit: (element: NonNullable<FloorPlanLayers[K]>[number]) => NonNullable<FloorPlanLayers[K]>[number]): R => {
  const elements = (room[list] ?? []) as NonNullable<FloorPlanLayers[K]>
  const index = elements.findIndex((element) => element.id === id)

  if (index < 0) {
    return room
  }

  const next = edit(elements[index])

  return next === elements[index] ? room : { ...room, [list]: elements.map((element, at) => (at === index ? next : element)) }
}

/** Moves a point to `to`. A point on a wall stays on a wall: it goes to the nearest wall's line. */
export const moveLayerPoint = <R extends FloorPlanRoom>(room: R, id: string, to: FloorPlanPoint): R =>
  editElement(room, 'points', id, (point) => {
    if (!Number.isFinite(to.x) || !Number.isFinite(to.y)) {
      return point
    }

    const seat = point.mount === 'wall' ? nearestWall(room, to, Number.POSITIVE_INFINITY) : null
    const position = snapped(seat?.point ?? to)

    return position.x === point.position.x && position.y === point.position.y ? point : { ...point, position }
  })

/** Moves a run or a zone on a floor or a ceiling so that its middle stands at `to`. A zone on a wall is not moved this way. */
export const moveLayerElement = <R extends FloorPlanRoom>(room: R, kind: FloorPlanLayerKind, id: string, to: FloorPlanPoint): R => {
  if (kind === 'point') {
    return moveLayerPoint(room, id, to)
  }

  const shift = (places: readonly FloorPlanPoint[], from: FloorPlanPoint): FloorPlanPoint[] => {
    const dx = snap(to.x - from.x)
    const dy = snap(to.y - from.y)

    return places.map((place) => snapped({ x: place.x + dx, y: place.y + dy }))
  }

  if (kind === 'run') {
    return editElement(room, 'runs', id, (run) => {
      const path = shift(run.path, layerElementMiddle('run', run))

      return path.every((place, index) => place.x === run.path[index].x && place.y === run.path[index].y) ? run : { ...run, path }
    })
  }

  return editElement(room, 'zones', id, (zone) => {
    if (zone.surface === 'wall' || zone.outline === null) {
      return zone
    }

    const outline = shift(zone.outline, layerElementMiddle('zone', zone))

    return outline.every((place, index) => place.x === zone.outline?.[index].x && place.y === zone.outline?.[index].y) ? zone : { ...zone, outline }
  })
}

/** A new run through `path` (2–50 places). */
export const addLayerRun = <R extends FloorPlanRoom>(room: R, element: NewLayerElement, path: readonly FloorPlanPoint[], mount: FloorPlanLayerMount | null = null): R => {
  const base = identity('runs', element)

  if (base === null || roomRuns(room).length >= ROOM_MAX_RUNS || path.length < RUN_PATH_RANGE.min || path.length > RUN_PATH_RANGE.max) {
    return room
  }

  const places = path.map(snapped)

  return { ...room, runs: [...roomRuns(room), { ...base, path: places, mount, height: null, length: roundMeasurement(pathLength(places)) }] }
}

/** A new zone on the floor or the ceiling with the corners `outline` (3–50). */
export const addLayerZone = <R extends FloorPlanRoom>(room: R, element: NewLayerElement, surface: 'floor' | 'ceiling', outline: readonly FloorPlanPoint[]): R => {
  const base = identity('zones', element)

  if (base === null || roomZones(room).length >= ROOM_MAX_ZONES || outline.length < ZONE_OUTLINE_RANGE.min || outline.length > ZONE_OUTLINE_RANGE.max) {
    return room
  }

  const corners = outline.map(snapped)

  if (polygonArea(corners) <= EPSILON) {
    return room
  }

  const zone: FloorPlanLayerZone = { ...base, surface, outline: corners, start: null, end: null, bottom: null, top: null, area: roundMeasurement(polygonArea(corners)) }

  return { ...room, zones: [...roomZones(room), zone] }
}

/** A new zone on the whole floor or the whole ceiling of the room. */
export const addLayerZoneOnWholeSurface = <R extends FloorPlanRoom>(room: R, element: NewLayerElement, surface: 'floor' | 'ceiling'): R =>
  addLayerZone(room, element, surface, room.outline.slice(0, ZONE_OUTLINE_RANGE.max))

/** A new zone on a wall, end to end, from the floor up to 1.2 m — or to the wall's height when it is lower. */
export const addLayerZoneOnWall = <R extends FloorPlanRoom>(room: R, element: NewLayerElement, wallId: string): R => {
  const base = identity('zones', element)
  const wall = room.walls.find((candidate) => candidate.id === wallId)

  if (base === null || wall === undefined || roomZones(room).length >= ROOM_MAX_ZONES || distance(wall.start, wall.end) <= EPSILON) {
    return room
  }

  const zone: FloorPlanLayerZone = {
    ...base,
    surface: 'wall',
    outline: null,
    start: { x: wall.start.x, y: wall.start.y },
    end: { x: wall.end.x, y: wall.end.y },
    bottom: 0,
    top: wall.height !== null && wall.height > 0 ? Math.min(wall.height, WALL_ZONE_DEFAULT_TOP) : WALL_ZONE_DEFAULT_TOP,
    area: null,
  }

  return { ...room, zones: [...roomZones(room), { ...zone, area: roundMeasurement(zoneArea(zone, room.openings)) }] }
}

/** What a person can change about an element after it is drawn. */
export interface LayerElementChange {
  layer?: string
  type?: string | null
  label?: string | null
  mount?: FloorPlanLayerMount | null
  height?: number | null
  bottom?: number
  top?: number
}

/**
 * Changes an element. A type is a key from the element's own list, and an
 * element is never left with neither a type nor a label. Heights are kept
 * inside 0–20 m, and a wall zone's top stays above its bottom.
 */
export const updateLayerElement = <R extends FloorPlanRoom>(room: R, kind: FloorPlanLayerKind, id: string, change: LayerElementChange): R => {
  const list = LAYER_LIST_OF[kind]
  const height = (value: number | null | undefined, current: number | null): number | null =>
    value === undefined ? current : value === null || !Number.isFinite(value) ? null : snap(clamp(value, LAYER_HEIGHT_RANGE.min, LAYER_HEIGHT_RANGE.max))

  return editElement(room, list, id, (element) => {
    const type = change.type === undefined ? element.type : change.type !== null && CATALOG[list][change.type] !== undefined ? change.type : null
    const label = change.label === undefined ? element.label : cleanLabel(change.label)
    const layer = change.layer === undefined || change.layer === '' ? element.layer : change.layer

    if (type === null && label === null) {
      return element
    }

    const next = { ...element, layer, type, label }

    if (kind === 'point') {
      const point = next as FloorPlanLayerPoint
      const mount = change.mount === undefined || change.mount === null ? point.mount : change.mount
      const seat = mount === 'wall' && point.mount !== 'wall' ? nearestWall(room, point.position, Number.POSITIVE_INFINITY) : null

      return { ...point, mount, position: seat === null ? point.position : snapped(seat.point), height: height(change.height, point.height) } as typeof element
    }

    if (kind === 'run') {
      const run = next as FloorPlanLayerRun

      return { ...run, mount: change.mount === undefined ? run.mount : change.mount, height: height(change.height, run.height) } as typeof element
    }

    const zone = next as FloorPlanLayerZone

    if (zone.surface !== 'wall' || zone.bottom === null || zone.top === null) {
      return zone as typeof element
    }

    const bottom = snap(clamp(change.bottom ?? zone.bottom, LAYER_HEIGHT_RANGE.min, LAYER_HEIGHT_RANGE.max - 0.01))
    const top = snap(clamp(change.top ?? zone.top, bottom + 0.01, LAYER_HEIGHT_RANGE.max))

    return { ...zone, bottom, top } as typeof element
  })
}

export const deleteLayerElement = <R extends FloorPlanRoom>(room: R, kind: FloorPlanLayerKind, id: string): R => {
  const list = LAYER_LIST_OF[kind]
  const elements = room[list]

  return elements?.some((element) => element.id === id) ? { ...room, [list]: (elements as { id: string }[]).filter((element) => element.id !== id) } : room
}

export const findLayerElement = (room: FloorPlanLayers, kind: FloorPlanLayerKind, id: string): FloorPlanLayerPoint | FloorPlanLayerRun | FloorPlanLayerZone | null =>
  (room[LAYER_LIST_OF[kind]] as { id: string }[] | undefined)?.find((element) => element.id === id) as FloorPlanLayerPoint | FloorPlanLayerRun | FloorPlanLayerZone | undefined ?? null

/* ------------------------------------------------------------------ */
/* Finding what a person points at                                     */
/* ------------------------------------------------------------------ */

export interface LayerHit {
  kind: FloorPlanLayerKind
  roomId: string
  elementId: string
}

/**
 * The element of a layer at a place: a point first (it is the smallest),
 * then a run, then a zone — the topmost of each. A zone on a floor is hit
 * anywhere inside it, a zone on a wall along its line. Elements of a hidden
 * layer are not there.
 */
export const hitLayerElement = (plan: FloorPlanDocument, place: FloorPlanPoint, tolerance: number, hidden: ReadonlySet<string> = new Set()): LayerHit | null => {
  const shown = <E extends { layer: string }>(elements: readonly E[]): E[] => elements.filter((element) => !hidden.has(element.layer))

  for (const room of [...plan.rooms].reverse()) {
    for (const point of shown(roomPoints(room)).reverse()) {
      if (distance(point.position, place) <= tolerance * 1.3) {
        return { kind: 'point', roomId: room.id, elementId: point.id }
      }
    }
  }

  for (const room of [...plan.rooms].reverse()) {
    for (const run of shown(roomRuns(room)).reverse()) {
      for (let index = 1; index < run.path.length; index += 1) {
        if (distanceToSegment(place, run.path[index - 1], run.path[index]).distance <= tolerance) {
          return { kind: 'run', roomId: room.id, elementId: run.id }
        }
      }
    }
  }

  for (const room of [...plan.rooms].reverse()) {
    for (const zone of shown(roomZones(room)).reverse()) {
      const hit =
        zone.surface === 'wall'
          ? zone.start !== null && zone.end !== null && distanceToSegment(place, zone.start, zone.end).distance <= tolerance
          : zone.outline !== null && isInside(place, zone.outline)

      if (hit) {
        return { kind: 'zone', roomId: room.id, elementId: zone.id }
      }
    }
  }

  return null
}

/** The room a place is in: the one whose floor it lies on, otherwise the one whose middle is nearest. Null for a plan without rooms. */
export const roomAt = (plan: FloorPlanDocument, place: FloorPlanPoint): FloorPlanRoom | null => {
  const inside = plan.rooms.find((room) => isInside(place, room.outline))

  if (inside !== undefined) {
    return inside
  }

  let best: { room: FloorPlanRoom; distance: number } | null = null

  for (const room of plan.rooms) {
    for (let index = 0; index < room.outline.length; index += 1) {
      const hit = distanceToSegment(place, room.outline[index], room.outline[(index + 1) % room.outline.length]).distance

      if (best === null || hit < best.distance) {
        best = { room, distance: hit }
      }
    }
  }

  return best?.room ?? null
}
