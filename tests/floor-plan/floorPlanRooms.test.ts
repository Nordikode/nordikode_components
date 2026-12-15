import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { FloorPlanDocument, FloorPlanOpening, FloorPlanPoint, FloorPlanRoom, FloorPlanWall } from '../../src/floor-plan/model'
import { PLAN_MAX_ROOMS } from '../../src/floor-plan/floorPlanEditing'
import { polygonArea } from '../../src/floor-plan/floorPlanGeometry'
import { canDivideRoom, divideRoom, enclosedRoomCount, roomsWithin, tidyWalls, type DivideRoomOptions } from '../../src/floor-plan/floorPlanRooms'
import { wholeFloorPlan, wholeFloorRoom } from './support/wholeFloorScan'

// A room divided into the rooms its walls enclose (SIGN-2263). The same rule
// is written in Swift for the Sign app, and both are tried against the same
// two files, which lie byte for byte in both repos:
//
// - `support/wholeFloorScan.json` — a real scan of a whole floor, stored as
//   one room. `SCAN_SHA256` is its fingerprint; the same number stands in the
//   app's test.
// - `support/wholeFloorScanAnswers.json` — what the scan becomes: the room
//   after `tidyWalls`, and the rooms `divideRoom` makes of it (new ids
//   `new-1`, `new-2` … in the order they are asked for, names `Room 2`,
//   `Room 3` …). Make it again with
//   `UPDATE_ROOMS_ANSWERS=1 npx vitest run tests/floor-plan/floorPlanRooms.test.ts`,
//   update `ANSWERS_SHA256` and copy the file to the app.

const SCAN_SHA256 = '5c84e1c709736c7989aee21b2ebd14849b5d8c1a071e441dd2879f06258b1310'
const ANSWERS_SHA256 = 'cc8b9a6311199c8e7d9f3ec36307bd3e6c3ecd839ffd66cdedf18b75bc177992'

const scanFile = resolve(process.cwd(), 'tests/floor-plan/support/wholeFloorScan.json')
const answersFile = resolve(process.cwd(), 'tests/floor-plan/support/wholeFloorScanAnswers.json')

const sha256 = (file: string): string => createHash('sha256').update(readFileSync(file)).digest('hex')

const point = (x: number, y: number): FloorPlanPoint => ({ x, y })
const wall = (id: string, from: [number, number], to: [number, number], extra: Partial<FloorPlanWall> = {}): FloorPlanWall => ({
  id,
  start: point(...from),
  end: point(...to),
  height: 2.4,
  profile: null,
  color: null,
  ...extra,
})
const door = (id: string, from: [number, number], to: [number, number], extra: Partial<FloorPlanOpening> = {}): FloorPlanOpening => ({
  id,
  kind: 'door',
  start: point(...from),
  end: point(...to),
  height: 2,
  sill: 0,
  hinge: 'start',
  swing: 'left',
  ...extra,
})

/** New ids `new-1`, `new-2` …, and the names `Room 2`, `Room 3` … */
const options = (): DivideRoomOptions => {
  let count = 0

  return { name: (index) => `Room ${index + 1}`, newId: () => `new-${(count += 1)}` }
}

/** A room 6 × 4 m with a wall along each side: n (0,0)→(6,0), e (6,0)→(6,4), s (6,4)→(0,4), w (0,4)→(0,0). */
const hall = (overrides: Partial<FloorPlanRoom> = {}): FloorPlanRoom => ({
  id: 'room',
  name: 'Room 1',
  category: 'living_room',
  floorColor: '#d8b98a',
  wallColor: '#ffffff',
  ceilingColor: '#eeeeee',
  outline: [point(0, 0), point(6, 0), point(6, 4), point(0, 4)],
  walls: [wall('n', [0, 0], [6, 0]), wall('e', [6, 0], [6, 4]), wall('s', [6, 4], [0, 4]), wall('w', [0, 4], [0, 0])],
  openings: [],
  objects: [],
  measurements: { floorArea: 24, wallArea: 48, wallAreaGross: 48, ceilingArea: 24, perimeter: 20, ceilingHeight: 2.4, ceilingHeightMin: null, volume: 57.6 },
  ...overrides,
})

