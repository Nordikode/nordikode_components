import type { FloorPlanDocument, FloorPlanOpening, FloorPlanPoint, FloorPlanRoom, FloorPlanWall } from './model'
import { slopedProfile } from './floorPlanCeiling'
import {
  PLAN_MAX_ROOMS,
  ROOM_MAX_OBJECTS,
  ROOM_MAX_OPENINGS,
  ROOM_MAX_OUTLINE_POINTS,
  ROOM_MAX_WALLS,
  ROOM_NAME_MAX_LENGTH,
  newFloorPlanId,
  openingSeat,
  snap,
  tidyOutline,
  wallSlice,
} from './floorPlanEditing'
import { distanceToSegment, isInside, polygonArea, roomMeasurements } from './floorPlanGeometry'
import { layersInPart } from './floorPlanLayers'

/**
 * A room divided into the rooms its walls enclose (SIGN-2263).
 *
 * A scan of a whole floor can be stored as ONE room: an outline around
 * everything, and the partitions as walls standing inside the floor. The
 * walls then enclose several rooms. `divideRoom` makes each of them a room of
 * its own, with its own outline, walls, openings, objects and measurements.
 *
 * The same rule is written in Swift for the Sign app, and both are tested
 * against the same answers (`tests/floor-plan/support/wholeFloorScanAnswers.json`).
 * THIS COMMENT IS THE SPECIFICATION: the code below follows it step by step,
 * and a port follows the code where the two say different things.
 *
 * Everything is metres, x to the right and y downwards. `snap` is the
 * package's rounding to whole centimetres. «Within d» means `<= d + 1e-9`.
 * Lengths that only decide an ORDER are compared as squared lengths
 * (`dx² + dy²`), so the order is the same on every platform.
 *
 * ## Tolerances
 *
 * - `ROOMS_JOIN_TOLERANCE` 0.1 m: wall ends this near each other are one
 *   corner, a wall end this near another wall stands on it, and two walls this
 *   near each other along the same line are the same wall.
 * - `ROOMS_PARALLEL_TOLERANCE` 0.05: two walls go the same way when the
 *   |sine| of the angle between them is at most this (about 3°).
 * - `ENCLOSED_ROOM_MIN_AREA` 1.0 m² and `ENCLOSED_ROOM_MIN_WIDTH` 0.05 m
 *   (floor area ÷ perimeter): what an enclosed floor must have to be a room.
 * - The package's own: an opening sits on the wall its middle is nearest,
 *   within 0.15 m (`openingSeat`); `tidyOutline` drops a corner within 0.005 m
 *   of the one before it or within 0.002 m of the line between its neighbours.
 *
 * ## 1. `tidyWalls`: doubled walls
 *
 * Walls of no length are left alone. The others are ordered longest first;
 * ties by start x, start y, end x, end y, then by their place in the room.
 * For each wall A in that order, and each wall B after it in that order (so B
 * is never longer than A), B is the same wall as A when
 *
 * - they go the same way (`ROOMS_PARALLEL_TOLERANCE`), in either direction,
 * - both ends of B are within 0.1 m of A's line (the infinite line), and
 * - measured along A from A's start, B's extent [low, high] either lies
 *   wholly within A's ([0, length of A], within 1e-9), or overlaps it by at
 *   least 0.1 m.
 *
 * DEVIATION from the first draft of the rule: two walls that merely meet end
 * to end along the same line (or lie less than 0.1 m apart, or overlap less
 * than 0.1 m) are NOT the same wall. A scanner ends a wall where a partition
 * meets it, and the next wall along the line can have another height and
 * another colour — they would be lost. Their ends become one corner in step 2
 * anyway.
 *
 * The first such pair is handled, and the search starts again, until no pair
 * is found:
 *
 * - B within A's extent: B is removed.
 * - Otherwise, when A or B has a sloped top (`slopedProfile`), the pair is
 *   left as it is, and the search goes on with the next pair.
 * - Otherwise B is removed and A is stretched along its own line to cover
 *   both: the end that moves gets the new place, snapped; the end that stays
 *   is untouched. A keeps its id, direction, height and colour.
 * - Every corner of the outline within 0.1 m of B's segment that is not on
 *   A's line already (further than 1e-9) is moved straight onto A's line,
 *   snapped.
 *
 * Openings, objects and layers are not touched. A room without such a pair
 * is given back as it is (the same object).
 *
 * ## 2. The map of the walls
 *
 * From the tidied room, the SEGMENTS are: every wall with a length, in the
 * order of step 1 (longest first), then every edge of the outline that is not
 * covered by a wall — its middle is further than 0.1 m from every wall
 * segment — in the outline's order. An outline edge is a boundary that is no
 * wall, so a room whose walls do not go all the way round is still closed.
 *
 * a. Corners. For each segment in order, its start and then its end: the end
 *    belongs to the nearest corner made so far within 0.1 m (the first of
 *    two equally near), otherwise it becomes a new corner at its own place.
 * b. Ends standing on a wall. For each corner from (a), in order: every
 *    segment the corner is not an end of, and whose stored segment is within
 *    0.1 m of the corner, is divided at the corner. If there is one, the
 *    corner is moved to the nearest place on the first such segment (in
 *    segment order) — so the wall that passes stays straight.
 * c. Crossings. For each pair of segments (in order) that cross each other
 *    inside both (line parameters strictly between 1e-9 and 1 − 1e-9; not
 *    parallel, |cross| > 1e-9): the crossing belongs to the nearest corner
 *    within 0.1 m, otherwise it is a new corner. Both segments are divided
 *    there, unless the corner is one of their own ends.
 * d. Every corner is snapped. Corners at exactly the same place are one.
 * e. Stretches. Along each segment: its start corner (share 0), the corners
 *    it is divided at ordered by their share along the stored segment
 *    (perpendicular projection, clamped to 0–1; ties by corner number), and
 *    its end corner (share 1). Each pair of different corners after each
 *    other is a STRETCH of the segment, with the two shares. A stretch
 *    between the same two corners as an earlier stretch is spare: it is not
 *    part of the map (but it is still a piece of its wall, see step 5).
 *
 * ## 3. The enclosed floors
 *
 * Repeat until nothing more is taken away:
 *
 * - Take away every stretch that has a corner no other stretch of the map
 *   meets (it leads nowhere), again and again.
 * - Walk the faces of the map: every stretch is two directed sides. At each
 *   corner the sides leaving it are ordered by `atan2(dy, dx)` (ties by side
 *   number: stretch number × 2, + 1 for the side against the stretch's
 *   direction). After the side u→v comes, at v, the side just BEFORE v→u in
 *   that order (the last one when v→u is the first). Every side belongs to
 *   exactly one face.
 * - Take away every stretch whose two sides are in the same face (it joins
 *   two parts of the map, or sticks into a face, without enclosing anything).
 *
 * A face whose corners give a positive area by the shoelace formula
 * (`Σ (x·y′ − x′·y) / 2`) is an enclosed floor; the one with a negative area
 * is the outside of its part of the map. Of the parts of the map that are not
 * connected to each other, only the one whose outside is largest counts (the
 * first of two equally large, by its lowest stretch number): a part standing
 * free inside a floor — a chimney in the middle of a room — encloses no room.
 *
 * ## 4. Which floors are rooms
 *
 * The outline of a face is its corners in walking order, turned the way the
 * original outline goes round (the sign of its shoelace area; as walked when
 * the original has no area), then `tidyOutline`, then started at its corner
 * with the smallest x (the smallest y of two with the same x).
 *
 * The face is a room when the outline has at least three corners, its area is
 * at least 1.0 m², and area ÷ perimeter is at least 0.05 m. Anything smaller
 * — a chimney, a shaft, the gap between two walls that are almost one — is
 * nobody's floor.
 *
 * The rooms are ordered by area, largest first; ties by the first corner's x,
 * then y, then by the order the faces were found in. The first one — the
 * largest — keeps what the original room was.
 *
 * ## 5. Nothing is divided when …
 *
 * … fewer than two faces are rooms, the plan would get more than 50 rooms, a
 * new name is not 1–120 characters, or a room would get more than 200 corners,
 * 200 walls, 200 openings or 300 objects. The plan (or the room) is then
 * given back as it is — the same object, without the tidying of step 1.
 *
 * ## 6. Each room
 *
 * - Walls. Every stretch of a wall belongs to the rooms whose face it is in:
 *   a wall between two rooms is in both. Stretches that are in no room's face
 *   (a partition that sticks into a room, a spare stretch, a wall around
 *   nobody's floor) are taken run by run — stretches after each other along
 *   the same wall — and each run goes, whole, to the room the middle between
 *   its two ends lies in: the first room (in room order) whose outline it is
 *   inside, otherwise the room whose outline is nearest. A wall without any
 *   stretch (no length, or both ends in one corner) goes the same way, as it
 *   is stored, with its ends snapped.
 *   A stretch of an outline edge that is no wall (step 2) closes a face, but
 *   is no wall in any room.
 *   In a room, the stretches it has of one wall that follow each other along
 *   the wall are ONE wall, from the first one's corner to the last one's, in
 *   the original wall's direction, with the original's height and colour. A
 *   sloped top is cut to the shares the piece covers (`wallSlice`); a piece
 *   that covers the whole wall keeps the top as it is. The room's walls are
 *   in the original order of the walls, and along each wall.
 * - Ids. The first room keeps the original room's id, name, category and
 *   colours, and the original id of each wall for the first piece it has of
 *   it. Every other wall piece and every other room gets a new id. The other
 *   rooms get the same colours, no category, and `name(index)` — index 1 for
 *   the second room, 2 for the third …
 * - Openings. An opening sits on a wall of the tidied room (`openingSeat`),
 *   at the share its middle is nearest. It goes to every room that has a
 *   piece of that wall covering the share (within 1e-9): a door between two
 *   rooms is in both. An opening that sits on no wall goes to the room its
 *   middle is in (as for walls). The first room's copy keeps the id; a copy
 *   in another room gets a new id. Nothing else about an opening changes.
 * - Objects go to the room their centre is in (as for walls), unchanged.
 * - Layers (`points`, `runs`, `zones`) go to the room their middle is in, the
 *   way `splitRoom` divides them (`layersInPart`).
 * - Measurements are computed from the geometry (`roomMeasurements`).
 * - New ids are asked for in the order things stand in the result: room by
 *   room — the room's id (not the first room), then its walls in order, then
 *   its openings in order.
 *
 * The rooms take the original room's place in the plan, in room order.
 */

