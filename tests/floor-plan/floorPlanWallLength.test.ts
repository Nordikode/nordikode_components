import { describe, expect, it } from 'vitest'
import type { FloorPlanDocument, FloorPlanPoint, FloorPlanRoom, FloorPlanWall } from '../../src/floor-plan/model'
import { toFloorPlanRoomInput } from '../../src/floor-plan/model'
import {
  PLAN_MAX_ROOMS,
  ROOM_MAX_OBJECTS,
  ROOM_MAX_OPENINGS,
  ROOM_MAX_OUTLINE_POINTS,
  ROOM_MAX_WALLS,
  roomsOverlap,
  setWallLength,
  setWallLengthInPlan,
} from '../../src/floor-plan/floorPlanEditing'
import { bathroom, floorPlan, kitchen } from './support/floorPlanFixture'

// A new length for a wall (SIGN-2048). Before, only the corner the wall ends
// in was moved: the wall next to it was turned (slanted), and the corner
// could land inside the neighbouring room. Now the wall next to the end is
// PUSHED, parallel to itself — every wall keeps its direction — and in a plan
// with several rooms a wall between two rooms is one wall: the neighbour
// follows, or the length is turned down when a room would end up on another.

/**
 * A bedroom and a bathroom side by side, sharing the wall at x = 4 — the plan
 * the defect was seen on (the bathroom's wall 2.60 m → 3.00 m).
 *
 *   (0,0)            (4,0)        (6.6,0)
 *     ┌───────────────┬────────────┐
 *     │    Soverom    │    Bad     │
 *     └───────────────┴────────────┘ y = 3.2
 */
const measurements = { floorArea: null, wallArea: null, wallAreaGross: null, ceilingArea: null, perimeter: null, ceilingHeight: null, ceilingHeightMin: null, volume: null }

const wallOf = (id: string, start: FloorPlanPoint, end: FloorPlanPoint): FloorPlanWall => ({ id, start, end, height: 2.4, profile: null, color: null })

const rectangle = (id: string, name: string, x0: number, y0: number, x1: number, y1: number, extra: Partial<FloorPlanRoom> = {}): FloorPlanRoom => ({
  id,
  name,
  category: null,
  floorColor: null,
  wallColor: null,
  ceilingColor: null,
  outline: [
    { x: x0, y: y0 },
    { x: x1, y: y0 },
    { x: x1, y: y1 },
    { x: x0, y: y1 },
  ],
  walls: [
    wallOf(`${id}-n`, { x: x0, y: y0 }, { x: x1, y: y0 }),
    wallOf(`${id}-e`, { x: x1, y: y0 }, { x: x1, y: y1 }),
    wallOf(`${id}-s`, { x: x1, y: y1 }, { x: x0, y: y1 }),
    wallOf(`${id}-w`, { x: x0, y: y1 }, { x: x0, y: y0 }),
  ],
  openings: [],
  objects: [],
  measurements,
  ...extra,
})

const twoRooms = (): FloorPlanDocument => ({
  rooms: [
    rectangle('sov', 'Soverom', 0, 0, 4, 3.2, {
      openings: [{ id: 'sov-door', kind: 'door', start: { x: 1, y: 0 }, end: { x: 1.8, y: 0 }, height: 2, sill: 0, hinge: null, swing: null }],
      objects: [{ id: 'wardrobe', category: 'storage', center: { x: 3.7, y: 1.6 }, width: 0.6, depth: 1.2, rotation: 0, height: null, variant: null, elevation: null }],
    }),
    rectangle('bad', 'Bad', 4, 0, 6.6, 3.2, {
      openings: [{ id: 'bad-window', kind: 'window', start: { x: 5, y: 0 }, end: { x: 6, y: 0 }, height: 1, sill: 1, hinge: null, swing: null }],
    }),
  ],
})

const room = (plan: FloorPlanDocument, id: string): FloorPlanRoom => plan.rooms.find((candidate) => candidate.id === id)!
const wall = (target: FloorPlanRoom, id: string): FloorPlanWall => target.walls.find((candidate) => candidate.id === id)!
const lengthOf = (target: Pick<FloorPlanWall, 'start' | 'end'>): number => Math.hypot(target.end.x - target.start.x, target.end.y - target.start.y)