/** The same room with a partition from the north wall to the south wall at x = 2.4. */
const parted = (overrides: Partial<FloorPlanRoom> = {}): FloorPlanRoom => {
  const room = hall()

  return { ...room, walls: [...room.walls, wall('mid', [2.4, 0], [2.4, 4])], ...overrides }
}

const plan = (...rooms: FloorPlanRoom[]): FloorPlanDocument => ({ rooms })
const divided = (room: FloorPlanRoom): FloorPlanRoom[] => divideRoom(plan(room), room.id, options()).rooms
const wallOf = (room: FloorPlanRoom, id: string): FloorPlanWall => room.walls.find((candidate) => candidate.id === id)!
const ends = (walls: readonly FloorPlanWall[]): string[] => walls.map((candidate) => `${candidate.start.x},${candidate.start.y}→${candidate.end.x},${candidate.end.y}`)
const corners = (outline: readonly FloorPlanPoint[]): string[] => outline.map(({ x, y }) => `${x},${y}`)

/** Do two edges of the outline that are not neighbours cross or touch? */
const crossesItself = (outline: readonly FloorPlanPoint[]): boolean => {
  const side = (p: FloorPlanPoint, q: FloorPlanPoint, r: FloorPlanPoint): number => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x)
  const count = outline.length

  for (let first = 0; first < count; first += 1) {
    for (let second = first + 2; second < count; second += 1) {
      if (first === 0 && second === count - 1) {
        continue
      }

      const [a, b, c, d] = [outline[first], outline[(first + 1) % count], outline[second], outline[(second + 1) % count]]

      if (side(a, b, c) * side(a, b, d) <= 0 && side(c, d, a) * side(c, d, b) <= 0) {
        return true
      }
    }
  }

  return false
}