/** Wall ends this near each other are one corner, and an end this near a wall stands on it. Metres. */
export const ROOMS_JOIN_TOLERANCE = 0.1
/** Two walls go the same way when the |sine| of the angle between them is at most this (about 3°). */
export const ROOMS_PARALLEL_TOLERANCE = 0.05
/** The smallest floor that is a room of its own, in m². */
export const ENCLOSED_ROOM_MIN_AREA = 1
/** … and the narrowest: floor area ÷ perimeter, in metres. */
export const ENCLOSED_ROOM_MIN_WIDTH = 0.05

const EPSILON = 1e-9

const lengthSquared = (wall: Pick<FloorPlanWall, 'start' | 'end'>): number =>
  (wall.end.x - wall.start.x) * (wall.end.x - wall.start.x) + (wall.end.y - wall.start.y) * (wall.end.y - wall.start.y)

const gap = (from: FloorPlanPoint, to: FloorPlanPoint): number => Math.sqrt((to.x - from.x) * (to.x - from.x) + (to.y - from.y) * (to.y - from.y))

const hasLength = (wall: Pick<FloorPlanWall, 'start' | 'end'>): boolean => lengthSquared(wall) > EPSILON * EPSILON

/** The shoelace area: positive or negative by the way the corners go round. */
const signedArea = (outline: readonly FloorPlanPoint[]): number => {
  let sum = 0

  for (let index = 0; index < outline.length; index += 1) {
    const next = outline[(index + 1) % outline.length]

    sum += outline[index].x * next.y - next.x * outline[index].y
  }

  return sum / 2
}