/** The direction of a wall, as a unit vector rounded to what a centimetre grid can hold. */
const directionOf = (target: Pick<FloorPlanWall, 'start' | 'end'>): { x: number; y: number } => ({
  x: Math.round(((target.end.x - target.start.x) / lengthOf(target)) * 1000) / 1000 + 0,
  y: Math.round(((target.end.y - target.start.y) / lengthOf(target)) * 1000) / 1000 + 0,
})

const directions = (target: FloorPlanRoom): Record<string, { x: number; y: number }> => Object.fromEntries(target.walls.map((candidate) => [candidate.id, directionOf(candidate)]))

/** Every corner of the outline has a wall end in it, and every wall end stands in a corner: the walls still follow the floor. */
const wallsFollowOutline = (target: FloorPlanRoom): boolean =>
  target.walls.every((candidate) => [candidate.start, candidate.end].every((tip) => target.outline.some((corner) => corner.x === tip.x && corner.y === tip.y)))

/**
 * What the server checks before it stores a room (`FloorPlanRooms::errors` in
 * the PHP package `nordikode/floor-plan`), for the parts a wall length can
 * touch: the counts, real numbers inside ±1000, lengths that are not negative.
 */
const storable = (plan: FloorPlanDocument): boolean => {
  const number = (value: unknown, min: number, max: number): boolean => typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
  const point = (value: FloorPlanPoint): boolean => number(value.x, -1000, 1000) && number(value.y, -1000, 1000)

  return (
    plan.rooms.length >= 1 &&
    plan.rooms.length <= PLAN_MAX_ROOMS &&
    plan.rooms.map(toFloorPlanRoomInput).every(
      (input) =>
        input.outline.length >= 3 &&
        input.outline.length <= ROOM_MAX_OUTLINE_POINTS &&
        input.outline.every(point) &&
        input.walls.length <= ROOM_MAX_WALLS &&
        input.walls.every((candidate) => point(candidate.start) && point(candidate.end)) &&
        input.openings.length <= ROOM_MAX_OPENINGS &&
        input.openings.every((candidate) => point(candidate.start) && point(candidate.end)) &&
        input.objects.length <= ROOM_MAX_OBJECTS &&
        input.objects.every((candidate) => point(candidate.center) && number(candidate.width, 0, 1000) && number(candidate.depth, 0, 1000)),
    )
  )
}