describe('tidyWalls: the doubled walls a scan leaves behind (SIGN-2263)', () => {
  it('a room with nothing to tidy is the same object', () => {
    const room = parted()

    expect(tidyWalls(room)).toBe(room)
  })

  it('a wall that lies within a longer one along the same line is removed, and nothing else changes', () => {
    const room = hall({ walls: [...hall().walls, wall('stub', [1, 0.06], [2, 0.06], { height: 2.1, color: '#000000' })] })
    const tidied = tidyWalls(room)

    expect(tidied.walls.map((candidate) => candidate.id)).toEqual(['n', 'e', 's', 'w'])
    expect(wallOf(tidied, 'n')).toBe(wallOf(room, 'n'))
    expect(tidied.outline).toEqual(room.outline)
  })

  it('two walls that cover each other along almost the same line are one: the longer is stretched over both, and the corners that stood on the other follow', () => {
    // The north side in two pieces that overlap from x = 3.4 to 4, the shorter one 6 cm further in.
    const room = hall({
      outline: [point(0, 0), point(3.4, 0), point(3.4, 0.06), point(6, 0.06), point(6, 4), point(0, 4)],
      walls: [wall('n', [0, 0], [4, 0], { color: '#112233' }), wall('n2', [6, 0.06], [3.4, 0.06], { height: 2.7 }), wall('e', [6, 0.06], [6, 4]), wall('s', [6, 4], [0, 4]), wall('w', [0, 4], [0, 0])],
    })
    const tidied = tidyWalls(room)

    expect(tidied.walls.map((candidate) => candidate.id)).toEqual(['n', 'e', 's', 'w'])
    // The longer wall keeps its id, direction, height and colour, and the end that did not move.
    expect(wallOf(tidied, 'n')).toEqual({ ...wallOf(room, 'n'), end: point(6, 0) })
    expect(wallOf(tidied, 'n').start).toBe(wallOf(room, 'n').start)
    expect(corners(tidied.outline)).toEqual(['0,0', '3.4,0', '3.4,0', '6,0', '6,4', '0,4'])
    // The east wall is not moved here: its end becomes the same corner when the room is divided.
    expect(wallOf(tidied, 'e')).toBe(wallOf(room, 'e'))
  })

  it('walls that merely meet end to end, or lie further apart than 0.1 m, are two walls', () => {
    const endToEnd = hall({ walls: [wall('n1', [0, 0], [2.4, 0]), wall('n2', [2.4, 0], [6, 0], { height: 3 }), ...hall().walls.slice(1)] })
    const apart = hall({ walls: [...hall().walls, wall('inner', [1, 0.12], [3, 0.12])] })
    const turned = hall({ walls: [...hall().walls, wall('turned', [1, 0], [3, 0.2])] })

    expect(tidyWalls(endToEnd)).toBe(endToEnd)
    expect(tidyWalls(apart)).toBe(apart)
    expect(tidyWalls(turned)).toBe(turned)
  })

  it('a wall with a sloped top is not stretched, and nothing is stretched over one — but one that lies within another is still removed', () => {
    const sloped = { height: 3, profile: [{ at: 0, height: 2 }, { at: 1, height: 3 }] }
    const first = hall({ walls: [wall('n', [0, 0], [4, 0], sloped), wall('n2', [3, 0.05], [6, 0.05]), ...hall().walls.slice(1)] })
    const second = hall({ walls: [wall('n', [0, 0], [4, 0]), wall('n2', [3, 0.05], [6, 0.05], sloped), ...hall().walls.slice(1)] })
    const within = hall({ walls: [...hall().walls, wall('stub', [1, 0.05], [2, 0.05], sloped)] })

    expect(tidyWalls(first)).toBe(first)
    expect(tidyWalls(second)).toBe(second)
    expect(tidyWalls(within).walls.map((candidate) => candidate.id)).toEqual(['n', 'e', 's', 'w'])
  })

  it('the longest wall stays, whatever order the walls stand in, and three pieces become one', () => {
    const pieces = [wall('a', [0, 0], [2.5, 0]), wall('b', [2, 0.04], [4.5, 0.04]), wall('c', [6, 0], [4, 0])]
    const tidied = tidyWalls(hall({ walls: [...pieces, ...hall().walls.slice(1)] }))
    const reversed = tidyWalls(hall({ walls: [...[...pieces].reverse(), ...hall().walls.slice(1)] }))

    // «a» and «b» are equally long: the one that starts furthest to the left is first.
    expect(tidied.walls.map((candidate) => candidate.id)).toEqual(['a', 'e', 's', 'w'])
    expect(wallOf(tidied, 'a')).toMatchObject({ start: point(0, 0), end: point(6, 0) })
    expect(reversed.walls.map((candidate) => candidate.id)).toEqual(['a', 'e', 's', 'w'])
    expect(wallOf(reversed, 'a')).toEqual(wallOf(tidied, 'a'))
  })
})