/** The walls with a length, longest first; ties by where they stand, then by their place in the room. */
const longestFirst = (walls: readonly FloorPlanWall[]): number[] =>
  walls
    .map((_, index) => index)
    .filter((index) => hasLength(walls[index]))
    .sort((left, right) => {
      const a = walls[left]
      const b = walls[right]

      return lengthSquared(b) - lengthSquared(a) || a.start.x - b.start.x || a.start.y - b.start.y || a.end.x - b.end.x || a.end.y - b.end.y || left - right
    })

/* ------------------------------------------------------------------ */
/* 1. Doubled walls                                                    */
/* ------------------------------------------------------------------ */

/** What becomes of `longer` when `shorter` is the same wall: the wall that stays (stretched or as it is). Null when they are two walls, or cannot be made one. */
const madeOne = (longer: FloorPlanWall, shorter: FloorPlanWall): FloorPlanWall | null => {
  const length = Math.sqrt(lengthSquared(longer))
  const otherLength = Math.sqrt(lengthSquared(shorter))
  const ux = (longer.end.x - longer.start.x) / length
  const uy = (longer.end.y - longer.start.y) / length
  const vx = (shorter.end.x - shorter.start.x) / otherLength
  const vy = (shorter.end.y - shorter.start.y) / otherLength
  const off = (point: FloorPlanPoint): number => Math.abs((point.x - longer.start.x) * uy - (point.y - longer.start.y) * ux)
  const along = (point: FloorPlanPoint): number => (point.x - longer.start.x) * ux + (point.y - longer.start.y) * uy

  if (Math.abs(ux * vy - uy * vx) > ROOMS_PARALLEL_TOLERANCE || off(shorter.start) > ROOMS_JOIN_TOLERANCE + EPSILON || off(shorter.end) > ROOMS_JOIN_TOLERANCE + EPSILON) {
    return null
  }

  const low = Math.min(along(shorter.start), along(shorter.end))
  const high = Math.max(along(shorter.start), along(shorter.end))

  if (low >= -EPSILON && high <= length + EPSILON) {
    return longer
  }

  if (Math.min(high, length) - Math.max(low, 0) < ROOMS_JOIN_TOLERANCE - EPSILON || slopedProfile(longer) !== null || slopedProfile(shorter) !== null) {
    return null
  }

  const at = (metres: number): FloorPlanPoint => ({ x: snap(longer.start.x + ux * metres), y: snap(longer.start.y + uy * metres) })

  return { ...longer, start: low < -EPSILON ? at(low) : longer.start, end: high > length + EPSILON ? at(high) : longer.end }
}