describe('setWallLength: the wall next to the end is pushed, never turned (SIGN-2048)', () => {
  it('a rectangle stays a rectangle: the wall at the end moves with both its corners, and the wall beyond gets as much longer', () => {
    const longer = setWallLength(bathroom(), 'bad-n', 3)

    expect(longer.outline).toEqual([
      { x: 0, y: 0 },
      { x: 3, y: 0 },
      { x: 3, y: 2.6 },
      { x: 0, y: 2.6 },
    ])
    expect(wall(longer, 'bad-n')).toMatchObject({ start: { x: 0, y: 0 }, end: { x: 3, y: 0 } })
    // The east wall is moved as it is — before, only its start moved and it was slanted.
    expect(wall(longer, 'bad-e')).toMatchObject({ start: { x: 3, y: 0 }, end: { x: 3, y: 2.6 } })
    expect(wall(longer, 'bad-s')).toMatchObject({ start: { x: 3, y: 2.6 }, end: { x: 0, y: 2.6 } })
    expect(wall(longer, 'bad-w')).toEqual(wall(bathroom(), 'bad-w'))
    expect(directions(longer)).toEqual(directions(bathroom()))
    expect(wallsFollowOutline(longer)).toBe(true)
  })

  it('a wall that runs the other way pushes the wall at ITS end', () => {
    // The south wall goes from (2.4, 2.6) to (0, 2.6): its end is the west side.
    const shorter = setWallLength(bathroom(), 'bad-s', 2)

    expect(shorter.outline).toEqual([
      { x: 0.4, y: 0 },
      { x: 2.4, y: 0 },
      { x: 2.4, y: 2.6 },
      { x: 0.4, y: 2.6 },
    ])
    expect(wall(shorter, 'bad-w')).toMatchObject({ start: { x: 0.4, y: 2.6 }, end: { x: 0.4, y: 0 } })
    expect(wall(shorter, 'bad-n')).toMatchObject({ start: { x: 0.4, y: 0 }, end: { x: 2.4, y: 0 } })
    expect(directions(shorter)).toEqual(directions(bathroom()))
  })

  it('openings stay in their place on a wall that only got longer, and follow a wall that was moved', () => {
    const longer = setWallLength(bathroom(), 'bad-n', 3)
    const door = longer.openings.find((candidate) => candidate.id === 'bad-door')!

    // The door is in the south wall, whose START moved from x = 2.4 to x = 3: the door stands where it stood.
    expect(door.start).toEqual({ x: 0.8, y: 2.6 })
    expect(door.end).toEqual({ x: 1.6, y: 2.6 })

    // The window is in the west wall, which is moved 0.4 m when the south wall is shortened: it goes with its wall.
    const shorter = setWallLength(bathroom(), 'bad-s', 2)
    const window = shorter.openings.find((candidate) => candidate.id === 'bad-window')!

    expect(window.start).toEqual({ x: 0.4, y: 0.8 })
    expect(window.end).toEqual({ x: 0.4, y: 1.6 })
  })

  it('furniture the pushed wall would run over is moved in front of it; the rest stays', () => {
    // The toilet stands at x = 2 with its cistern towards the east wall (0.3 m to each side of its centre along x).
    const shorter = setWallLength(bathroom(), 'bad-n', 2.1)
    const toilet = shorter.objects.find((candidate) => candidate.id === 'object-toilet')!
    const sink = shorter.objects.find((candidate) => candidate.id === 'object-sink')!

    expect(toilet.center).toEqual({ x: 1.8, y: 0.5 })
    expect(sink.center).toEqual({ x: 0.9, y: 0.3 })
  })

  it('in a room with a corner cut out, the wall beyond slides along its own line', () => {
    //   (0,0)──────────(4,0)
    //     │              │
    //     │       (2,2)──(4,2)
    //     │        │
    //   (0,4)────(2,4)
    const angled: FloorPlanRoom = {
      ...rectangle('l', 'Vinkelrom', 0, 0, 4, 4),
      outline: [
        { x: 0, y: 0 },
        { x: 4, y: 0 },
        { x: 4, y: 2 },
        { x: 2, y: 2 },
        { x: 2, y: 4 },
        { x: 0, y: 4 },
      ],
      walls: [
        wallOf('a', { x: 0, y: 0 }, { x: 4, y: 0 }),
        wallOf('b', { x: 4, y: 0 }, { x: 4, y: 2 }),
        wallOf('c', { x: 4, y: 2 }, { x: 2, y: 2 }),
        wallOf('d', { x: 2, y: 2 }, { x: 2, y: 4 }),
        wallOf('e', { x: 2, y: 4 }, { x: 0, y: 4 }),
        wallOf('f', { x: 0, y: 4 }, { x: 0, y: 0 }),
      ],
    }
    const longer = setWallLength(angled, 'a', 5)

    expect(longer.outline).toEqual([
      { x: 0, y: 0 },
      { x: 5, y: 0 },
      { x: 5, y: 2 },
      { x: 2, y: 2 },
      { x: 2, y: 4 },
      { x: 0, y: 4 },
    ])
    expect(directions(longer)).toEqual(directions(angled))
    expect(lengthOf(wall(longer, 'c'))).toBeCloseTo(3, 9)

    // 1.5 m would put the wall at the end on the far side of the cut-out: wall «c» would be turned around.
    expect(setWallLength(angled, 'a', 1.5)).toBe(angled)
    // Just short of it is fine: «c» is 0.1 m, the shortest a wall can be.
    expect(lengthOf(wall(setWallLength(angled, 'a', 2.1), 'c'))).toBeCloseTo(0.1, 9)
  })

  it('a slanted wall at the end keeps its slant: its far corner slides along the wall beyond', () => {
    // A room whose east side leans: (4,0) → (5,3).
    const leaning: FloorPlanRoom = {
      ...rectangle('s', 'Skrått', 0, 0, 4, 3),
      outline: [
        { x: 0, y: 0 },
        { x: 4, y: 0 },
        { x: 5, y: 3 },
        { x: 0, y: 3 },
      ],
      walls: [
        wallOf('n', { x: 0, y: 0 }, { x: 4, y: 0 }),
        wallOf('e', { x: 4, y: 0 }, { x: 5, y: 3 }),
        wallOf('s', { x: 5, y: 3 }, { x: 0, y: 3 }),
        wallOf('w', { x: 0, y: 3 }, { x: 0, y: 0 }),
      ],
    }
    const longer = setWallLength(leaning, 'n', 4.5)

    expect(longer.outline[1]).toEqual({ x: 4.5, y: 0 })
    expect(longer.outline[2]).toEqual({ x: 5.5, y: 3 })
    expect(directions(longer)).toEqual(directions(leaning))
  })

  it('a wall that continues another in the same line takes the difference from it', () => {
    // The north side in two pieces that meet at x = 1 — a place that is not a corner of the outline.
    const pieces: FloorPlanRoom = {
      ...bathroom(),
      walls: [wallOf('n1', { x: 0, y: 0 }, { x: 1, y: 0 }), wallOf('n2', { x: 1, y: 0 }, { x: 2.4, y: 0 }), ...bathroom().walls.slice(1)],
    }
    const longer = setWallLength(pieces, 'n1', 1.5)

    expect(wall(longer, 'n1')).toMatchObject({ start: { x: 0, y: 0 }, end: { x: 1.5, y: 0 } })
    expect(wall(longer, 'n2')).toMatchObject({ start: { x: 1.5, y: 0 }, end: { x: 2.4, y: 0 } })
    expect(longer.outline).toEqual(bathroom().outline)
  })
})