describe('divideRoom: a room becomes the rooms its walls enclose (SIGN-2263)', () => {
  it('a room whose walls enclose one room is not divided: the plan is the same object', () => {
    const room = hall()
    const source = plan(room)

    expect(divideRoom(source, 'room', options())).toBe(source)
    expect(roomsWithin(room, options())).toEqual([room])
    expect(roomsWithin(room, options())[0]).toBe(room)
    expect(enclosedRoomCount(room)).toBe(1)
    expect(canDivideRoom(room, source)).toBe(false)
    expect(divideRoom(source, 'not-there', options())).toBe(source)
  })

  it('a partition from wall to wall makes two rooms: the largest keeps what the room was, and the wall between them is in both', () => {
    const room = parted({
      openings: [door('door', [2.4, 1.5], [2.4, 2.3]), door('window', [3, 0], [4, 0], { kind: 'window', hinge: null, swing: null }), door('west', [0, 3], [0, 2])],
      objects: [
        { id: 'sofa', category: 'sofa', center: point(4, 2), width: 2, depth: 0.9, rotation: 0, height: null, variant: null, elevation: null },
        { id: 'bed', category: 'bed', center: point(1, 2), width: 1.6, depth: 2, rotation: 0, height: null, variant: null, elevation: null },
      ],
    })
    const before = plan(hall({ id: 'first' }), room, hall({ id: 'last' }))
    const after = divideRoom(before, 'room', options())
    const [large, small] = after.rooms.slice(1, 3)

    expect(canDivideRoom(room, before)).toBe(true)
    expect(enclosedRoomCount(room)).toBe(2)
    // They stand where the room stood, the largest first.
    expect(after.rooms.map((candidate) => candidate.id)).toEqual(['first', 'room', 'new-1', 'last'])
    expect(after.rooms[0]).toBe(before.rooms[0])

    expect(large).toMatchObject({ id: 'room', name: 'Room 1', category: 'living_room', floorColor: '#d8b98a', wallColor: '#ffffff', ceilingColor: '#eeeeee' })
    expect(small).toMatchObject({ id: 'new-1', name: 'Room 2', category: null, floorColor: '#d8b98a', wallColor: '#ffffff', ceilingColor: '#eeeeee' })

    // The outlines go round the way the room's did, from the corner furthest to the left (the upper one of two).
    expect(corners(large.outline)).toEqual(['2.4,0', '6,0', '6,4', '2.4,4'])
    expect(corners(small.outline)).toEqual(['0,0', '2.4,0', '2.4,4', '0,4'])

    // The walls in the original order and direction; the largest room keeps the ids.
    expect(large.walls.map((candidate) => candidate.id)).toEqual(['n', 'e', 's', 'mid'])
    expect(ends(large.walls)).toEqual(['2.4,0→6,0', '6,0→6,4', '6,4→2.4,4', '2.4,0→2.4,4'])
    expect(small.walls.map((candidate) => candidate.id)).toEqual(['new-2', 'new-3', 'new-4', 'new-5'])
    expect(ends(small.walls)).toEqual(['0,0→2.4,0', '2.4,4→0,4', '0,4→0,0', '2.4,0→2.4,4'])
    expect(small.walls.every((candidate) => candidate.height === 2.4 && candidate.profile === null)).toBe(true)

    // The door in the partition is in both rooms, as it stood; the others in the room whose wall they sit on.
    expect(large.openings.map((candidate) => candidate.id)).toEqual(['door', 'window'])
    expect(large.openings[0]).toBe(room.openings[0])
    expect(small.openings).toEqual([{ ...room.openings[0], id: 'new-6' }, { ...room.openings[2], id: 'new-7' }])

    expect(large.objects.map((candidate) => candidate.id)).toEqual(['sofa'])
    expect(small.objects.map((candidate) => candidate.id)).toEqual(['bed'])
    expect(small.objects[0]).toBe(room.objects[1])

    // The measurements are those of each room.
    expect(large.measurements).toMatchObject({ floorArea: 14.4, perimeter: 15.2, ceilingHeight: 2.4, volume: 34.56 })
    expect(small.measurements).toMatchObject({ floorArea: 9.6, perimeter: 12.8, ceilingHeight: 2.4 })
  })

  it('an outline that goes the other way round gives rooms that go the other way round', () => {
    const room = parted({ outline: [...hall().outline].reverse() })
    const [large, small] = divided(room)

    expect(corners(large.outline)).toEqual(['2.4,0', '2.4,4', '6,4', '6,0'])
    expect(corners(small.outline)).toEqual(['0,0', '0,4', '2.4,4', '2.4,0'])
  })

  it('a partition with a gap in it leaves the room open: nothing is divided', () => {
    const room = hall({ walls: [...hall().walls, wall('mid-1', [2.4, 0], [2.4, 1.5]), wall('mid-2', [2.4, 2.5], [2.4, 4])] })
    const source = plan(room)

    expect(divideRoom(source, 'room', options())).toBe(source)
    expect(canDivideRoom(room)).toBe(false)
  })

  it('wall ends that almost meet are one corner, and an end that stands on a wall divides it there', () => {
    // The partition stops 6 cm short of the north wall and goes 4 cm past the south wall, 3 cm off its place.
    const room = hall({ walls: [...hall().walls, wall('mid', [2.43, 0.06], [2.4, 4.04])] })
    const [large, small] = divided(room)

    expect(corners(large.outline)).toEqual(['2.4,4', '2.43,0', '6,0', '6,4'])
    expect(corners(small.outline)).toEqual(['0,0', '2.43,0', '2.4,4', '0,4'])
    expect(ends([wallOf(large, 'mid')])).toEqual(['2.43,0→2.4,4'])
    expect(ends([wallOf(large, 'n')])).toEqual(['2.43,0→6,0'])
  })

  it('an L-shaped room with a partition across the leg, and a stub that sticks into the room', () => {
    const room = hall({
      outline: [point(0, 0), point(6, 0), point(6, 2), point(3, 2), point(3, 4), point(0, 4)],
      walls: [
        wall('n', [0, 0], [6, 0]),
        wall('e', [6, 0], [6, 2]),
        wall('inner-s', [6, 2], [3, 2]),
        wall('inner-e', [3, 2], [3, 4]),
        wall('s', [3, 4], [0, 4]),
        wall('w', [0, 4], [0, 0]),
        // Closes the leg, and goes on as a stub into the room next to it.
        wall('leg', [3, 2], [3, 0]),
        wall('stub', [1, 4], [1, 3]),
      ],
    })
    const [large, small] = divided(room)

    expect(corners(large.outline)).toEqual(['0,0', '3,0', '3,4', '0,4'])
    expect(corners(small.outline)).toEqual(['3,0', '6,0', '6,2', '3,2'])
    // The stub is a wall inside the room it stands in, whole; the room's own south wall is not cut by it.
    expect(large.walls.map((candidate) => candidate.id)).toEqual(['n', 'inner-e', 's', 'w', 'leg', 'stub'])
    expect(wallOf(large, 'stub')).toEqual(wallOf(room, 'stub'))
    expect(ends([wallOf(large, 's')])).toEqual(['3,4→0,4'])
    expect(ends(small.walls)).toEqual(['3,0→6,0', '6,0→6,2', '6,2→3,2', '3,2→3,0'])
  })

  it('a small box in a corner is nobody\'s floor: the room it stands in goes round it, and keeps its walls', () => {
    const room = parted({ walls: [...parted().walls, wall('box-e', [0.8, 0], [0.8, 0.8]), wall('box-s', [0.8, 0.8], [0, 0.8])] })
    const [large, small] = divided(room)

    expect(enclosedRoomCount(room)).toBe(2)
    expect(corners(large.outline)).toEqual(['2.4,0', '6,0', '6,4', '2.4,4'])
    // The notch: 9.6 m² less the 0.64 m² of the box.
    expect(corners(small.outline)).toEqual(['0,0.8', '0.8,0.8', '0.8,0', '2.4,0', '2.4,4', '0,4'])
    expect(small.measurements.floorArea).toBe(8.96)
    // The walls round the box are in the room next to it — the outer ones as part of the walls they were.
    expect(ends(small.walls)).toEqual(['0,0→2.4,0', '2.4,4→0,4', '0,4→0,0', '2.4,0→2.4,4', '0.8,0→0.8,0.8', '0.8,0.8→0,0.8'])

    // The box alone divides nothing.
    const alone = hall({ walls: [...hall().walls, wall('box-e', [0.8, 0], [0.8, 0.8]), wall('box-s', [0.8, 0.8], [0, 0.8])] })

    expect(canDivideRoom(alone)).toBe(false)
  })

  it('a sliver between two walls that are almost one is nobody\'s floor either', () => {
    // 5 m long and 0.12 m wide: more than a square metre would need more width.
    const room = parted({ walls: [...parted().walls, wall('second', [2.52, 0], [2.52, 4])] })

    expect(enclosedRoomCount(room)).toBe(2)
    expect(divided(room).map((candidate) => candidate.measurements.floorArea)).toEqual([13.92, 9.6])
  })

  it('walls that stand free in a room enclose no room, and stay in the room they stand in', () => {
    const island = [wall('i-n', [3.5, 1], [5, 1]), wall('i-e', [5, 1], [5, 2.5]), wall('i-s', [5, 2.5], [3.5, 2.5]), wall('i-w', [3.5, 2.5], [3.5, 1])]
    const alone = hall({ walls: [...hall().walls, ...island] })

    expect(enclosedRoomCount(alone)).toBe(1)
    expect(canDivideRoom(alone)).toBe(false)

    const [large, small] = divided(parted({ walls: [...parted().walls, ...island] }))

    expect(large.walls.map((candidate) => candidate.id)).toEqual(['n', 'e', 's', 'mid', 'i-n', 'i-e', 'i-s', 'i-w'])
    expect(large.measurements.floorArea).toBe(14.4)
    expect(small.walls).toHaveLength(4)
  })

  it('two partitions that cross each other make four rooms', () => {
    const room = parted({ walls: [...parted().walls, wall('across', [0, 2.5], [6, 2.5])] })
    const rooms = divided(room)

    expect(rooms.map((candidate) => candidate.measurements.floorArea)).toEqual([9, 6, 5.4, 3.6])
    expect(rooms.map((candidate) => candidate.name)).toEqual(['Room 1', 'Room 2', 'Room 3', 'Room 4'])
    expect(rooms.map((candidate) => candidate.outline[0])).toEqual([point(2.4, 0), point(0, 0), point(2.4, 2.5), point(0, 2.5)])
    // Each partition is cut where they cross, and each room has its two pieces.
    expect(ends(rooms[0].walls.filter((candidate) => ['mid', 'across'].includes(candidate.id)))).toEqual(['2.4,0→2.4,2.5', '2.4,2.5→6,2.5'])
    expect(rooms.every((candidate) => candidate.walls.length === 4)).toBe(true)
  })

  it('a side of the outline without a wall is still a side of the room', () => {
    const room = parted({ walls: parted().walls.filter((candidate) => candidate.id !== 'e') })
    const [large, small] = divided(room)

    expect(corners(large.outline)).toEqual(['2.4,0', '6,0', '6,4', '2.4,4'])
    expect(large.walls.map((candidate) => candidate.id)).toEqual(['n', 's', 'mid'])
    expect(small.walls).toHaveLength(4)
  })

  it('a sloped top is cut where the wall is cut, and a wall that is not cut keeps its top as it is', () => {
    const top = [{ at: 0, height: 2 }, { at: 0.5, height: 3 }, { at: 1, height: 2 }]
    const room = parted({ walls: parted().walls.map((candidate) => (candidate.id === 'n' || candidate.id === 'mid' ? { ...candidate, height: 3, profile: top } : candidate)) })
    const [large, small] = divided(room)

    expect(wallOf(large, 'n')).toMatchObject({ height: 3, profile: [{ at: 0, height: 2.8 }, { at: 0.1667, height: 3 }, { at: 1, height: 2 }] })
    expect(small.walls[0]).toMatchObject({ id: 'new-2', height: 2.8, profile: [{ at: 0, height: 2 }, { at: 1, height: 2.8 }] })
    expect(wallOf(large, 'mid').profile).toBe(top)
    expect(small.walls[3].profile).toBe(top)
  })

  it('the layers follow the room they lie in', () => {
    const room = parted({
      points: [
        { id: 'socket-west', layer: 'electrical', type: 'socket', label: null, position: point(0, 2), mount: 'wall', height: 0.3 },
        { id: 'socket-east', layer: 'electrical', type: 'socket', label: null, position: point(6, 2), mount: 'wall', height: 0.3 },
      ],
      runs: [{ id: 'pipe', layer: 'plumbing', type: null, label: 'Pipe', path: [point(3, 1), point(5, 1)], mount: null, height: null, length: 2 }],
      zones: [{ id: 'tiles', layer: 'tiling', type: null, label: 'Tiles', surface: 'floor', outline: [point(0.5, 0.5), point(1.5, 0.5), point(1.5, 1.5)], start: null, end: null, bottom: null, top: null, area: 0.5 }],
    })
    const [large, small] = divided(room)

    expect(large.points?.map((candidate) => candidate.id)).toEqual(['socket-east'])
    expect(large.runs?.map((candidate) => candidate.id)).toEqual(['pipe'])
    expect(large.zones).toEqual([])
    expect(small.points?.map((candidate) => candidate.id)).toEqual(['socket-west'])
    expect(small.runs).toEqual([])
    expect(small.zones?.[0]).toBe(room.zones?.[0])

    // A room read without its layers is divided without them.
    expect(divided(parted()).every((candidate) => !('points' in candidate) && !('runs' in candidate) && !('zones' in candidate))).toBe(true)
  })

  it('nothing is divided when the plan would get more rooms than a plan can have, or a new room would get no name', () => {
    const others = (count: number): FloorPlanRoom[] => Array.from({ length: count }, (_, index) => hall({ id: `other-${index}` }))
    const full = plan(...others(PLAN_MAX_ROOMS - 1), parted())
    const room = plan(...others(PLAN_MAX_ROOMS - 2), parted())

    expect(divideRoom(full, 'room', options())).toBe(full)
    expect(canDivideRoom(parted(), full)).toBe(false)
    expect(divideRoom(room, 'room', options()).rooms).toHaveLength(PLAN_MAX_ROOMS)
    expect(canDivideRoom(parted(), room)).toBe(true)

    const source = plan(parted())

    expect(divideRoom(source, 'room', { ...options(), name: () => '  ' })).toBe(source)
    expect(divideRoom(source, 'room', { ...options(), name: () => 'a'.repeat(121) })).toBe(source)
    expect(divideRoom(source, 'room', { ...options(), name: () => '  Bedroom ' }).rooms[1].name).toBe('Bedroom')
  })

  it('dividing what came out changes nothing more', () => {
    const once = divideRoom(plan(parted({ walls: [...parted().walls, wall('across', [0, 2.5], [6, 2.5]), wall('stub', [4, 0], [4, 1])] })), 'room', options())

    expect(once.rooms).toHaveLength(4)

    for (const room of once.rooms) {
      expect(canDivideRoom(room, once)).toBe(false)
      expect(divideRoom(once, room.id, options())).toBe(once)
      expect(tidyWalls(room)).toBe(room)
    }
  })

  it('the room it was given is never changed', () => {
    const room = parted()
    const copy = JSON.stringify(room)

    divided(room)

    expect(JSON.stringify(room)).toBe(copy)
  })
})