/**
 * The room without the doubled walls a scan leaves behind: two walls along
 * the same line that cover each other are one wall — the longer one, made to
 * cover both. See step 1 above. A room with nothing to tidy is the same
 * object.
 */
export const tidyWalls = (room: FloorPlanRoom): FloorPlanRoom => {
  let walls = room.walls
  let outline = room.outline

  for (let merged = true; merged; ) {
    merged = false

    const order = longestFirst(walls)

    search: for (let first = 0; first < order.length; first += 1) {
      for (let second = first + 1; second < order.length; second += 1) {
        const kept = walls[order[first]]
        const removed = walls[order[second]]
        const one = madeOne(kept, removed)

        if (one === null) {
          continue
        }

        const length = Math.sqrt(lengthSquared(kept))
        const ux = (kept.end.x - kept.start.x) / length
        const uy = (kept.end.y - kept.start.y) / length

        outline = outline.map((corner) => {
          const across = (corner.x - kept.start.x) * uy - (corner.y - kept.start.y) * ux

          return distanceToSegment(corner, removed.start, removed.end).distance > ROOMS_JOIN_TOLERANCE + EPSILON || Math.abs(across) <= EPSILON
            ? corner
            : { ...corner, x: snap(corner.x - across * uy), y: snap(corner.y + across * ux) }
        })
        walls = walls.flatMap((wall) => (wall === removed ? [] : wall === kept ? [one] : [wall]))
        merged = true

        break search
      }
    }
  }

  return walls === room.walls ? room : { ...room, walls, outline }
}

/* ------------------------------------------------------------------ */
/* 2. The map of the walls                                             */
/* ------------------------------------------------------------------ */

interface Segment {
  start: FloorPlanPoint
  end: FloorPlanPoint
  /** The wall's place in the tidied room; -1 for an edge of the outline that is no wall. */
  wall: number
}

interface Stretch {
  /** The corners it goes between, in the segment's direction. */
  from: number
  to: number
  wall: number
  /** The shares of the segment it covers. */
  low: number
  high: number
  /** Its number along its segment, from the start. */
  order: number
}

interface WallMap {
  corners: FloorPlanPoint[]
  stretches: Stretch[]
  /** Per stretch: is it part of the map the faces are found in? */
  live: boolean[]
}

