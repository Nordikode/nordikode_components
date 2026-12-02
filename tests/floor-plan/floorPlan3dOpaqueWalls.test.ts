import { describe, expect, it } from 'vitest'
import type { FloorPlanPoint, FloorPlanRoom, FloorPlanWall } from '../../src/floor-plan/model'
import {
  ILLUSTRATION_3D_TONES,
  WALL_BOX_MAX_AREA,
  WALL_THICKNESS,
  buildFloorPlan3d,
  buildIllustration3d,
  wallBoxes,
  type FloorPlan3dMesh,
  type FloorPlan3dScene,
  type Vec3,
} from '../../src/floor-plan/floorPlan3d'
import { isInside, roomCenter } from '../../src/floor-plan/floorPlanGeometry'
import home from './support/homeWithTerraces.json'
import { bathroom, kitchen } from './support/floorPlanFixture'

// SIGN-2077: the picture of a sketch is made from a snapshot of the 3D view,
// and what the snapshot showed wrongly was drawn into the picture. The home
// in `homeWithTerraces.json` is the sketch it was found on: one L-shaped room
// with walls, and four terraces along its outer walls that are outlines only.
// Its cabinets stand with their backs on the wall line, and showed through
// the walls next to the terraces as grey patches — drawn as hatches and
// windows in every picture.

const rooms = home as unknown as FloorPlanRoom[]
const house = rooms[0]
const terraces = rooms.slice(1)

const triangles = (mesh: FloorPlan3dMesh): [Vec3, Vec3, Vec3][] => {
  const point = (index: number): Vec3 => [mesh.positions[index * 3], mesh.positions[index * 3 + 1], mesh.positions[index * 3 + 2]]
  const result: [Vec3, Vec3, Vec3][] = []

  for (let index = 0; index < mesh.indices.length; index += 3) {
    result.push([point(mesh.indices[index]), point(mesh.indices[index + 1]), point(mesh.indices[index + 2])])
  }

  return result
}

const normal = ([a, b, c]: [Vec3, Vec3, Vec3]): Vec3 => {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]

  return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
}

/** The wall's own axes on the plan: along it, and across it away from the room's middle. */
const axes = (room: FloorPlanRoom, wall: FloorPlanWall): { length: number; along: FloorPlanPoint; outward: FloorPlanPoint } => {
  const length = Math.hypot(wall.end.x - wall.start.x, wall.end.y - wall.start.y)
  const along = { x: (wall.end.x - wall.start.x) / length, y: (wall.end.y - wall.start.y) / length }
  const middle = roomCenter(room.outline)!
  const left = { x: -along.y, y: along.x }
  const inward = left.x * (middle.x - (wall.start.x + wall.end.x) / 2) + left.y * (middle.y - (wall.start.y + wall.end.y) / 2) >= 0

  return { length, along, outward: inward ? { x: -left.x, y: -left.y } : left }
}

/** How far outside the wall line a point of the scene lies (negative: on the room's side). */
const outside = (wall: FloorPlanWall, outward: FloorPlanPoint, point: Vec3): number => (point[0] - wall.start.x) * outward.x + (point[2] - wall.start.y) * outward.y

/**
 * The area of the wall's faces that lie `offset` metres outside the wall line
 * and face that way (`side` 1: away from the room, -1: into it).
 */
const faceArea = (mesh: FloorPlan3dMesh, wall: FloorPlanWall, outward: FloorPlanPoint, offset: number, side: 1 | -1): number =>
  triangles(mesh)
    .filter((triangle) => {
      const n = normal(triangle)
      const size = Math.hypot(...n)
      const facing = (n[0] * outward.x + n[2] * outward.y) / size

      return size > 1e-9 && facing * side > 0.99 && triangle.every((corner) => Math.abs(outside(wall, outward, corner) - offset) < 1e-6)
    })
    .reduce((sum, triangle) => sum + Math.hypot(...normal(triangle)) / 2, 0)

