import type { FloorPlan3dMesh, Rgb } from './floorPlan3d'
import { normalToward, roomCenter } from './floorPlanGeometry'
import { layerTone, roomPoints, roomRuns, roomZones } from './floorPlanLayers'
import type { FloorPlanDocument, FloorPlanPoint, FloorPlanRoom } from './model'

/**
 * The trades' layers in the 3D view (SIGN-2034): markers in the layer's
 * colour where the elements are — a small block for a point at its height,
 * a thin bar along a run, the edge of a zone on the floor or under the
 * ceiling, and a thin sheet on the wall for a zone on a wall. Schematic,
 * like the 2D symbols: they show where, not what the thing looks like.
 *
 * Plan x is x, plan y is z, and height is y — as in the rest of the scene.
 */
const POINT_SIZE = 0.14
const RUN_THICKNESS = 0.05
const ZONE_EDGE = 0.04
/** How far above the floor, or under the ceiling, what lies in it is drawn — so it is not hidden in the surface. */
const SURFACE_GAP = 0.03
/** How far out from the wall's line a zone on the wall is drawn: clear of the wall's own thickness. */
const WALL_GAP = 0.07
const WALL_SHEET = 0.015
const DEFAULT_CEILING = 2.4
/** Where on a wall something sits when nobody said how high. */
const DEFAULT_WALL_HEIGHT = 1

const rgb = (hex: string): Rgb => [Number.parseInt(hex.slice(1, 3), 16) / 255, Number.parseInt(hex.slice(3, 5), 16) / 255, Number.parseInt(hex.slice(5, 7), 16) / 255]

interface Builder {
  positions: number[]
  indices: number[]
}

/** A box between two heights around the line from `from` to `to`, `width` wide. A line without length is a square block. */
const bar = (mesh: Builder, from: FloorPlanPoint, to: FloorPlanPoint, width: number, bottom: number, top: number): void => {
  const length = Math.hypot(to.x - from.x, to.y - from.y)
  const ux = length > 0 ? (to.x - from.x) / length : 1
  const uy = length > 0 ? (to.y - from.y) / length : 0
  const half = width / 2
  // The four corners seen from above: half a width past each end, half a width to each side.
  const corner = (along: number, side: number, at: FloorPlanPoint): [number, number] => [at.x + ux * along - uy * side, at.y + uy * along + ux * side]
  const footprint = [corner(-half, -half, from), corner(half, -half, to), corner(half, half, to), corner(-half, half, from)]
  const first = mesh.positions.length / 3

  for (const height of [bottom, top]) {
    for (const [x, z] of footprint) {
      mesh.positions.push(x, height, z)
    }
  }

  const quad = (a: number, b: number, c: number, d: number): void => {
    mesh.indices.push(first + a, first + b, first + c, first + a, first + c, first + d)
  }

  // Both ways round, so every face shows whichever way the footprint turns.
  for (const [a, b, c, d] of [
    [0, 1, 2, 3],
    [4, 5, 6, 7],
    [0, 1, 5, 4],
    [1, 2, 6, 5],
    [2, 3, 7, 6],
    [3, 0, 4, 7],
  ]) {
    quad(a, b, c, d)
    quad(d, c, b, a)
  }
}

const ceilingOf = (room: FloorPlanRoom): number => {
  const height = room.measurements.ceilingHeight

  return typeof height === 'number' && height > 0 ? height : DEFAULT_CEILING
}

/** The height something is drawn at: the one that is said; otherwise in the floor, under the ceiling, or a metre up a wall. */
const heightOf = (room: FloorPlanRoom, mount: string | null, height: number | null): number => {
  if (height !== null) {
    return height
  }

  return mount === 'ceiling' ? ceilingOf(room) - SURFACE_GAP - RUN_THICKNESS : mount === 'wall' ? DEFAULT_WALL_HEIGHT : SURFACE_GAP
}

/**
 * What is being drawn in a layer (SIGN-2083), shown in the 3D view while it is drawn: a block at every place
 * pressed so far and a bar between them, low over the floor, in the layer's colour. One mesh, with no element
 * behind it — nothing to select.
 */
export const layerDraftMeshes = (roomId: string, layer: string, path: readonly FloorPlanPoint[]): FloorPlan3dMesh[] => {
  const mesh: Builder = { positions: [], indices: [] }

  for (let index = 0; index < path.length; index += 1) {
    bar(mesh, path[index], path[index], POINT_SIZE, SURFACE_GAP, SURFACE_GAP + POINT_SIZE)

    if (index > 0) {
      bar(mesh, path[index - 1], path[index], RUN_THICKNESS, SURFACE_GAP, SURFACE_GAP + RUN_THICKNESS)
    }
  }

  return mesh.indices.length === 0 ? [] : [{ kind: 'ghost', roomId, id: null, ...mesh, color: rgb(layerTone(layer)), opacity: 1 }]
}

/** The markers of every element of every layer that is shown, one mesh per element. */
export const layerMeshes = (plan: FloorPlanDocument, hidden: ReadonlySet<string> = new Set()): FloorPlan3dMesh[] => {
  const meshes: FloorPlan3dMesh[] = []
  const add = (roomId: string, id: string, layer: string, build: (mesh: Builder) => void): void => {
    const mesh: Builder = { positions: [], indices: [] }

    build(mesh)

    if (mesh.indices.length > 0) {
      meshes.push({ kind: 'layer', roomId, id, ...mesh, color: rgb(layerTone(layer)), opacity: 1 })
    }
  }

  for (const room of plan.rooms) {
    const center = roomCenter(room.outline)

    for (const point of roomPoints(room)) {
      if (!hidden.has(point.layer)) {
        const base = Math.max(0, heightOf(room, point.mount, point.height) - (point.mount === 'ceiling' ? POINT_SIZE - RUN_THICKNESS : 0))

        add(room.id, point.id, point.layer, (mesh) => bar(mesh, point.position, point.position, POINT_SIZE, base, base + POINT_SIZE))
      }
    }

    for (const run of roomRuns(room)) {
      if (!hidden.has(run.layer)) {
        const base = heightOf(room, run.mount, run.height)

        add(room.id, run.id, run.layer, (mesh) => {
          for (let index = 1; index < run.path.length; index += 1) {
            bar(mesh, run.path[index - 1], run.path[index], RUN_THICKNESS, base, base + RUN_THICKNESS)
          }
        })
      }
    }

    for (const zone of roomZones(room)) {
      if (hidden.has(zone.layer)) {
        continue
      }

      if (zone.surface === 'wall') {
        const { start, end, bottom, top } = zone

        if (start === null || end === null || bottom === null || top === null) {
          continue
        }

        const normal = normalToward(start, end, center) ?? { x: 0, y: 0 }
        const out = (place: FloorPlanPoint): FloorPlanPoint => ({ x: place.x + normal.x * WALL_GAP, y: place.y + normal.y * WALL_GAP })

        add(room.id, zone.id, zone.layer, (mesh) => bar(mesh, out(start), out(end), WALL_SHEET, bottom, top))

        continue
      }

      const outline = zone.outline ?? []
      const base = zone.surface === 'ceiling' ? ceilingOf(room) - SURFACE_GAP - ZONE_EDGE : SURFACE_GAP / 2

      add(room.id, zone.id, zone.layer, (mesh) => {
        for (let index = 0; index < outline.length; index += 1) {
          bar(mesh, outline[index], outline[(index + 1) % outline.length], ZONE_EDGE, base, base + ZONE_EDGE)
        }
      })
    }
  }

  return meshes
}