const wallMap = (room: FloorPlanRoom): WallMap => {
  const walls = room.walls
  const segments: Segment[] = longestFirst(walls).map((wall) => ({ start: walls[wall].start, end: walls[wall].end, wall }))
  const wallCount = segments.length

  // The edges of the outline no wall stands along.
  room.outline.forEach((corner, index) => {
    const next = room.outline[(index + 1) % room.outline.length]
    const middle = { x: (corner.x + next.x) / 2, y: (corner.y + next.y) / 2 }
    const covered = segments.slice(0, wallCount).some((segment) => distanceToSegment(middle, segment.start, segment.end).distance <= ROOMS_JOIN_TOLERANCE + EPSILON)

    if (room.outline.length >= 2 && hasLength({ start: corner, end: next }) && !covered) {
      segments.push({ start: corner, end: next, wall: -1 })
    }
  })

  // a. Corners.
  const corners: FloorPlanPoint[] = []
  const nearestCorner = (point: FloorPlanPoint): number => {
    let best = -1
    let nearest = ROOMS_JOIN_TOLERANCE + EPSILON

    corners.forEach((corner, index) => {
      const away = gap(point, corner)

      if (away <= ROOMS_JOIN_TOLERANCE + EPSILON && (best === -1 || away < nearest)) {
        best = index
        nearest = away
      }
    })

    return best
  }
  const cornerAt = (point: FloorPlanPoint): number => {
    const near = nearestCorner(point)

    return near === -1 ? corners.push({ x: point.x, y: point.y }) - 1 : near
  }
  const ends = segments.map((segment) => {
    const start = cornerAt(segment.start)

    return [start, cornerAt(segment.end)]
  })
  const divided: number[][] = segments.map(() => [])
  const divide = (segment: number, corner: number): void => {
    if (!ends[segment].includes(corner) && !divided[segment].includes(corner)) {
      divided[segment].push(corner)
    }
  }

  // b. Ends standing on a wall.
  for (let corner = 0, count = corners.length; corner < count; corner += 1) {
    const place = corners[corner]
    let stands = false

    for (let index = 0; index < segments.length; index += 1) {
      const segment = segments[index]
      const hit = ends[index].includes(corner) ? null : distanceToSegment(place, segment.start, segment.end)

      if (hit === null || hit.distance > ROOMS_JOIN_TOLERANCE + EPSILON) {
        continue
      }

      divide(index, corner)

      if (!stands) {
        stands = true
        corners[corner] = { x: segment.start.x + (segment.end.x - segment.start.x) * hit.share, y: segment.start.y + (segment.end.y - segment.start.y) * hit.share }
      }
    }
  }

  // c. Crossings.
  for (let first = 0; first < segments.length; first += 1) {
    for (let second = first + 1; second < segments.length; second += 1) {
      const a = segments[first]
      const b = segments[second]
      const rx = a.end.x - a.start.x
      const ry = a.end.y - a.start.y
      const sx = b.end.x - b.start.x
      const sy = b.end.y - b.start.y
      const cross = rx * sy - ry * sx

      if (Math.abs(cross) <= EPSILON) {
        continue
      }

      const t = ((b.start.x - a.start.x) * sy - (b.start.y - a.start.y) * sx) / cross
      const u = ((b.start.x - a.start.x) * ry - (b.start.y - a.start.y) * rx) / cross

      if (t <= EPSILON || t >= 1 - EPSILON || u <= EPSILON || u >= 1 - EPSILON) {
        continue
      }

      const corner = cornerAt({ x: a.start.x + rx * t, y: a.start.y + ry * t })

      divide(first, corner)
      divide(second, corner)
    }
  }

  // d. On the grid; corners at the same place are one.
  const same: number[] = []

  corners.forEach((corner, index) => {
    corners[index] = { x: snap(corner.x), y: snap(corner.y) }
    same.push(corners.findIndex((other) => other.x === corners[index].x && other.y === corners[index].y))
  })

  // e. Stretches.
  const stretches: Stretch[] = []
  const live: boolean[] = []
  const taken = new Set<string>()

  segments.forEach((segment, index) => {
    const dx = segment.end.x - segment.start.x
    const dy = segment.end.y - segment.start.y
    const shareOf = (corner: number): number =>
      Math.max(0, Math.min(1, ((corners[corner].x - segment.start.x) * dx + (corners[corner].y - segment.start.y) * dy) / (dx * dx + dy * dy)))
    const along = [
      { corner: ends[index][0], share: 0 },
      ...divided[index].map((corner) => ({ corner, share: shareOf(corner) })).sort((left, right) => left.share - right.share || left.corner - right.corner),
      { corner: ends[index][1], share: 1 },
    ]
    let order = 0

    for (let step = 0; step + 1 < along.length; step += 1) {
      const from = same[along[step].corner]
      const to = same[along[step + 1].corner]

      if (from === to) {
        continue
      }

      const key = from < to ? `${from}:${to}` : `${to}:${from}`

      stretches.push({ from, to, wall: segment.wall, low: along[step].share, high: along[step + 1].share, order })
      live.push(!taken.has(key))
      taken.add(key)
      order += 1
    }
  })

  return { corners, stretches, live }
}

/* ------------------------------------------------------------------ */
/* 3. The enclosed floors                                              */
/* ------------------------------------------------------------------ */

interface Face {
  /** The corners, in walking order. */
  corners: number[]
  stretches: number[]
}