const wallMesh = (scene: FloorPlan3dScene, wall: FloorPlanWall): FloorPlan3dMesh => scene.meshes.find((mesh) => mesh.kind === 'wall' && mesh.id === wall.id)!

/** The walls of the house that have a terrace on the other side. */
const terraceWalls = house.walls.filter((wall) => {
  const { outward } = axes(house, wall)
  const probe = { x: (wall.start.x + wall.end.x) / 2 + outward.x * 0.3, y: (wall.start.y + wall.end.y) / 2 + outward.y * 0.3 }

  return terraces.some((terrace) => isInside(probe, terrace.outline))
})

describe('3D: every wall is closed on both sides (SIGN-2077)', () => {
  it('the home has walls next to rooms that are outlines only', () => {
    expect(terraces.every((terrace) => terrace.walls.length === 0 && terrace.outline.length >= 3)).toBe(true)
    // The two walls along the left side and the long one along the top.
    expect(terraceWalls.map((wall) => wall.id.slice(0, 8)).sort()).toEqual(['0df15967', 'a1f9a63e', 'cbb90a1e'])
  })

  it.each([
    ['the view', buildFloorPlan3d({ rooms })],
    ['the snapshot', buildIllustration3d({ rooms })],
  ])('in %s every wall of the home is the whole slab, with a face on each side', (_, scene) => {
    for (const wall of house.walls) {
      const { outward } = axes(house, wall)
      const mesh = wallMesh(scene, wall)

      // A face on the room's side and one on the other, half a wall thickness from the line each.
      expect(faceArea(mesh, wall, outward, -WALL_THICKNESS / 2, -1), `${wall.id} inside`).toBeGreaterThan(0.1)
      expect(faceArea(mesh, wall, outward, WALL_THICKNESS / 2, 1), `${wall.id} outside`).toBeGreaterThan(0.1)
      // …and none on the wall line itself, where a half slab ended.
      expect(faceArea(mesh, wall, outward, 0, 1), `${wall.id} on the line`).toBe(0)
      // The two faces are the same wall: as large as each other.
      expect(faceArea(mesh, wall, outward, WALL_THICKNESS / 2, 1)).toBeCloseTo(faceArea(mesh, wall, outward, -WALL_THICKNESS / 2, -1), 6)
    }
  })

  it('nothing that stands against a wall next to a terrace reaches its outside', () => {
    const scene = buildIllustration3d({ rooms })
    const objects = scene.meshes.filter((mesh) => mesh.kind === 'object')
    let against = 0

    for (const wall of terraceWalls) {
      const { length, along, outward } = axes(house, wall)
      // Where the wall's outer face stands: the point of the wall that lies furthest out.
      const slab = wallMesh(scene, wall)
      const face = Math.max(...slab.positions.flatMap((_, index) => (index % 3 === 0 ? [outside(wall, outward, [slab.positions[index], 0, slab.positions[index + 2]])] : [])))

      for (const mesh of objects) {
        for (let index = 0; index < mesh.positions.length; index += 3) {
          const point: Vec3 = [mesh.positions[index], mesh.positions[index + 1], mesh.positions[index + 2]]
          const reach = (point[0] - wall.start.x) * along.x + (point[2] - wall.start.y) * along.y
          const out = outside(wall, outward, point)

          if (reach < 0 || reach > length || out < -WALL_THICKNESS / 2) {
            continue
          }

          against += 1
          // Behind the wall's outer face by a clear margin — the half slab's face stood on the wall line, where these points lie.
          expect(out).toBeLessThan(face - 0.01)
        }
      }
    }

    // The cabinets along the left wall do stand with their backs in the wall.
    expect(against).toBeGreaterThan(0)
  })

  it('a wall is a half only when the room on the other side has a wall there', () => {
    const extentX = (scene: FloorPlan3dScene, id: string): number[] => {
      const mesh = scene.meshes.find((candidate) => candidate.id === id)!
      const xs = mesh.positions.filter((_, index) => index % 3 === 0)

      return [Math.min(...xs), Math.max(...xs)].map((value) => Math.round(value * 1000) / 1000)
    }

    // Two rooms with a wall each along x = 2.4: half a slab from each, as before.
    expect(extentX(buildFloorPlan3d({ rooms: [bathroom(), kitchen()] }), 'bad-e')).toEqual([2.35, 2.4])

    // The kitchen as an outline only: the bathroom's wall is the whole wall.
    const outlineOnly = kitchen({ walls: [], openings: [], objects: [] })
    const scene = buildFloorPlan3d({ rooms: [bathroom(), outlineOnly] })

    expect(extentX(scene, 'bad-e')).toEqual([2.35, 2.45])
    expect(scene.meshes.filter((mesh) => mesh.kind === 'wall' && mesh.roomId === outlineOnly.id)).toEqual([])

    // …and so is a wall whose neighbour has walls, but none along this one.
    const withoutWest = kitchen({ walls: kitchen().walls.filter((wall) => wall.id !== 'kjokken-w') })

    expect(extentX(buildFloorPlan3d({ rooms: [bathroom(), withoutWest] }), 'bad-e')).toEqual([2.35, 2.45])
  })

  it('windows are still panes and doors still holes in a wall next to a terrace', () => {
    const scene = buildIllustration3d({ rooms })
    const left = house.walls.find((wall) => wall.id.startsWith('0df15967'))!
    const { outward } = axes(house, left)
    const height = left.height as number
    const length = axes(house, left).length

    // Two windows stand on this wall: its outer face is smaller than the whole wall by their holes.
    expect(faceArea(wallMesh(scene, left), left, outward, WALL_THICKNESS / 2, 1)).toBeLessThan(length * height - 2)
    expect(scene.meshes.filter((mesh) => mesh.kind === 'pane' && mesh.opacity < 1)).toHaveLength(house.openings.filter((opening) => opening.kind === 'window').length)
  })
})

