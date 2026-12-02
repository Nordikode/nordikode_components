import type { FloorPlan3dMeshKind } from './floorPlan3d'
import type { FloorPlanSelection } from './floorPlanEditing'
import { LAYER_HEIGHT_RANGE, FLOOR_PLAN_LAYER_MOUNTS, layerPointType, nearestWall, roomPoints, roomRuns, roomZones, type FloorPlanLayerMount } from './floorPlanLayers'
import type { FloorPlanDocument, FloorPlanPoint } from './model'

/**
 * Editing in the 3D view (SIGN-2079): what the person points at there, in
 * the plan's own terms. The view finds the surface under the pointer (the
 * renderer casts the ray); here that surface becomes a selection, or the
 * place a point of a trade's layer sits — on a wall at the height that was
 * pointed at, or in the floor.
 *
 * In the scene plan x is x, plan y is z, and height is y.
 */
export interface FloorPlan3dHit {
  kind: FloorPlan3dMeshKind
  roomId: string
  /** The wall, opening, object or layer element the surface belongs to; null for a floor. */
  id: string | null
  /** Where the ray met the surface: x, height, z. */
  point: readonly [number, number, number]
}

/** How far from a wall's line its face can be and still be that wall: half a thick wall and some. */
const WALL_FACE_REACH = 0.5

/** A place in the plan to the centimetre, as the plan stores them. */
const cm = (value: number): number => Math.round(value * 100) / 100

const planPoint = (hit: FloorPlan3dHit): FloorPlanPoint => ({ x: cm(hit.point[0]), y: cm(hit.point[2]) })

/** What a press on a surface selects: the element it belongs to, or the room for a floor. */
export const selectionOf3dHit = (plan: FloorPlanDocument, hit: FloorPlan3dHit): FloorPlanSelection | null => {
  const room = plan.rooms.find((candidate) => candidate.id === hit.roomId)

  if (room === undefined) {
    return null
  }

  if (hit.id === null) {
    return hit.kind === 'floor' ? { kind: 'room', roomId: room.id } : null
  }

  const id = hit.id

  switch (hit.kind) {
    case 'wall':
      return room.walls.some((wall) => wall.id === id) ? { kind: 'wall', roomId: room.id, wallId: id } : null
    case 'pane':
    case 'door':
      return room.openings.some((opening) => opening.id === id) ? { kind: 'opening', roomId: room.id, openingId: id } : null
    case 'object':
      return room.objects.some((object) => object.id === id) ? { kind: 'object', roomId: room.id, objectId: id } : null
    case 'layer':
      // What the marker is, is the list it is in — never anything it is called.
      if (roomPoints(room).some((point) => point.id === id)) {
        return { kind: 'point', roomId: room.id, elementId: id }
      }

      if (roomRuns(room).some((run) => run.id === id)) {
        return { kind: 'run', roomId: room.id, elementId: id }
      }

      return roomZones(room).some((zone) => zone.id === id) ? { kind: 'zone', roomId: room.id, elementId: id } : null
    default:
      return null
  }
}

/** Where a point sits. Without a mount the plan's own rule decides (near a wall it goes on the wall, at the type's usual height). */
export interface LayerPointSeat {
  roomId: string
  position: FloorPlanPoint
  mount: FloorPlanLayerMount | null
  height: number | null
}

/**
 * Where a point of this type sits when it is put on the surface that was
 * pointed at. On a wall — or in an opening of one — it sits on the wall's
 * line at the height that was pointed at: that is what makes «over the
 * worktop» one movement. Anywhere else it is put at that place in the plan,
 * and the plan's own rule says the rest. A type that cannot sit on a wall
 * is put in the floor or the ceiling under or over the place.
 */
export const pointSeatOf3dHit = (plan: FloorPlanDocument, hit: FloorPlan3dHit, type: string | null): LayerPointSeat | null => {
  const room = plan.rooms.find((candidate) => candidate.id === hit.roomId)

  if (room === undefined || !hit.point.every((value) => Number.isFinite(value))) {
    return null
  }

  const at = planPoint(hit)
  const mounts = layerPointType(type)?.mounts ?? FLOOR_PLAN_LAYER_MOUNTS
  const onWall = hit.kind === 'wall' || hit.kind === 'pane' || hit.kind === 'door'

  if (onWall && mounts.includes('wall')) {
    const seat = nearestWall(room, at, WALL_FACE_REACH)

    if (seat !== null) {
      const height = cm(Math.min(LAYER_HEIGHT_RANGE.max, Math.max(LAYER_HEIGHT_RANGE.min, hit.point[1])))

      return { roomId: room.id, position: { x: cm(seat.point.x), y: cm(seat.point.y) }, mount: 'wall', height }
    }
  }

  return { roomId: room.id, position: at, mount: null, height: null }
}