const enclosedFaces = (map: WallMap): Face[] => {
  const { corners, stretches } = map
  const live = [...map.live]
  // A side is a stretch walked one way: stretch × 2 along it, + 1 against it.
  const tail = (side: number): number => (side % 2 === 0 ? stretches[side >> 1].from : stretches[side >> 1].to)
  const head = (side: number): number => (side % 2 === 0 ? stretches[side >> 1].to : stretches[side >> 1].from)
  const angle = (side: number): number => Math.atan2(corners[head(side)].y - corners[tail(side)].y, corners[head(side)].x - corners[tail(side)].x)

  for (;;) {
    // What leads nowhere.
    for (let pruned = true; pruned; ) {
      pruned = false

      const meets = corners.map(() => 0)

      stretches.forEach((stretch, index) => {
        if (live[index]) {
          meets[stretch.from] += 1
          meets[stretch.to] += 1
        }
      })
      stretches.forEach((stretch, index) => {
        if (live[index] && (meets[stretch.from] === 1 || meets[stretch.to] === 1)) {
          live[index] = false
          pruned = true
        }
      })
    }

    const leaving: number[][] = corners.map(() => [])

    stretches.forEach((stretch, index) => {
      if (live[index]) {
        leaving[stretch.from].push(index * 2)
        leaving[stretch.to].push(index * 2 + 1)
      }
    })
    leaving.forEach((sides) => sides.sort((left, right) => angle(left) - angle(right) || left - right))

    const faceOf: number[] = stretches.flatMap(() => [-1, -1])
    const faces: Face[] = []

    for (let first = 0; first < faceOf.length; first += 1) {
      if (!live[first >> 1] || faceOf[first] !== -1) {
        continue
      }

      const face: Face = { corners: [], stretches: [] }

      for (let side = first; faceOf[side] === -1; ) {
        faceOf[side] = faces.length
        face.corners.push(tail(side))
        face.stretches.push(side >> 1)

        const sides = leaving[head(side)]
        const back = sides.indexOf(side ^ 1)

        side = sides[(back + sides.length - 1) % sides.length]
      }

      faces.push(face)
    }

    // What encloses nothing: the same face on both sides.
    let bridges = false

    stretches.forEach((_, index) => {
      if (live[index] && faceOf[index * 2] === faceOf[index * 2 + 1]) {
        live[index] = false
        bridges = true
      }
    })

    if (bridges) {
      continue
    }

    // The parts of the map that are not connected: only the one with the largest outside counts.
    const part: number[] = corners.map(() => -1)
    let parts = 0

    stretches.forEach((stretch, index) => {
      if (!live[index] || part[stretch.from] !== -1) {
        return
      }

      const waiting = [stretch.from]

      part[stretch.from] = parts

      while (waiting.length > 0) {
        const corner = waiting.pop() as number

        for (const side of leaving[corner]) {
          if (part[head(side)] === -1) {
            part[head(side)] = parts
            waiting.push(head(side))
          }
        }
      }

      parts += 1
    })

    const areas = faces.map((face) => signedArea(face.corners.map((corner) => corners[corner])))
    const outside: number[] = Array.from({ length: parts }, () => 0)

    faces.forEach((face, index) => {
      if (areas[index] < 0) {
        outside[part[face.corners[0]]] += -areas[index]
      }
    })

    let largest = -1

    outside.forEach((area, index) => {
      if (largest === -1 || area > outside[largest]) {
        largest = index
      }
    })

    return faces.filter((face, index) => areas[index] > 0 && part[face.corners[0]] === largest)
  }
}

/* ------------------------------------------------------------------ */
/* 4. Which floors are rooms                                           */
/* ------------------------------------------------------------------ */

interface EnclosedRoom {
  outline: FloorPlanPoint[]
  area: number
  stretches: number[]
}

interface Enclosed {
  /** The room after `tidyWalls`. */
  room: FloorPlanRoom
  map: WallMap
  /** The rooms, the largest first. */
  rooms: EnclosedRoom[]
}

const perimeterOf = (outline: readonly FloorPlanPoint[]): number => outline.reduce((sum, corner, index) => sum + gap(corner, outline[(index + 1) % outline.length]), 0)

const enclosed = (source: FloorPlanRoom): Enclosed => {
  const room = tidyWalls(source)
  const map = wallMap(room)
  const turn = signedArea(room.outline)
  const rooms: EnclosedRoom[] = []

  for (const face of enclosedFaces(map)) {
    const walked = face.corners.map((corner) => ({ x: map.corners[corner].x, y: map.corners[corner].y }))
    // A face is walked with a positive area; the original outline decides which way the room's goes.
    const tidied = tidyOutline(turn < 0 ? walked.reverse() : walked)
    let first = 0

    tidied.forEach((corner, index) => {
      if (corner.x < tidied[first].x || (corner.x === tidied[first].x && corner.y < tidied[first].y)) {
        first = index
      }
    })

    const outline = [...tidied.slice(first), ...tidied.slice(0, first)]
    const area = polygonArea(outline)

    if (outline.length >= 3 && area >= ENCLOSED_ROOM_MIN_AREA - EPSILON && area >= ENCLOSED_ROOM_MIN_WIDTH * perimeterOf(outline) - EPSILON) {
      rooms.push({ outline, area, stretches: face.stretches })
    }
  }

  // Stable: rooms that are alike in everything stay in the order their faces were found.
  rooms.sort((left, right) => right.area - left.area || left.outline[0].x - right.outline[0].x || left.outline[0].y - right.outline[0].y)

  return { room, map, rooms }
}