describe('setWallLengthInPlan: a wall between two rooms is one wall (SIGN-2048)', () => {
  it('2.60 m → 3.00 m: the wall towards the neighbour is moved, the neighbour follows, and nothing is slanted or on top of anything', () => {
    const before = twoRooms()
    // The bathroom's south wall goes from (6.6, 3.2) to (4, 3.2): 2.60 m, ending at the wall the two rooms share.
    expect(lengthOf(wall(room(before, 'bad'), 'bad-s'))).toBeCloseTo(2.6, 9)

    const { plan, outcome } = setWallLengthInPlan(before, 'bad', 'bad-s', 3)
    const bath = room(plan, 'bad')
    const bedroom = room(plan, 'sov')

    expect(outcome).toBe('resized')
    expect(lengthOf(wall(bath, 'bad-s'))).toBeCloseTo(3, 9)
    expect(bath.outline).toEqual([
      { x: 3.6, y: 0 },
      { x: 6.6, y: 0 },
      { x: 6.6, y: 3.2 },
      { x: 3.6, y: 3.2 },
    ])
    // The shared wall is still upright in both rooms, at the same place.
    expect(wall(bath, 'bad-w')).toMatchObject({ start: { x: 3.6, y: 3.2 }, end: { x: 3.6, y: 0 } })
    expect(wall(bedroom, 'sov-e')).toMatchObject({ start: { x: 3.6, y: 0 }, end: { x: 3.6, y: 3.2 } })
    expect(bedroom.outline).toEqual([
      { x: 0, y: 0 },
      { x: 3.6, y: 0 },
      { x: 3.6, y: 3.2 },
      { x: 0, y: 3.2 },
    ])

    for (const id of ['bad', 'sov']) {
      expect(directions(room(plan, id)), id).toEqual(directions(room(before, id)))
      expect(wallsFollowOutline(room(plan, id)), id).toBe(true)
    }

    expect(roomsOverlap(bath, bedroom)).toBe(false)
    expect(storable(plan)).toBe(true)
    // What was given is not touched.
    expect(before).toEqual(twoRooms())
  })

  it('what stands in the neighbour is kept in the neighbour: the door stays in its place, the wardrobe is moved in front of the wall', () => {
    const { plan } = setWallLengthInPlan(twoRooms(), 'bad', 'bad-s', 3)
    const bedroom = room(plan, 'sov')

    expect(bedroom.openings[0]).toMatchObject({ start: { x: 1, y: 0 }, end: { x: 1.8, y: 0 } })
    // The wardrobe reached x = 4.0; the wall now stands at x = 3.6.
    expect(bedroom.objects[0].center).toEqual({ x: 3.3, y: 1.6 })
    // The window in the bathroom's north wall stands where it stood, though the wall's end moved.
    expect(room(plan, 'bad').openings[0]).toMatchObject({ start: { x: 5, y: 0 }, end: { x: 6, y: 0 } })
  })

  it('a shorter wall takes the neighbour with it the other way: the rooms still meet along the wall', () => {
    const { plan, outcome } = setWallLengthInPlan(twoRooms(), 'bad', 'bad-s', 2)

    expect(outcome).toBe('resized')
    expect(room(plan, 'bad').outline[0]).toEqual({ x: 4.6, y: 0 })
    expect(room(plan, 'sov').outline[1]).toEqual({ x: 4.6, y: 0 })
    expect(roomsOverlap(room(plan, 'bad'), room(plan, 'sov'))).toBe(false)
  })

  it('a wall along two rooms takes both with it', () => {
    // The hall's west wall goes from (0, 4.2) up to (0, 2.6): longer pushes the hall's north side up, under bathroom and kitchen.
    const { plan, outcome } = setWallLengthInPlan(floorPlan(), 'room-gang', 'gang-w', 2)

    expect(outcome).toBe('resized')
    expect(room(plan, 'room-gang').outline.slice(0, 2)).toEqual([
      { x: 0, y: 2.2 },
      { x: 6, y: 2.2 },
    ])
    expect(room(plan, 'room-bad').outline.slice(2)).toEqual([
      { x: 2.4, y: 2.2 },
      { x: 0, y: 2.2 },
    ])
    expect(room(plan, 'room-kjokken').outline.slice(2)).toEqual([
      { x: 6, y: 2.2 },
      { x: 2.4, y: 2.2 },
    ])
    // The doors between the hall and the two rooms went with the wall.
    expect(room(plan, 'room-bad').openings.find((candidate) => candidate.id === 'bad-door')).toMatchObject({ start: { x: 0.8, y: 2.2 }, end: { x: 1.6, y: 2.2 } })
    expect(room(plan, 'room-kjokken').openings.find((candidate) => candidate.id === 'kjokken-door')).toMatchObject({ start: { x: 3.4, y: 2.2 }, end: { x: 4.3, y: 2.2 } })

    for (const [index, first] of plan.rooms.entries()) {
      for (const second of plan.rooms.slice(index + 1)) {
        expect(roomsOverlap(first, second), `${first.id} / ${second.id}`).toBe(false)
      }
    }

    expect(storable(plan)).toBe(true)
  })

  it('is turned down when the room would grow into a neighbour that cannot follow — the plan is the same', () => {
    const before = floorPlan()
    // The bathroom's east wall goes down to the hall. The hall's north side also runs under the kitchen, so it cannot follow.
    const longer = setWallLengthInPlan(before, 'room-bad', 'bad-e', 3)

    expect(longer.outcome).toBe('overlap')
    expect(longer.plan).toBe(before)

    // Away from the hall there is nothing in the way: the bathroom gets shorter and the hall stays.
    const shorter = setWallLengthInPlan(before, 'room-bad', 'bad-e', 2)

    expect(shorter.outcome).toBe('resized')
    expect(room(shorter.plan, 'room-bad').outline[2]).toEqual({ x: 2.4, y: 2 })
    expect(room(shorter.plan, 'room-gang')).toBe(room(before, 'room-gang'))
  })

  it('a neighbour whose side runs on past the wall — with a corner of its outline on the way — cannot follow either', () => {
    // The bedroom's east side is in two edges that meet at (4, 1.6), and only the upper one faces the small bathroom.
    const bedroom = rectangle('sov', 'Soverom', 0, 0, 4, 3.2)
    const before: FloorPlanDocument = {
      rooms: [
        { ...bedroom, outline: [bedroom.outline[0], bedroom.outline[1], { x: 4, y: 1.6 }, bedroom.outline[2], bedroom.outline[3]] },
        rectangle('bad', 'Bad', 4, 0, 6.6, 1.6),
      ],
    }

    // Pushing the whole side would move the wall below the bathroom too: the length is turned down instead.
    expect(setWallLengthInPlan(before, 'bad', 'bad-s', 3)).toEqual({ plan: before, outcome: 'overlap' })
    // The other way nothing is in the way, and the bedroom is left as it is.
    const shorter = setWallLengthInPlan(before, 'bad', 'bad-s', 2)

    expect(shorter.outcome).toBe('resized')
    expect(room(shorter.plan, 'sov')).toBe(room(before, 'sov'))
  })

  it('is turned down when the neighbour would have no floor left', () => {
    const before = floorPlan()
    // The kitchen is 3.6 m wide: a bathroom wall of 200 m cannot be had.
    const result = setWallLengthInPlan(before, 'room-bad', 'bad-n', 5000)

    expect(result.outcome).toBe('overlap')
    expect(result.plan).toBe(before)

    // Alone in a plan, the same room takes the length (held inside 0.1–200 m).
    const alone = setWallLengthInPlan({ rooms: [bathroom()] }, 'room-bad', 'bad-n', 5000)

    expect(alone.outcome).toBe('resized')
    expect(lengthOf(wall(alone.plan.rooms[0], 'bad-n'))).toBeCloseTo(200, 9)
  })

  it('says when the room\'s own shape does not allow the length, and when there was nothing to change', () => {
    const narrow: FloorPlanDocument = {
      rooms: [
        {
          ...rectangle('l', 'Vinkelrom', 0, 0, 4, 4),
          outline: [
            { x: 0, y: 0 },
            { x: 4, y: 0 },
            { x: 4, y: 2 },
            { x: 2, y: 2 },
            { x: 2, y: 4 },
            { x: 0, y: 4 },
          ],
          walls: [wallOf('a', { x: 0, y: 0 }, { x: 4, y: 0 }), wallOf('b', { x: 4, y: 0 }, { x: 4, y: 2 }), wallOf('c', { x: 4, y: 2 }, { x: 2, y: 2 })],
        },
      ],
    }

    expect(setWallLengthInPlan(narrow, 'l', 'a', 1.5)).toEqual({ plan: narrow, outcome: 'shape' })
    expect(setWallLengthInPlan(narrow, 'l', 'a', 4).outcome).toBe('unchanged')
    expect(setWallLengthInPlan(narrow, 'l', 'a', Number.NaN).outcome).toBe('unchanged')
    expect(setWallLengthInPlan(narrow, 'l', 'finnes-ikke', 3).outcome).toBe('unchanged')
    expect(setWallLengthInPlan(narrow, 'finnes-ikke', 'a', 3).outcome).toBe('unchanged')
    expect(setWallLengthInPlan(narrow, 'l', 'a', 4).plan).toBe(narrow)
  })

  it('rooms that already lie on each other are not held against the one who changes a wall', () => {
    // The kitchen was drawn 0.5 m into the bathroom. A wall length somewhere else is still a change that can be made.
    const overlapping = floorPlan({ rooms: [bathroom(), { ...kitchen(), outline: kitchen().outline.map((point) => (point.x === 2.4 ? { ...point, x: 1.9 } : point)) }] })

    expect(roomsOverlap(overlapping.rooms[0], overlapping.rooms[1])).toBe(true)
    expect(setWallLengthInPlan(overlapping, 'room-kjokken', 'kjokken-n', 4).outcome).toBe('resized')
  })
})

