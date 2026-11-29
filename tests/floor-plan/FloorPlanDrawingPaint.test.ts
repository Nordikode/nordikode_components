// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import FloorPlanDrawing from '../../src/floor-plan/FloorPlanDrawing.vue'
import { floorPlanNames } from '../../src/floor-plan/floorPlanNames'
import type { FloorPlanDocument, FloorPlanObject, FloorPlanRoom } from '../../src/floor-plan/model'
import { sketchElementKey } from '../../src/floor-plan/sketchMarks'
import { bathroom, floorPlan, kitchen } from './support/floorPlanFixture'
import { flush, mountWithApp } from './support/mount'

// What a person chose is SEEN in the drawing (SIGN-2048). A wall colour used
// to be the wall line alone — four pixels, and under the neighbour's line on
// a shared wall — so it read as «not shown». It is now also a band along the
// wall's inner face. A room's label is moved off the furniture, and a picture
// larger than a screen can ask for larger texts and lines.

const mount = async (plan: FloorPlanDocument = floorPlan(), props: Record<string, unknown> = {}) => {
  const mounted = mountWithApp(FloorPlanDrawing, { plan, label: 'Plantegning', locale: 'no', ...props })
  await flush()

  return { ...mounted, svg: mounted.el.querySelector<SVGSVGElement>('svg')! }
}

const numbers = (text: string | null | undefined): number[] => (text ?? '').match(/-?\d+(\.\d+)?/g)?.map(Number) ?? []

/** Where the plan stands in the picture: the offset, and how many pixels a metre is. */
const placement = (svg: SVGSVGElement): { x: number; y: number; scale: number } => {
  const [x, y, scale] = numbers(svg.querySelector('.fp-plan')?.getAttribute('transform'))

  return { x, y, scale }
}

const line = (element: Element | null | undefined): { x1: number; y1: number; x2: number; y2: number; width: number } => ({
  x1: Number(element?.getAttribute('x1')),
  y1: Number(element?.getAttribute('y1')),
  x2: Number(element?.getAttribute('x2')),
  y2: Number(element?.getAttribute('y2')),
  width: Number(element?.getAttribute('stroke-width')),
})

const band = (svg: SVGSVGElement, wallId: string): SVGElement | null => svg.querySelector<SVGElement>(`line.fp-wall-paint[data-wall-paint="${wallId}"]`)

const painted = (room: FloorPlanRoom, wallId: string, color: string): FloorPlanRoom => ({
  ...room,
  walls: room.walls.map((wall) => (wall.id === wallId ? { ...wall, color } : wall)),
})

const object = (id: string, category: string, x: number, y: number, width: number, depth: number): FloorPlanObject => ({
  id,
  category,
  center: { x, y },
  width,
  depth,
  rotation: 0,
  height: null,
  variant: null,
  elevation: null,
})

