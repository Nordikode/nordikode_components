import { describe, expect, it } from 'vitest'
import {
  CAMERA_FOV,
  DEFAULT_3D_TONES,
  buildFloorPlan3d,
  cameraViewInPlan,
  fitCamera,
  planPointInScene,
  scenePointInPlan,
  type FloorPlan3dMesh,
  type Vec3,
} from '../../src/floor-plan/floorPlan3d'
import type { FloorPlanObject } from '../../src/floor-plan/model'
import { floorPlan } from './support/floorPlanFixture'

// SIGN-2054: the camera goes along with the snapshot in the PLAN's
// coordinates — metres, x to the right, y downwards, `height` above the
// floor. The conversion must be the exact inverse of how the scene is built
// from the room document, so it is proven against the scene itself: the
// points the builder made for things whose place in the plan is known.

const middleOf = (meshes: readonly FloorPlan3dMesh[]): Vec3 => {
  const min: Vec3 = [Infinity, Infinity, Infinity]
  const max: Vec3 = [-Infinity, -Infinity, -Infinity]

  for (const mesh of meshes) {
    for (let index = 0; index < mesh.positions.length; index += 3) {
      for (let axis = 0; axis < 3; axis += 1) {
        min[axis] = Math.min(min[axis]!, mesh.positions[index + axis]!)
        max[axis] = Math.max(max[axis]!, mesh.positions[index + axis]!)
      }
    }
  }

  return [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2]
}

describe('the camera in the plan\'s coordinates (SIGN-2054)', () => {
  const plan = floorPlan()
  const scene = buildFloorPlan3d(plan, DEFAULT_3D_TONES)

  it('a point of the scene is the plan point it was built from: a box stands where the plan says, as high as it says', () => {
    // A kind without a shape of its own is a plain box: its middle is the object's centre, also when it is turned.
    const box: FloorPlanObject = { id: 'box', category: 'crate', center: { x: 4.5, y: 1.25 }, width: 0.8, depth: 0.4, rotation: Math.PI / 5, height: 1, elevation: 0.6 }
    const rooms = plan.rooms.map((room, index) => (index === 1 ? { ...room, objects: [...room.objects, box] } : room))
    const built = buildFloorPlan3d({ rooms }, DEFAULT_3D_TONES)
    const point = scenePointInPlan(middleOf(built.meshes.filter((mesh) => mesh.kind === 'object' && mesh.id === 'box')))

    expect(point.x).toBeCloseTo(4.5, 6)
    expect(point.y).toBeCloseTo(1.25, 6)
    // From 0.6 m above the floor to 1.6 m.
    expect(point.height).toBeCloseTo(1.1, 6)
  })

  it('a floor lies at height 0 over exactly the room\'s outline, with nothing moved, scaled or centred', () => {
    for (const room of plan.rooms) {
      const floor = scene.meshes.find((mesh) => mesh.kind === 'floor' && mesh.roomId === room.id)!
      const corners = room.outline.map((corner) => `${corner.x}:${corner.y}:0`).sort()
      const built: string[] = []

      for (let index = 0; index < floor.positions.length; index += 3) {
        const point = scenePointInPlan([floor.positions[index]!, floor.positions[index + 1]!, floor.positions[index + 2]!])

        built.push(`${point.x}:${point.y}:${point.height}`)
      }

      expect([...new Set(built)].sort()).toEqual(corners)
    }
  })

  it('a wall rises from its line in the plan to its height', () => {
    const room = plan.rooms[0]!
    const wall = room.walls[0]!
    const mesh = scene.meshes.find((candidate) => candidate.kind === 'wall' && candidate.id === wall.id)!
    const heights: number[] = []

    for (let index = 0; index < mesh.positions.length; index += 3) {
      const point = scenePointInPlan([mesh.positions[index]!, mesh.positions[index + 1]!, mesh.positions[index + 2]!])

      heights.push(point.height)
      // bad-n runs along y = 0: the slab is within half a wall thickness of that line.
      expect(Math.abs(point.y - wall.start.y)).toBeLessThanOrEqual(0.05 + 1e-9)
    }

    expect(Math.min(...heights)).toBe(0)
    expect(Math.max(...heights)).toBeLessThanOrEqual(2.4)
    expect(Math.max(...heights)).toBeGreaterThan(2.3)
  })

  it('the two conversions are each other\'s inverse', () => {
    const point = { x: 1.25, y: -3.5, height: 2.1 }

    expect(planPointInScene(point)).toEqual([1.25, 2.1, -3.5])
    expect(scenePointInPlan(planPointInScene(point))).toEqual(point)
    expect(planPointInScene(scenePointInPlan([4, 5, 6]))).toEqual([4, 5, 6])
  })

  it('a camera straight above a plan point reports that point, and its height', () => {
    const spot = { x: 2, y: 0.5 }
    const view = cameraViewInPlan({ position: planPointInScene({ ...spot, height: 9 }), target: planPointInScene({ ...spot, height: 0 }) })

    expect(view).toEqual({ position: { x: 2, y: 0.5, height: 9 }, target: { x: 2, y: 0.5, height: 0 }, fieldOfView: CAMERA_FOV })
  })

  it('the opening view looks at the middle of the plan from the front (larger y) and above', () => {
    const view = cameraViewInPlan(fitCamera(scene.bounds!, 16 / 9), CAMERA_FOV)

    // The fixture spans x 0–6 and y 0–4.2, with half a wall thickness outside.
    expect(view.target.x).toBeCloseTo(3, 1)
    expect(view.target.y).toBeCloseTo(2.1, 1)
    expect(view.position.y).toBeGreaterThan(4.2)
    expect(view.position.height).toBeGreaterThan(2.4)
    expect(view.fieldOfView).toBe(40)
  })
})