describe('3D: a small box of walls is solid (SIGN-2077)', () => {
  it('finds the boxed-in chimney of the home, and nothing else', () => {
    const boxes = wallBoxes(house)

    expect(boxes).toHaveLength(1)
    expect(boxes[0].walls.map((wall) => wall.id.slice(0, 8)).sort()).toEqual(['69b2b4a0', 'b0ca8ad7', 'be30b14e', 'de788114'])
    expect(boxes[0].corners).toHaveLength(4)
  })

  it('gives the box a lid facing up, just under its lowest wall top, in the wall colour', () => {
    const scene = buildFloorPlan3d({ rooms })
    const lids = scene.meshes.filter((mesh) => mesh.kind === 'wall' && mesh.id === null)

    expect(lids).toHaveLength(1)

    const [lid] = lids
    const heights = lid.positions.filter((_, index) => index % 3 === 1)

    // The box's walls are 2.44 and 2.99 m: the lid lies two centimetres under the lower ones.
    expect(Math.max(...heights)).toBe(Math.min(...heights))
    expect(heights[0]).toBeGreaterThan(2.41)
    expect(heights[0]).toBeLessThan(2.44 - 0.008)
    expect(triangles(lid).every((triangle) => normal(triangle)[1] > 0)).toBe(true)
    expect(lid.color).toEqual(wallMesh(scene, house.walls.find((wall) => wall.id.startsWith('be30b14e'))!).color)
    expect(lid.opacity).toBe(1)
  })

  const box = (side: number, overrides: Partial<FloorPlanRoom> = {}): FloorPlanRoom => {
    const corners = [
      { x: 1, y: 1 },
      { x: 1 + side, y: 1 },
      { x: 1 + side, y: 1 + side },
      { x: 1, y: 1 + side },
    ]

    return {
      ...bathroom({ id: 'room', objects: [], openings: [] }),
      outline: [
        { x: 0, y: 0 },
        { x: 4, y: 0 },
        { x: 4, y: 4 },
        { x: 0, y: 4 },
      ],
      walls: corners.map((start, index) => ({ id: `box-${index}`, start, end: corners[(index + 1) % 4], height: 2.4, profile: null, color: null })),
      ...overrides,
    }
  }

  it('leaves a ring of walls open when it is a room, has an opening or a sloped top', () => {
    const lidCount = (room: FloorPlanRoom): number => buildFloorPlan3d({ rooms: [room] }).meshes.filter((mesh) => mesh.kind === 'wall' && mesh.id === null).length

    expect(lidCount(box(0.6))).toBe(1)
    // Larger than a shaft: a room someone can stand in.
    expect(0.9 * 0.9).toBeGreaterThan(WALL_BOX_MAX_AREA)
    expect(lidCount(box(0.9))).toBe(0)
    // A door into it: it is a closet.
    expect(
      lidCount(box(0.7, { openings: [{ id: 'door', kind: 'door', start: { x: 1.1, y: 1 }, end: { x: 1.6, y: 1 }, height: 2, sill: 0, hinge: null, swing: null }] })),
    ).toBe(0)
    // Three walls: not closed.
    expect(lidCount(box(0.6, { walls: box(0.6).walls.slice(0, 3) }))).toBe(0)
    // A sloped top: the lid has no one height to lie at.
    const sloped = box(0.6)

    sloped.walls[0] = {
      ...sloped.walls[0],
      profile: [
        { at: 0, height: 2.4 },
        { at: 1, height: 1.2 },
      ],
    }
    expect(lidCount(sloped)).toBe(0)
  })

  it('the ordinary rooms of a plan are never boxes', () => {
    expect(wallBoxes(bathroom())).toEqual([])
    expect(wallBoxes(kitchen())).toEqual([])
  })
})

