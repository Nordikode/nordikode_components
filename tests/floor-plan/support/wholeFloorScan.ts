import type { FloorPlanDocument, FloorPlanRoom } from '../../../src/floor-plan/model'
import scan from './wholeFloorScan.json'

/**
 * One LiDAR scan of a whole floor, stored as ONE room (SIGN-2263): 77 m²,
 * 23 walls of which 9 stand inside the floor, 10 doors, 9 windows and 32
 * objects. The walls enclose four rooms.
 *
 * `wholeFloorScan.json` is the room as the cases service stores it (snake
 * case), mirrored and with new ids. The Sign app carries the same file, byte
 * for byte, so it is never edited here: the keys are turned into the room
 * document's (camel case) when it is read.
 */
const camel = (key: string): string => key.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase())

const camelCased = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value.map(camelCased)
  }

  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, inner]) => [camel(key), camelCased(inner)]))
  }

  return value
}

export const wholeFloorRoom = (): FloorPlanRoom => camelCased(scan.room) as FloorPlanRoom

export const wholeFloorPlan = (): FloorPlanDocument => ({ rooms: [wholeFloorRoom()] })