describe('roomsOverlap (SIGN-2048)', () => {
  it('rooms that meet along a wall do not lie on each other; rooms that reach into each other do', () => {
    const left = rectangle('a', 'A', 0, 0, 4, 3)

    expect(roomsOverlap(left, rectangle('b', 'B', 4, 0, 7, 3))).toBe(false)
    expect(roomsOverlap(left, rectangle('b', 'B', 4.2, 0, 7, 3))).toBe(false)
    // A centimetre or two is what a scan gives.
    expect(roomsOverlap(left, rectangle('b', 'B', 3.99, 0, 7, 3))).toBe(false)
    expect(roomsOverlap(left, rectangle('b', 'B', 3.6, 0, 7, 3))).toBe(true)
    // One corner inside the other, one room inside the other, the same room twice, and a cross where no corner is inside.
    expect(roomsOverlap(left, rectangle('b', 'B', 3, 2, 7, 6))).toBe(true)
    expect(roomsOverlap(left, rectangle('b', 'B', 1, 1, 2, 2))).toBe(true)
    expect(roomsOverlap(left, rectangle('b', 'B', 0, 0, 4, 3))).toBe(true)
    expect(roomsOverlap(left, rectangle('b', 'B', 1, -1, 2, 5))).toBe(true)
  })
})