describe('FloorPlanDrawing: a wall colour is seen in 2D (SIGN-2048)', () => {
  it('a plan without wall colours is drawn as before: no band, and no second mask', async () => {
    const { svg, unmount } = await mount()

    expect(svg.querySelector('.fp-wall-paints')).toBeNull()
    expect(svg.querySelectorAll('line.fp-wall-paint')).toHaveLength(0)
    expect(svg.querySelectorAll('mask')).toHaveLength(1)
    expect(svg.getAttribute('style')).toBeNull()
    unmount()
  })

  it('a painted wall gets a band of its colour along its inner face, from one neighbouring wall to the other', async () => {
    const { svg, unmount } = await mount({ rooms: [painted(bathroom(), 'bad-n', '#9fb1c1'), kitchen()] })
    const { scale } = placement(svg)
    const paint = band(svg, 'bad-n')
    const at = line(paint)

    expect(svg.querySelectorAll('line.fp-wall-paint')).toHaveLength(1)
    expect(paint?.style.stroke).toBe('#9fb1c1')
    // The north wall lies on y = 0 with the room below it: the band is inside the room, right against the wall (4 px) —
    // 5 px wide, so its middle is 4.5 px in.
    expect(at.y1).toBe(at.y2)
    expect(at.y1 * scale).toBeCloseTo(4.5, 1)
    expect(at.width * scale).toBeCloseTo(5, 1)
    // It runs from the west wall's inner face to the east wall's.
    expect(at.x1 * scale).toBeCloseTo(2, 1)
    expect((2.4 - at.x2) * scale).toBeCloseTo(2, 1)
    // The wall line itself keeps the colour, as before.
    expect(svg.querySelector<SVGElement>('line.fp-wall[data-wall-id="bad-n"]')?.style.stroke).toBe('#9fb1c1')
    unmount()
  })

  it('the band has a thin edge in ink under it, so a light colour shows on a light floor — in the ink that reads on a chosen floor colour', async () => {
    const light = await mount({ rooms: [painted(bathroom(), 'bad-n', '#f4f1ea')] })
    const edge = light.svg.querySelector<SVGElement>('line.fp-wall-paint-edge')
    const { scale } = placement(light.svg)

    expect(light.svg.querySelectorAll('line.fp-wall-paint-edge')).toHaveLength(1)
    expect(line(edge).width * scale).toBeCloseTo(7, 1)
    expect(line(edge).y1).toBe(line(band(light.svg, 'bad-n')).y1)
    // The theme's ink: nothing is set on the line.
    expect(edge?.getAttribute('style')).toBeNull()
    // The edge is drawn first, the colour on top of it.
    expect(edge?.compareDocumentPosition(band(light.svg, 'bad-n')!) ?? 0).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    light.unmount()

    const dark = await mount({ rooms: [painted(bathroom({ floorColor: '#4a4f54' }), 'bad-n', '#f4f1ea')] })

    expect(dark.svg.querySelector<SVGElement>('line.fp-wall-paint-edge')?.style.stroke).toBe('rgb(255 255 255)')
    dark.unmount()
  })

  it('the room\'s wall colour is a band on every wall, each on the side of its own floor', async () => {
    const { svg, unmount } = await mount({ rooms: [bathroom({ wallColor: '#a9b8a0' }), kitchen()] })

    expect(svg.querySelectorAll('line.fp-wall-paint')).toHaveLength(4)
    expect([...svg.querySelectorAll<SVGElement>('line.fp-wall-paint')].every((paint) => paint.style.stroke === '#a9b8a0')).toBe(true)
    // North: below y = 0. East: left of x = 2.4. South: above y = 2.6. West: right of x = 0.
    expect(line(band(svg, 'bad-n')).y1).toBeGreaterThan(0)
    expect(line(band(svg, 'bad-e')).x1).toBeLessThan(2.4)
    expect(line(band(svg, 'bad-s')).y1).toBeLessThan(2.6)
    expect(line(band(svg, 'bad-w')).x1).toBeGreaterThan(0)
    // A wall's own colour wins over the room's.
    unmount()

    const own = await mount({ rooms: [painted(bathroom({ wallColor: '#a9b8a0' }), 'bad-e', '#7a5234')] })

    expect(band(own.svg, 'bad-e')?.style.stroke).toBe('#7a5234')
    expect(band(own.svg, 'bad-n')?.style.stroke).toBe('#a9b8a0')
    own.unmount()
  })

  it('on a wall two rooms share, the colour stays on the painted room\'s side — the neighbour\'s wall line does not cover it', async () => {
    // The bathroom's east wall is the kitchen's west wall. The kitchen is drawn last, so its (unpainted) line lies on top.
    const { svg, unmount } = await mount({ rooms: [painted(bathroom(), 'bad-e', '#9fb1c1'), kitchen()] })
    const { scale } = placement(svg)
    const at = line(band(svg, 'bad-e'))
    const neighbour = line(svg.querySelector('line.fp-wall[data-wall-id="kjokken-w"]'))

    // The band's nearest edge is where the neighbour's wall line ends: nothing of it is covered.
    expect((2.4 - at.x1) * scale - (at.width * scale) / 2).toBeCloseTo((neighbour.width * scale) / 2, 1)
    expect(svg.querySelectorAll('line.fp-wall-paint')).toHaveLength(1)
    unmount()
  })

  it('the inner face is where the room\'s floor is — also where the room goes around a corner and its middle is on the other side', async () => {
    //   (0,0)────────────────(6,0)
    //     │                    │
    //     │   (2,1)────(4,1)   │
    //     │     │        │     │
    //   (0,4)─(2,4)    (4,4)─(6,4)
    const around: FloorPlanRoom = {
      ...bathroom(),
      outline: [
        { x: 0, y: 0 },
        { x: 6, y: 0 },
        { x: 6, y: 4 },
        { x: 4, y: 4 },
        { x: 4, y: 1 },
        { x: 2, y: 1 },
        { x: 2, y: 4 },
        { x: 0, y: 4 },
      ],
      // The wall on the inside of the right leg: the floor is to the right of it, the room's label to the left.
      walls: [{ id: 'leg', start: { x: 4, y: 4 }, end: { x: 4, y: 1 }, height: 2.4, profile: null, color: '#c08a6e' }],
      openings: [],
      objects: [],
    }
    const { svg, unmount } = await mount({ rooms: [around] })

    expect(line(band(svg, 'leg')).x1).toBeGreaterThan(4)
    unmount()
  })

  it('the band lies on the floor, under the furniture and the walls, and is cut at doors and windows like the wall', async () => {
    const { svg, unmount } = await mount({ rooms: [bathroom({ wallColor: '#9fb1c1' })] })
    const group = svg.querySelector('.fp-wall-paints')!
    const [wallMask, paintMask] = [...svg.querySelectorAll('mask')]

    expect(group.compareDocumentPosition(svg.querySelector('g.fp-object')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(group.compareDocumentPosition(svg.querySelector('g.fp-walls')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(svg.querySelector('polygon.fp-floor')!.compareDocumentPosition(group) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    // One cut per opening (the door and the window), wide enough to reach past the band on both sides of the wall.
    expect(group.getAttribute('mask')).toBe(`url(#${paintMask.id})`)
    expect(paintMask.id).not.toBe(wallMask.id)
    expect(paintMask.querySelectorAll('line.fp-mask-cut')).toHaveLength(2)

    const { scale } = placement(svg)
    const cut = line(paintMask.querySelector('line.fp-mask-cut')).width * scale

    expect(cut).toBeGreaterThanOrEqual(4 + 5 * 2)
    expect(cut).toBeGreaterThan(line(wallMask.querySelector('line.fp-mask-cut')).width * scale)
    unmount()
  })

  it('the contour of a «changed» mark goes around the wall AND its band', async () => {
    const marks = { elements: { [sketchElementKey('wall', 'bad-n')]: 'changed', [sketchElementKey('wall', 'bad-e')]: 'changed' }, ghosts: [] }
    const { svg, unmount } = await mount({ rooms: [painted(bathroom(), 'bad-n', '#9fb1c1')] }, { marks })
    const { scale } = placement(svg)
    const contour = (wallId: string): { y: number; height: number } => {
      const rect = svg.querySelector(`rect[data-mark="${sketchElementKey('wall', wallId)}"]`)

      return { y: Number(rect?.getAttribute('y')) * scale, height: Number(rect?.getAttribute('height')) * scale }
    }

    // Unpainted: the wall (4 px) and 3.5 px of air on each side, as before.
    expect(contour('bad-e').height).toBeCloseTo(11, 1)
    // Painted: 5 px more, on the side the band is on. The north wall runs towards +x with the room below it (+y).
    expect(contour('bad-n').height).toBeCloseTo(16, 1)
    expect(contour('bad-n').y).toBeCloseTo(-5.5, 1)
    expect(contour('bad-n').y + contour('bad-n').height).toBeCloseTo(10.5, 1)
    unmount()
  })

  it('in the miniature the band is thin, like the walls', async () => {
    const { svg, unmount } = await mount({ rooms: [bathroom({ wallColor: '#9fb1c1' })] }, { compact: true })
    const { scale } = placement(svg)

    expect(svg.querySelectorAll('line.fp-wall-paint')).toHaveLength(4)
    expect(line(band(svg, 'bad-n')).width * scale).toBeCloseTo(1.5, 1)
    unmount()
  })
})

describe('FloorPlanDrawing: a ceiling colour is said in the room\'s label when it is asked for (SIGN-2048)', () => {
  it('is not drawn unless asked for: a plan seen from above shows no ceiling, and the drawing is the same with and without the colour (SIGN-1981)', async () => {
    const without = await mount({ rooms: [bathroom(), kitchen()] })
    const withColour = await mount({ rooms: [bathroom({ ceilingColor: '#e7dfcf' }), kitchen()] })
    /** The drawing without the id of its mask, which every drawing has its own of. */
    const drawn = (svg: SVGSVGElement): string => svg.innerHTML.replace(/floor-plan-openings-[\w:-]+/g, 'mask')

    expect(withColour.svg.querySelector('g.fp-room-ceiling')).toBeNull()
    expect(drawn(withColour.svg)).toBe(drawn(without.svg))
    without.unmount()
    withColour.unmount()
  })

  it('with `showCeilingColor`, a room with a ceiling colour gets one more line: the word in the user\'s language, and a patch of the colour', async () => {
    const { svg, unmount } = await mount({ rooms: [bathroom({ ceilingColor: '#e7dfcf' }), kitchen()] }, { showCeilingColor: true })
    const ceilings = [...svg.querySelectorAll('g.fp-room-ceiling')]
    const label = svg.querySelector('text.fp-room-label')!
    const word = ceilings[0].querySelector('text')!
    const patch = ceilings[0].querySelector<SVGElement>('rect')!

    // Only the bathroom has one.
    expect(ceilings.map((ceiling) => ceiling.getAttribute('data-room-ceiling'))).toEqual(['room-bad'])
    expect(word.textContent).toBe(floorPlanNames('no').ceiling)
    expect(patch.style.fill).toBe('#e7dfcf')
    // The line stands under the name and the area (16 px a line), the patch to the left of the word and level with it.
    expect(Number(word.getAttribute('y'))).toBeCloseTo(Number(label.getAttribute('y')) + 32, 1)
    expect(Number(patch.getAttribute('x')) + 10).toBeLessThan(Number(word.getAttribute('x')))
    expect(Number(patch.getAttribute('y')) + 5).toBeCloseTo(Number(word.getAttribute('y')), 1)
    unmount()

    const english = await mount({ rooms: [bathroom({ ceilingColor: '#e7dfcf' })] }, { locale: 'en', showCeilingColor: true })

    expect(english.svg.querySelector('g.fp-room-ceiling text')?.textContent).toBe(floorPlanNames('en').ceiling)
    english.unmount()
  })

  it('without a ceiling colour, in a room too low for one more line, and in the miniature, there is no such line', async () => {
    const none = await mount(floorPlan(), { showCeilingColor: true })

    expect(none.svg.querySelector('g.fp-room-ceiling')).toBeNull()
    none.unmount()

    // 0.45 m is about 43 px tall here: room for name and area (34 px), not for a third line (50 px).
    const low: FloorPlanRoom = {
      ...bathroom({ ceilingColor: '#e7dfcf' }),
      outline: [
        { x: 0, y: 0 },
        { x: 6, y: 0 },
        { x: 6, y: 0.45 },
        { x: 0, y: 0.45 },
      ],
      objects: [],
    }
    const lowRoom = await mount({ rooms: [low, { ...kitchen(), outline: kitchen().outline.map((point) => ({ ...point, y: point.y + 1 })) }] }, { showCeilingColor: true })

    expect(lowRoom.svg.querySelectorAll('text.fp-room-label').length).toBeGreaterThan(0)
    expect(lowRoom.svg.querySelector('g.fp-room-ceiling[data-room-ceiling="room-bad"]')).toBeNull()
    lowRoom.unmount()

    const compact = await mount({ rooms: [bathroom({ ceilingColor: '#e7dfcf' })] }, { compact: true, showCeilingColor: true })

    expect(compact.svg.querySelector('g.fp-room-ceiling')).toBeNull()
    compact.unmount()
  })
})

describe('FloorPlanDrawing: the room\'s label does not cover the furniture (SIGN-2048)', () => {
  /** A room 5 × 4 m, alone in the plan. */
  const livingRoom = (objects: FloorPlanObject[]): FloorPlanRoom => ({
    ...bathroom(),
    id: 'room-stue',
    name: 'Stue',
    outline: [
      { x: 0, y: 0 },
      { x: 5, y: 0 },
      { x: 5, y: 4 },
      { x: 0, y: 4 },
    ],
    walls: [],
    openings: [],
    objects,
    measurements: { ...bathroom().measurements, floorArea: 20 },
  })

  const labelAt = (svg: SVGSVGElement): { x: number; top: number; bottom: number; left: number; right: number } => {
    const label = svg.querySelector('text.fp-room-label')!
    const x = Number(label.getAttribute('x'))
    const y = Number(label.getAttribute('y'))
    // Two lines of 16 px, the first centred on `y`; «20,0 m²» is the widest line, about 7.2 px a character.
    const half = (Math.max('Stue'.length, '20,0 m²'.length) * 7.2) / 2

    return { x, top: y - 8, bottom: y + 24, left: x - half, right: x + half }
  }

  it('stands in the middle of the room when nothing is there — exactly where it stood before', async () => {
    const { svg, unmount } = await mount({ rooms: [livingRoom([object('sofa', 'sofa', 2.5, 3.5, 2, 0.9)])] })
    const { x, y, scale } = placement(svg)
    const label = svg.querySelector('text.fp-room-label')!

    expect(Number(label.getAttribute('x'))).toBeCloseTo(2.5 * scale + x, 1)
    // The first of the two lines stands half a line above the middle.
    expect(Number(label.getAttribute('y'))).toBeCloseTo(2 * scale + y - 8, 1)
    unmount()
  })

  it('is moved to the nearest free place when a table stands in the middle: on the floor, inside the walls, on nothing', async () => {
    const table = object('table', 'table', 2.5, 2, 1.6, 0.9)
    const sofa = object('sofa', 'sofa', 2.5, 3.5, 2, 0.9)
    const { svg, unmount } = await mount({ rooms: [livingRoom([table, sofa])] })
    const { x, y, scale } = placement(svg)
    const at = labelAt(svg)
    const box = (target: FloorPlanObject): { left: number; right: number; top: number; bottom: number } => ({
      left: (target.center.x - target.width / 2) * scale + x,
      right: (target.center.x + target.width / 2) * scale + x,
      top: (target.center.y - target.depth / 2) * scale + y,
      bottom: (target.center.y + target.depth / 2) * scale + y,
    })
    const covers = (target: FloorPlanObject): boolean => at.right > box(target).left && at.left < box(target).right && at.bottom > box(target).top && at.top < box(target).bottom

    expect(covers(table)).toBe(false)
    expect(covers(sofa)).toBe(false)
    // Inside the room, with air to the walls.
    expect(at.left).toBeGreaterThan(x + 4)
    expect(at.right).toBeLessThan(5 * scale + x - 4)
    expect(at.top).toBeGreaterThan(y + 4)
    expect(at.bottom).toBeLessThan(4 * scale + y - 4)
    // The nearest place is straight above the table: the label has not gone to a corner of the room.
    expect(at.x).toBeCloseTo(2.5 * scale + x, 1)
    expect(at.bottom).toBeLessThan(box(table).top)
    expect(box(table).top - at.bottom).toBeLessThan(16)
    unmount()
  })

  it('does not cover the floor a door swings over either', async () => {
    // The front door of the hall (2.6–3.5 m along the south wall) swings 0.9 m up into it, right where the middle is.
    const { svg, unmount } = await mount()
    const { x, y, scale } = placement(svg)
    const label = [...svg.querySelectorAll('text.fp-room-label')].find((candidate) => candidate.querySelector('.fp-room-name')?.textContent === 'Gang')!
    const at = { x: Number(label.getAttribute('x')), top: Number(label.getAttribute('y')) - 8, bottom: Number(label.getAttribute('y')) + 24 }
    const half = ('9,6 m²'.length * 7.2) / 2
    const swing = { left: 2.6 * scale + x, right: 3.5 * scale + x, top: (4.2 - 0.9) * scale + y, bottom: 4.2 * scale + y }

    expect(at.x + half > swing.left && at.x - half < swing.right && at.bottom > swing.top && at.top < swing.bottom).toBe(false)
    // Still in the hall (y from 2.6 to 4.2 m), and beside the door rather than in a corner.
    expect(at.top).toBeGreaterThan(2.6 * scale + y)
    expect(at.bottom).toBeLessThan(4.2 * scale + y)
    expect(Math.abs(at.x - (3 * scale + x))).toBeLessThan(1.2 * scale)
    unmount()
  })

  it('goes with the furniture: the same label is back in the middle when the table is moved away', async () => {
    const away = await mount({ rooms: [livingRoom([object('table', 'table', 0.9, 0.6, 1.6, 0.9)])] })
    const { y, scale } = placement(away.svg)

    expect(Number(away.svg.querySelector('text.fp-room-label')?.getAttribute('y'))).toBeCloseTo(2 * scale + y - 8, 1)
    away.unmount()
  })

  it('stays in the middle when the room has no free place for it — a label on a bed is better than none', async () => {
    const bedroom: FloorPlanRoom = { ...livingRoom([object('bed', 'bed', 1, 1.1, 1.8, 2)]), outline: [{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 2.2 }, { x: 0, y: 2.2 }] }
    const { svg, unmount } = await mount({ rooms: [bedroom, livingRoom([]), { ...kitchen(), outline: kitchen().outline.map((point) => ({ x: point.x + 4, y: point.y + 5 })) }] })
    const { x, y, scale } = placement(svg)
    const label = svg.querySelector('text.fp-room-label')!

    expect(Number(label.getAttribute('x'))).toBeCloseTo(1 * scale + x, 1)
    expect(Number(label.getAttribute('y'))).toBeCloseTo(1.1 * scale + y - 8, 1)
    unmount()
  })
})

describe('FloorPlanDrawing: magnification, for a picture larger than a screen (SIGN-2048)', () => {
  it('on a screen nothing is set: the drawing is the same as before', async () => {
    const { svg, unmount } = await mount()

    expect(svg.getAttribute('style')).toBeNull()
    expect(placement(svg).x).toBe(30)
    unmount()
  })

  it('draws texts, line widths and the air around the plan that many times larger', async () => {
    const screen = await mount(floorPlan(), { maxHeight: 2000 })
    const picture = await mount(floorPlan(), { maxHeight: 2000, magnification: 2 })
    const wallWidth = (svg: SVGSVGElement): number => line(svg.querySelector('line.fp-wall')).width * placement(svg).scale
    const firstMeasure = (svg: SVGSVGElement): { y: number; top: number } => ({ y: Number(svg.querySelector('text.fp-wall-label')?.getAttribute('y')), top: placement(svg).y })

    // The texts are sized by one variable (11, 12 and 10 px times it).
    expect(picture.svg.style.getPropertyValue('--fp-magnification')).toBe('2')
    // The air around the plan — where the measurements stand — is 60 px instead of 30.
    expect(placement(screen.svg).x).toBe(30)
    expect(placement(picture.svg).x).toBe(60)
    // A wall is 8 px instead of 4, and its measurement stands 26 px outside it instead of 13.
    expect(wallWidth(screen.svg)).toBeCloseTo(4, 1)
    expect(wallWidth(picture.svg)).toBeCloseTo(8, 1)
    expect(firstMeasure(screen.svg).top - firstMeasure(screen.svg).y).toBeCloseTo(13, 1)
    expect(firstMeasure(picture.svg).top - firstMeasure(picture.svg).y).toBeCloseTo(26, 1)
    // The lines of a room's label are 32 px apart instead of 16.
    expect(screen.svg.querySelector('tspan.fp-room-area')?.getAttribute('dy')).toBe('16')
    expect(picture.svg.querySelector('tspan.fp-room-area')?.getAttribute('dy')).toBe('32')
    // The same measurements are written: the picture has room for them at the larger size.
    expect(picture.svg.querySelectorAll('text.fp-wall-label')).toHaveLength(screen.svg.querySelectorAll('text.fp-wall-label').length)
    screen.unmount()
    picture.unmount()
  })

  it('what gets a measurement follows the magnified size: a wall too short for the larger text gets none', async () => {
    // The bathroom's north wall is 2.4 m; at about 34 px a metre it is drawn 81 px — room for 11 px text (46 px), not for 22 px (92 px).
    const screen = await mount(floorPlan(), { maxHeight: 200 })
    const picture = await mount(floorPlan(), { maxHeight: 260, magnification: 2 })

    expect(placement(screen.svg).scale).toBeCloseTo(placement(picture.svg).scale, 0)
    expect(screen.svg.querySelectorAll('text.fp-wall-label').length).toBeGreaterThan(picture.svg.querySelectorAll('text.fp-wall-label').length)
    screen.unmount()
    picture.unmount()
  })

  it('a magnification that is not a size is 1', async () => {
    for (const magnification of [0, -2, Number.NaN]) {
      const { svg, unmount } = await mount(floorPlan(), { magnification })

      expect(svg.getAttribute('style')).toBeNull()
      expect(placement(svg).x).toBe(30)
      unmount()
    }
  })
})
