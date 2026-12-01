// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'

// The renderer says where its camera stands, in the plan's coordinates
// (SIGN-2054). three's own camera, vectors and orbit controls are used as
// they are — only the part that needs WebGL is replaced — so the numbers
// read here are the ones a real view would give.

vi.mock('three', async (original) => {
  const three = await original<typeof import('three')>()

  class WebGLRenderer {
    getPixelRatio(): number {
      return 1
    }
    setPixelRatio(): void {}
    setSize(): void {}
    render(): void {}
    dispose(): void {}
    forceContextLoss(): void {}
  }

  return { ...three, WebGLRenderer }
})

import { CAMERA_FOV, buildFloorPlan3d, cameraViewInPlan, fitCamera } from '../../src/floor-plan/floorPlan3d'
import { createFloorPlan3dRenderer } from '../../src/floor-plan/floorPlan3dRenderer'
import { floorPlan } from './support/floorPlanFixture'

const start = () => {
  const canvas = document.createElement('canvas')
  const renderer = createFloorPlan3dRenderer(canvas)
  const scene = buildFloorPlan3d(floorPlan())

  renderer.resize(1600, 900)
  renderer.setScene(scene, '#ffffff')

  return { renderer, scene }
}

describe('floorPlan3dRenderer: camera (SIGN-2054)', () => {
  it('the opening view is the fitted camera, in the plan\'s coordinates', () => {
    const { renderer, scene } = start()
    const expected = cameraViewInPlan(fitCamera(scene.bounds!, 1600 / 900), CAMERA_FOV)
    const view = renderer.camera()

    for (const part of ['position', 'target'] as const) {
      expect(view[part].x).toBeCloseTo(expected[part].x, 6)
      expect(view[part].y).toBeCloseTo(expected[part].y, 6)
      expect(view[part].height).toBeCloseTo(expected[part].height, 6)
    }

    expect(view.fieldOfView).toBe(40)
    renderer.dispose()
  })

  it('turned to straight above, the camera stands over the plan point it looks at', () => {
    const { renderer } = start()

    // As far up as the view goes: 0.05 radians from the plumb line.
    renderer.orbit(0, -Math.PI)

    const view = renderer.camera()
    const reach = Math.hypot(view.position.x - view.target.x, view.position.y - view.target.y, view.position.height - view.target.height)

    expect(view.position.height).toBeGreaterThan(view.target.height)
    expect(Math.hypot(view.position.x - view.target.x, view.position.y - view.target.y)).toBeCloseTo(reach * Math.sin(0.05), 6)
    // The point it looks at has not moved: the middle of the plan (x 0–6, y 0–4.2).
    expect(view.target.x).toBeCloseTo(3, 1)
    expect(view.target.y).toBeCloseTo(2.1, 1)
    renderer.dispose()
  })

  it('follows the person: turning moves the position around the same target, zooming moves it nearer', () => {
    const { renderer } = start()
    const before = renderer.camera()

    renderer.orbit(Math.PI / 2, 0)

    const turned = renderer.camera()

    expect(turned.target).toEqual(before.target)
    expect(turned.position.height).toBeCloseTo(before.position.height, 6)
    expect(turned.position.x).not.toBeCloseTo(before.position.x, 2)

    renderer.zoom(0.5)

    const near = renderer.camera()
    const distance = (view: typeof near): number =>
      Math.hypot(view.position.x - view.target.x, view.position.y - view.target.y, view.position.height - view.target.height)

    expect(distance(near)).toBeCloseTo(distance(turned) / 2, 6)
    renderer.dispose()
  })
})