/** How many rooms the walls of the room enclose: 0 or 1 for a room that is one room already. Cheaper than dividing it. */
export const enclosedRoomCount = (room: FloorPlanRoom): number => enclosed(room).rooms.length

/* ------------------------------------------------------------------ */
/* 6. Each room                                                        */
/* ------------------------------------------------------------------ */

export interface DivideRoomOptions {
  /**
   * The name each new room gets: 1–120 characters. `index` counts the new
   * rooms from 1, in the order they come out (the room that keeps the id is
   * not counted). The text comes from the caller (the language files).
   */
  name: (index: number) => string
  /** Makes the ids of the new rooms, walls and openings. */
  newId?: () => string
}

/** A piece of a wall in one room: the shares of the wall it covers, and the corners it goes between. */
interface WallPiece {
  wall: number
  low: number
  high: number
  start: FloorPlanPoint
  end: FloorPlanPoint
}

/**
 * The rooms the walls of the room enclose, the largest first — see the top
 * of this file. The largest keeps the id. A room that cannot be divided is
 * given back alone, as it is: `[room]`.
 */
export const roomsWithin = (source: FloorPlanRoom, options: DivideRoomOptions): FloorPlanRoom[] => {
  const { room, map, rooms } = enclosed(source)
  const newId = options.newId ?? newFloorPlanId

  if (rooms.length < 2) {
    return [source]
  }

  const names = rooms.map((_, index) => (index === 0 ? room.name : options.name(index).trim()))

  if (names.some((name, index) => index > 0 && (name.length < 1 || name.length > ROOM_NAME_MAX_LENGTH)) || rooms.some((part) => part.outline.length > ROOM_MAX_OUTLINE_POINTS)) {
    return [source]
  }

  /** The room a place belongs to: the first whose floor it is on, otherwise the one whose outline is nearest. */
  const roomOf = (place: FloorPlanPoint): number => {
    const inside = rooms.findIndex((part) => isInside(place, part.outline))

    if (inside !== -1) {
      return inside
    }

    let best = 0
    let nearest = Number.POSITIVE_INFINITY

    rooms.forEach((part, index) => {
      part.outline.forEach((corner, edge) => {
        const away = distanceToSegment(place, corner, part.outline[(edge + 1) % part.outline.length]).distance

        if (away < nearest) {
          best = index
          nearest = away
        }
      })
    })

    return best
  }
  const middleOf = (start: FloorPlanPoint, end: FloorPlanPoint): FloorPlanPoint => ({ x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 })

  // Per wall: its stretches along it, and the rooms each one is in.
  const along: number[][] = room.walls.map(() => [])
  const owners: number[][] = map.stretches.map(() => [])

  map.stretches.forEach((stretch, index) => {
    if (stretch.wall >= 0) {
      along[stretch.wall].push(index)
    }
  })
  rooms.forEach((part, index) => {
    for (const stretch of part.stretches) {
      if (!owners[stretch].includes(index)) {
        owners[stretch].push(index)
      }
    }
  })

  const pieces: WallPiece[][] = rooms.map(() => [])

  room.walls.forEach((wall, wallIndex) => {
    const list = along[wallIndex]

    // A wall that is no stretch of the map: as it stands, to the room its middle is in.
    if (list.length === 0) {
      const start = { x: snap(wall.start.x), y: snap(wall.start.y) }
      const end = { x: snap(wall.end.x), y: snap(wall.end.y) }

      pieces[roomOf(middleOf(start, end))].push({ wall: wallIndex, low: 0, high: 1, start, end })

      return
    }

    // The runs that are in no room's face, each to the room its middle is in.
    for (let first = 0; first < list.length; first += 1) {
      if (owners[list[first]].length > 0) {
        continue
      }

      let last = first

      while (last + 1 < list.length && owners[list[last + 1]].length === 0) {
        last += 1
      }

      const owner = roomOf(middleOf(map.corners[map.stretches[list[first]].from], map.corners[map.stretches[list[last]].to]))

      for (let index = first; index <= last; index += 1) {
        owners[list[index]].push(owner)
      }

      first = last
    }

    // In each room: the stretches that follow each other are one wall.
    rooms.forEach((_, roomIndex) => {
      for (let first = 0; first < list.length; first += 1) {
        if (!owners[list[first]].includes(roomIndex)) {
          continue
        }

        let last = first

        while (last + 1 < list.length && owners[list[last + 1]].includes(roomIndex)) {
          last += 1
        }

        const from = map.stretches[list[first]]
        const to = map.stretches[list[last]]

        pieces[roomIndex].push({ wall: wallIndex, low: from.low, high: to.high, start: map.corners[from.from], end: map.corners[to.to] })
        first = last
      }
    })
  })

  // Where each opening sits: the wall, and the share of it the opening's middle is at.
  const seats = room.openings.map((opening) => {
    const seat = openingSeat(room, opening)

    return seat === null
      ? null
      : { wall: room.walls.indexOf(seat.wall), share: distanceToSegment(middleOf(opening.start, opening.end), seat.wall.start, seat.wall.end).share }
  })
  const openingRooms = room.openings.map((opening, index) => {
    const seat = seats[index]
    const sitting =
      seat === null
        ? []
        : rooms.map((_, roomIndex) => roomIndex).filter((roomIndex) => pieces[roomIndex].some((piece) => piece.wall === seat.wall && seat.share >= piece.low - EPSILON && seat.share <= piece.high + EPSILON))

    return sitting.length > 0 ? sitting : [roomOf(middleOf(opening.start, opening.end))]
  })
  const objectRooms = room.objects.map((object) => roomOf(object.center))

  if (
    rooms.some(
      (_, index) =>
        pieces[index].length > ROOM_MAX_WALLS ||
        openingRooms.filter((list) => list.includes(index)).length > ROOM_MAX_OPENINGS ||
        objectRooms.filter((owner) => owner === index).length > ROOM_MAX_OBJECTS,
    )
  ) {
    return [source]
  }

  return rooms.map((part, index) => {
    const id = index === 0 ? room.id : newId()
    const kept = new Set<number>()
    const walls = pieces[index].map((piece) => {
      const wall = room.walls[piece.wall]
      const keepsId = index === 0 && !kept.has(piece.wall)
      const pieceId = keepsId ? wall.id : newId()
      const start = { x: piece.start.x, y: piece.start.y }
      const end = { x: piece.end.x, y: piece.end.y }

      kept.add(piece.wall)

      return piece.low <= 0 && piece.high >= 1 ? { ...wall, id: pieceId, start, end } : { ...wallSlice(wall, piece.low, piece.high, pieceId), start, end }
    })
    const openings: FloorPlanOpening[] = room.openings.flatMap((opening, at) => (openingRooms[at].includes(index) ? [index === 0 ? opening : { ...opening, id: newId() }] : []))
    const built: FloorPlanRoom = {
      ...room,
      id,
      name: names[index],
      category: index === 0 ? room.category : null,
      outline: part.outline,
      walls,
      openings,
      objects: room.objects.filter((_, at) => objectRooms[at] === index),
      ...layersInPart(room, index, roomOf),
    }

    return { ...built, measurements: { ...room.measurements, ...roomMeasurements(built) } }
  })
}