describe('3D: the scene of the snapshot (SIGN-2077)', () => {
  it('has no roof film, though the view has one under the sloped ceiling', () => {
    expect(buildFloorPlan3d({ rooms }).meshes.some((mesh) => mesh.kind === 'roof')).toBe(true)

    const scene = buildIllustration3d({ rooms })

    expect(scene.meshes.some((mesh) => mesh.kind === 'roof')).toBe(false)
    // Nothing in it is see-through but the window panes.
    expect(scene.meshes.filter((mesh) => mesh.opacity < 1).every((mesh) => mesh.kind === 'pane')).toBe(true)
    // Everything else is the same scene, in the tones of the illustration.
    expect(scene.meshes).toEqual(buildFloorPlan3d({ rooms }, ILLUSTRATION_3D_TONES).meshes.filter((mesh) => mesh.kind !== 'roof'))
    expect(scene).toEqual(buildFloorPlan3d({ rooms }, ILLUSTRATION_3D_TONES, { roof: false }))
  })

  it('keeps the slope in the tops of the walls', () => {
    const scene = buildIllustration3d({ rooms })
    const sloped = house.walls.find((wall) => wall.id.startsWith('cbb90a1e'))!
    const tops = triangles(wallMesh(scene, sloped))
      .filter((triangle) => normal(triangle)[1] > 1e-9)
      .flatMap((triangle) => triangle.map((corner) => corner[1]))

    expect(Math.max(...tops) - Math.min(...tops)).toBeGreaterThan(0.3)
  })

  it('carries the option through the marks and the layers', () => {
    const marks = { added: new Set<string>(), removed: [] }

    expect(buildFloorPlan3d({ rooms }, ILLUSTRATION_3D_TONES, { marks, roof: false }).meshes.some((mesh) => mesh.kind === 'roof')).toBe(false)
    expect(buildFloorPlan3d({ rooms }, ILLUSTRATION_3D_TONES, { layers: {}, roof: false }).meshes.some((mesh) => mesh.kind === 'roof')).toBe(false)
    expect(buildFloorPlan3d({ rooms }, ILLUSTRATION_3D_TONES, { layers: {} }).meshes.some((mesh) => mesh.kind === 'roof')).toBe(true)
  })
})