describe('divideRoom: a whole floor scanned as one room (SIGN-2263)', () => {
  const scan = wholeFloorRoom()
  const result = (): FloorPlanDocument => divideRoom(plan(scan), scan.id, options())
  const answers = () => ({ tidied: tidyWalls(wholeFloorRoom()), rooms: divideRoom(wholeFloorPlan(), scan.id, options()).rooms })

  it('the scan is the same file as in the Sign app (the fingerprint is the same in both tests)', () => {
    expect(sha256(scanFile)).toBe(SCAN_SHA256)
    expect(scan.walls).toHaveLength(23)
    expect(scan.openings).toHaveLength(19)
    expect(scan.objects).toHaveLength(32)
    expect(scan.measurements.floorArea).toBe(76.99)
  })

  it('the doubled stub and the two pieces of the outer wall that overlap are tidied, and nothing else', () => {
    const tidied = tidyWalls(scan)
    const removed = scan.walls.filter((candidate) => !tidied.walls.some((kept) => kept.id === candidate.id))
    const changed = tidied.walls.filter((candidate) => candidate !== scan.walls.find((before) => before.id === candidate.id))

    // The stub 0.25 m long beside the wall it doubles, and the shorter of the two outer pieces 5 cm apart.
    expect(ends(removed)).toEqual(['11.373,2.594→11.62,2.593', '4.043,3.096→2.727,3.096'])
    expect(ends(changed)).toEqual(['4.04,3.15→0,3.148'])
    expect(changed[0]).toMatchObject({ id: scan.walls[17].id, height: 2.43, color: null })
    // The two corners that stood on the removed piece are on the wall that stayed.
    expect(tidied.outline.filter((corner, index) => corner !== scan.outline[index])).toEqual([point(2.73, 3.15), point(4.04, 3.15)])
    expect(tidied.openings).toBe(scan.openings)
  })

  it('the walls enclose four rooms, and together they are the floor that was scanned', () => {
    const rooms = result().rooms

    expect(canDivideRoom(scan)).toBe(true)
    expect(enclosedRoomCount(scan)).toBe(4)
    expect(rooms.map((room) => [room.id, room.name, room.category])).toEqual([
      [scan.id, 'Room 1', 'living_room'],
      ['new-1', 'Room 2', null],
      ['new-13', 'Room 3', null],
      ['new-28', 'Room 4', null],
    ])
    expect(rooms.map((room) => room.measurements.floorArea)).toEqual([30.42, 21.09, 15.05, 10.37])
    expect(rooms.map((room) => room.walls.length)).toEqual([12, 5, 8, 4])
    expect(rooms.map((room) => room.openings.length)).toEqual([8, 6, 6, 3])
    expect(rooms.map((room) => room.objects.length)).toEqual([23, 8, 1, 0])

    // 76.99 m² was scanned; the corners are now on whole centimetres.
    expect(rooms.reduce((sum, room) => sum + polygonArea(room.outline), 0)).toBeCloseTo(76.93, 2)

    for (const room of rooms) {
      expect(crossesItself(room.outline), room.name).toBe(false)
      expect(room).toMatchObject({ floorColor: scan.floorColor, wallColor: scan.wallColor, ceilingColor: scan.ceilingColor })
    }
  })

  it('every object is in one room, every opening in the rooms whose wall it sits on, and a door between two rooms in both', () => {
    const rooms = result().rooms
    const where = (opening: FloorPlanOpening): number[] =>
      rooms.flatMap((room, index) => (room.openings.some((candidate) => candidate.start === opening.start && candidate.end === opening.end) ? [index] : []))

    expect(rooms.flatMap((room) => room.objects.map((object) => object.id)).sort()).toEqual(scan.objects.map((object) => object.id).sort())
    expect(scan.openings.every((opening) => where(opening).length >= 1)).toBe(true)
    // The four doors in the walls between two rooms.
    expect(scan.openings.filter((opening) => where(opening).length === 2).map((opening) => [opening.kind, where(opening)])).toEqual([
      ['door', [1, 2]],
      ['door', [1, 3]],
      ['door', [0, 1]],
      ['door', [0, 2]],
    ])
    // The largest room's openings keep their ids, hinge and swing as they were.
    expect(rooms[0].openings.every((opening) => scan.openings.includes(opening))).toBe(true)
  })

  it('the walls between rooms are in both rooms, and the largest room keeps the ids of its walls', () => {
    const [largest, ...others] = result().rooms

    expect(largest.walls.every((candidate) => scan.walls.some((before) => before.id === candidate.id))).toBe(true)
    expect(others.flatMap((room) => room.walls).every((candidate) => /^new-\d+$/.test(candidate.id))).toBe(true)
    // The sloped partition between the largest room and the third: whole in the first, cut in the other.
    expect(ends([wallOf(largest, scan.walls[22].id)])).toEqual(['3.42,4.14→7.08,4.14'])
    expect(wallOf(largest, scan.walls[22].id).profile).toBe(scan.walls[22].profile)
    expect(others[1].walls.at(-1)).toMatchObject({ start: point(4.04, 4.14), end: point(7.08, 4.14), height: 3.3, profile: [{ at: 0, height: 2.69 }, { at: 0.4682, height: 3.3 }, { at: 1, height: 2.65 }] })
  })

  it('dividing the four rooms again changes nothing', () => {
    const once = result()

    for (const room of once.rooms) {
      expect(divideRoom(once, room.id, options())).toBe(once)
    }
  })

  it('the answers are the same file as in the Sign app', () => {
    const text = `${JSON.stringify(answers(), null, 1)}\n`

    if (process.env.UPDATE_ROOMS_ANSWERS) {
      writeFileSync(answersFile, text)
    }

    expect(existsSync(answersFile)).toBe(true)
    expect(readFileSync(answersFile, 'utf8')).toBe(text)
    expect(sha256(answersFile)).toBe(ANSWERS_SHA256)
    // Nothing in the answers is a number as the arithmetic left it: at most four decimals.
    expect(text).not.toMatch(/\d\.\d{5,}/)
  })
})