/**
 * Can the room be divided into the rooms its walls enclose? True when
 * `divideRoom` would divide it — `plan`, when given, is the plan the room is
 * in, and its limit on rooms counts too.
 */
export const canDivideRoom = (room: FloorPlanRoom, plan?: FloorPlanDocument | null): boolean => {
  let next = 0
  const rooms = roomsWithin(room, { name: () => 'x', newId: () => `x-${(next += 1)}` })

  return rooms.length >= 2 && (plan?.rooms.length ?? 1) - 1 + rooms.length <= PLAN_MAX_ROOMS
}

/**
 * Divides a room into the rooms its walls enclose (see the top of this
 * file): the largest keeps the id, name, category and colours, the others
 * are new, and they stand where the room stood, the largest first. A room
 * whose walls enclose fewer than two rooms, or a plan that would get more
 * rooms than a plan can have, is not divided: the plan is the same object.
 */
export const divideRoom = <P extends FloorPlanDocument>(plan: P, roomId: string, options: DivideRoomOptions): P => {
  const room = plan.rooms.find((candidate) => candidate.id === roomId)
  const count = room === undefined ? 0 : enclosedRoomCount(room)

  if (room === undefined || count < 2 || plan.rooms.length - 1 + count > PLAN_MAX_ROOMS) {
    return plan
  }

  const rooms = roomsWithin(room, options)

  return rooms.length < 2 ? plan : { ...plan, rooms: plan.rooms.flatMap((candidate) => (candidate.id === roomId ? rooms : [candidate])) }
}
