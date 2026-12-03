// @vitest-environment happy-dom
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import FloorPlanDrawing from '../../src/floor-plan/FloorPlanDrawing.vue'
import { buildFloorPlan3d } from '../../src/floor-plan/floorPlan3d'
import { mergeRooms, moveCorner, setWallLength, splitRoom } from '../../src/floor-plan/floorPlanEditing'
import {
  addLayerPoint,
  addLayerRun,
  addLayerZone,
  addLayerZoneOnWall,
  addLayerZoneOnWholeSurface,
  CATALOG_LAYERS,
  deleteLayerElement,
  FLOOR_PLAN_LAYER_LISTS,
  hitLayerElement,
  layerCounts,
  layerTone,
  layerTypes,
  layersUsed,
  moveLayerElement,
  pointGlyph,
  roomPoints,
  roomRuns,
  roomZones,
  updateLayerElement,
  zoneArea,
} from '../../src/floor-plan/floorPlanLayers'
import { floorPlanLayerTexts, layerElementName } from '../../src/floor-plan/floorPlanLayerTexts'
import { toFloorPlanRoomInput, type FloorPlanDocument, type FloorPlanRoom } from '../../src/floor-plan/model'
import { sketchMarks } from '../../src/floor-plan/sketchMarks'
import { useFloorPlanEditor } from '../../src/floor-plan/useFloorPlanEditor'
import { bathroom, floorPlan, kitchen } from './support/floorPlanFixture'
import { flush, mountWithApp } from './support/mount'

// The trades' layers on a room (SIGN-2034): points, runs and zones drawn on
// top of the room. The rules are the server's (`FloorPlanLayers` and
// `SketchLayerEditing` in PHP), and the answers below are the ones its tests
// have: the same bathroom, the same moves, the same numbers.

/** The catalogue is the server's file, byte for byte (`nordikode/floor-plan`, `resources/layers.json`). Changed there, it is copied here and the number follows. */
const CATALOG_SHA256 = 'f5fca752216190bf58aba2b4c85ed1175fa63e82e41097713b393c3ab1f4f57a'

const element = (id: string, layer: string, type: string | null, label: string | null = null) => ({ id, layer, type, label })

/** The fixture's bathroom (2.4 × 2.6 m) with a socket and tiles on the north wall, a floor drain, a pipe along the north wall and a waste pipe in the floor. */
const layeredBathroom = (): FloorPlanRoom => ({
  ...bathroom(),
  points: [
    { ...element('point-socket', 'electrical', 'socket_double'), position: { x: 1.5, y: 0 }, mount: 'wall', height: 0.3 },
    { ...element('point-drain', 'plumbing', 'floor_drain'), position: { x: 1.2, y: 1.3 }, mount: 'floor', height: null },
  ],
  runs: [
    { ...element('run-water', 'plumbing', 'water_pipe_cold'), path: [{ x: 0.2, y: 0 }, { x: 2.2, y: 0 }], mount: 'wall', height: 0.5, length: 2 },
    { ...element('run-waste', 'plumbing', 'waste_pipe'), path: [{ x: 0.2, y: 0 }, { x: 1.2, y: 1.3 }], mount: 'floor', height: null, length: 1.64 },
  ],
  zones: [{ ...element('zone-tiles', 'tiling', 'tiles'), surface: 'wall', outline: null, start: { x: 0, y: 0 }, end: { x: 2.4, y: 0 }, bottom: 0, top: 1.2, area: 2.88 }],
})

const planOf = (...rooms: FloorPlanRoom[]): FloorPlanDocument => ({ rooms })

describe('the catalogue and the symbols', () => {
  it('is the server’s file, byte for byte', () => {
    const file = resolve(process.cwd(), 'src/floor-plan/floorPlanLayers.json')

    expect(createHash('sha256').update(readFileSync(file)).digest('hex')).toBe(CATALOG_SHA256)
  })

  it('has a name in every language and a symbol for every point type', () => {
    const files = import.meta.glob<Record<string, Record<string, string>>>('../../src/floor-plan/texts/layers/*.json', { eager: true, import: 'default' })

    expect(Object.keys(files).length).toBeGreaterThan(0)

    for (const [path, texts] of Object.entries(files)) {
      for (const list of FLOOR_PLAN_LAYER_LISTS) {
        expect(Object.keys(texts[list]).sort(), `${path} ${list}`).toEqual([...layerTypes(list)].sort())
      }
    }

    const custom = pointGlyph(null)

    for (const type of layerTypes('points')) {
      expect(pointGlyph(type), type).not.toBe(custom)
    }

    // A type nobody knows is drawn as a point of its own, never guessed.
    expect(pointGlyph('stikkontakt')).toBe(custom)
  })

  it('gives a trade the same colour in every drawing', () => {
    expect(CATALOG_LAYERS).toEqual(['electrical', 'plumbing', 'ventilation', 'hvac_cooling', 'carpentry', 'tiling', 'painting', 'flooring', 'demolition'])
    expect(new Set(CATALOG_LAYERS.map(layerTone)).size).toBe(CATALOG_LAYERS.length)
    // A trade the catalogue has no types for still has one colour, always the same.
    expect(layerTone('roofing')).toBe(layerTone('roofing'))
    expect(layerTone('roofing')).toMatch(/^#[0-9a-f]{6}$/)
  })

  it('names an element by its type, then by the text the person wrote', () => {
    const texts = floorPlanLayerTexts('no')

    expect(layerElementName(texts, 'point', { type: 'floor_drain', label: 'ved dusjen' })).toBe('Sluk')
    expect(layerElementName(texts, 'run', { type: null, label: 'Trekkerør til lader' })).toBe('Trekkerør til lader')
    expect(layerElementName(texts, 'zone', { type: null, label: null })).toBe('Egen sone')
  })
})

describe('drawing in a layer', () => {
  it('puts a point on the wall it is pressed near, at its type’s usual height', () => {
    const room = addLayerPoint(bathroom(), element('p1', 'electrical', 'socket'), { x: 1.23, y: 0.2 })

    expect(roomPoints(room)).toEqual([{ id: 'p1', layer: 'electrical', type: 'socket', label: null, position: { x: 1.23, y: 0 }, mount: 'wall', height: 0.3 }])
  })

  it('leaves a floor drain where it is pressed, also near a wall', () => {
    const room = addLayerPoint(bathroom(), element('p1', 'plumbing', 'floor_drain'), { x: 0.1, y: 1.3 })

    expect(roomPoints(room)[0]).toMatchObject({ position: { x: 0.1, y: 1.3 }, mount: 'floor', height: null })
  })

  it('needs a type from the right list, or a text', () => {
    const room = bathroom()

    expect(addLayerPoint(room, element('p1', 'electrical', null), { x: 1, y: 1 })).toBe(room)
    // A run type is not a point type: without a text there is nothing to call it.
    expect(addLayerPoint(room, element('p1', 'electrical', 'cable'), { x: 1, y: 1 })).toBe(room)
    expect(roomPoints(addLayerPoint(room, element('p1', 'plumbing', null, ' Stoppekran '), { x: 1, y: 1 }))[0]).toMatchObject({ type: null, label: 'Stoppekran' })
  })

  it('measures a run and a zone as the server does', () => {
    let room = addLayerRun(bathroom(), element('r1', 'plumbing', 'waste_pipe'), [{ x: 0, y: 0 }, { x: 2.4, y: 0 }, { x: 2.4, y: 1 }])

    expect(roomRuns(room)[0].length).toBe(3.4)

    room = addLayerZone(room, element('z1', 'electrical', 'underfloor_heating'), 'floor', [{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 1.5 }, { x: 0, y: 1.5 }])
    expect(roomZones(room)[0].area).toBe(3)

    // The south wall has the door: 2.4 m × 1.2 m of tiles, less the 0.8 m of the door.
    room = addLayerZoneOnWall(room, element('z2', 'tiling', 'tiles'), 'bad-s')
    expect(roomZones(room)[1]).toMatchObject({ surface: 'wall', bottom: 0, top: 1.2, area: 1.92 })

    // An opening on another wall takes nothing.
    expect(zoneArea({ surface: 'wall', outline: null, start: { x: 0, y: 0 }, end: { x: 2.4, y: 0 }, bottom: 0, top: 2 }, bathroom().openings)).toBeCloseTo(4.8)

    room = addLayerZoneOnWholeSurface(room, element('z3', 'painting', 'paint'), 'ceiling')
    expect(roomZones(room)[2]).toMatchObject({ surface: 'ceiling', area: 6.24 })
  })

  it('changes and removes an element, and never leaves one that is nothing', () => {
    const room = layeredBathroom()

    expect(roomPoints(updateLayerElement(room, 'point', 'point-socket', { height: 1.1, layer: 'carpentry' }))[0]).toMatchObject({ height: 1.1, layer: 'carpentry', type: 'socket_double' })
    // Neither a type nor a text: the change is not made.
    expect(updateLayerElement(room, 'point', 'point-socket', { type: null })).toBe(room)
    expect(roomZones(updateLayerElement(room, 'zone', 'zone-tiles', { top: 2 }))[0]).toMatchObject({ bottom: 0, top: 2 })
    // The top stays above the bottom.
    expect(roomZones(updateLayerElement(room, 'zone', 'zone-tiles', { bottom: 1.5 }))[0]).toMatchObject({ bottom: 1.5, top: 1.51 })
    expect(roomRuns(deleteLayerElement(room, 'run', 'run-water')).map((run) => run.id)).toEqual(['run-waste'])
  })

  it('keeps a point on a wall on a wall when it is dragged, and moves a run as a whole', () => {
    const room = layeredBathroom()

    expect(roomPoints(moveLayerElement(room, 'point', 'point-socket', { x: 2.3, y: 1.4 }))[0].position).toEqual({ x: 2.4, y: 1.4 })
    expect(roomRuns(moveLayerElement(room, 'run', 'run-water', { x: 1.2, y: 0.5 }))[0].path).toEqual([{ x: 0.2, y: 0.5 }, { x: 2.2, y: 0.5 }])
    // A zone on a wall follows its wall; it is not dragged.
    expect(moveLayerElement(room, 'zone', 'zone-tiles', { x: 1, y: 1 })).toBe(room)
  })
})

describe('what happens to the layers when the room changes shape', () => {
  it('lets what sits on a wall follow the wall, and leaves the rest', () => {
    // The north-east corner goes 0.6 m north: the north wall turns, the east wall gets longer.
    const room = moveCorner(layeredBathroom(), 1, { x: 2.4, y: -0.6 })

    expect(roomPoints(room)[1].position).toEqual({ x: 1.2, y: 1.3 })
    // In the corner: the zone's end goes where the corner goes.
    expect(roomZones(room)[0]).toMatchObject({ start: { x: 0, y: 0 }, end: { x: 2.4, y: -0.6 } })
    // The socket keeps its 1.5 m from the wall's start, on the wall's new line.
    const socket = roomPoints(room)[0].position
    expect(Math.hypot(socket.x, socket.y)).toBeCloseTo(1.5, 1)
    expect(socket.y).toBeLessThan(0)
    // The waste pipe lies in the floor and stays.
    expect(roomRuns(room)[1].path).toEqual([{ x: 0.2, y: 0 }, { x: 1.2, y: 1.3 }])
  })

  it('never puts a point past the end of a wall that got shorter', () => {
    const room = setWallLength(layeredBathroom(), 'bad-n', 1)

    expect(roomPoints(room)[0].position).toEqual({ x: 1, y: 0 })
  })

  it('gives every element to the part of a divided room it lies in', () => {
    const plan = splitRoom(planOf(layeredBathroom()), 'room-bad', { x: 0, y: 1 }, { x: 2.4, y: 1 }, { name: 'Bad 2', roomId: 'room-new' })

    expect(plan.rooms).toHaveLength(2)

    const north = plan.rooms.find((room) => Math.max(...room.outline.map((corner) => corner.y)) <= 1) as FloorPlanRoom
    const south = plan.rooms.find((room) => room !== north) as FloorPlanRoom

    expect(roomPoints(north).map((point) => point.type)).toEqual(['socket_double'])
    expect(roomZones(north).map((zone) => zone.type)).toEqual(['tiles'])
    expect(roomRuns(north).map((run) => run.type)).toEqual(['water_pipe_cold', 'waste_pipe'])
    expect(roomPoints(south).map((point) => point.type)).toEqual(['floor_drain'])
    expect(roomRuns(south)).toEqual([])
    expect(roomZones(south)).toEqual([])
  })

  it('keeps the elements of both rooms that become one', () => {
    const other: FloorPlanRoom = { ...kitchen(), points: [{ ...element('point-hood', 'ventilation', 'kitchen_hood'), position: { x: 4, y: 0 }, mount: 'wall', height: 1.6 }] }
    const plan = mergeRooms(planOf(layeredBathroom(), other), 'room-bad', other.id)

    expect(plan.rooms).toHaveLength(1)
    expect(roomPoints(plan.rooms[0]).map((point) => point.type)).toEqual(['socket_double', 'floor_drain', 'kitchen_hood'])
    expect(roomRuns(plan.rooms[0])).toHaveLength(2)
    expect(roomZones(plan.rooms[0])).toHaveLength(1)
  })
})

describe('saving', () => {
  it('sends the lists a room has, and none for a room read without them', () => {
    expect(Object.keys(toFloorPlanRoomInput(bathroom()))).not.toContain('points')

    const input = toFloorPlanRoomInput(layeredBathroom())

    expect(input.points).toHaveLength(2)
    // The server computes the measures: they are not what is saved.
    expect(input.runs?.[0].length).toBeNull()
    expect(input.zones?.[0].area).toBeNull()
    // A list that is empty is sent: that is how the last element is removed.
    expect(toFloorPlanRoomInput({ ...bathroom(), points: [] }).points).toEqual([])
  })
})

describe('the editor', () => {
  const editorWith = (room: FloorPlanRoom = bathroom()) => {
    const editor = useFloorPlanEditor()

    editor.load(planOf(room))

    return editor
  }

  it('draws a point per press while the tool is on, each one step to undo', () => {
    const editor = editorWith()

    editor.startTool({ kind: 'point', layer: 'electrical', type: 'socket' })
    editor.placeAt({ x: 1, y: 0.05 })
    editor.placeAt({ x: 2, y: 0.05 })

    expect(editor.activeLayer.value).toBe('electrical')
    expect(roomPoints(editor.plan.value!.rooms[0])).toHaveLength(2)
    expect(editor.selection.value).toMatchObject({ kind: 'point', roomId: 'room-bad' })
    expect(editor.tool.value).not.toBeNull()

    editor.undo()
    expect(roomPoints(editor.plan.value!.rooms[0])).toHaveLength(1)
    expect(editor.dirty.value).toBe(true)
  })

  it('draws a run place by place and finishes it when it has two', () => {
    const editor = editorWith()

    editor.startTool({ kind: 'run', layer: 'plumbing', type: 'waste_pipe' })
    editor.placeAt({ x: 0.2, y: 0.2 })
    expect(editor.finishTool()).toBe(false)

    editor.placeAt({ x: 2, y: 0.2 })
    editor.placeAt({ x: 2, y: 2 })
    editor.undoToolPlace()
    expect(editor.tool.value?.path).toHaveLength(2)
    expect(editor.finishTool()).toBe(true)

    expect(roomRuns(editor.plan.value!.rooms[0])[0]).toMatchObject({ type: 'waste_pipe', length: 1.8 })
    // The tool stays on for the next run, with nothing drawn yet.
    expect(editor.tool.value?.path).toEqual([])
  })

  it('puts a zone on the wall that is pressed, and on the whole floor of a room', () => {
    const editor = editorWith()

    editor.startTool({ kind: 'zone', layer: 'tiling', type: 'tiles', surface: 'wall' })
    editor.placeAt({ x: 1.2, y: 2.5 })
    expect(roomZones(editor.plan.value!.rooms[0])[0]).toMatchObject({ surface: 'wall', start: { x: 2.4, y: 2.6 }, end: { x: 0, y: 2.6 } })

    editor.addZoneOnWholeSurface('room-bad', { layer: 'flooring', type: 'flooring' }, 'floor')
    expect(roomZones(editor.plan.value!.rooms[0])[1]).toMatchObject({ surface: 'floor', area: 6.24 })
  })

  it('drags, nudges, changes and removes the selected element', () => {
    const editor = editorWith(layeredBathroom())
    const drain = { kind: 'point' as const, roomId: 'room-bad', elementId: 'point-drain' }

    editor.drag({ selection: drain, to: { x: 1, y: 1 } })
    editor.nudge({ selection: drain, dx: 0.01, dy: 0 })
    expect(roomPoints(editor.plan.value!.rooms[0])[1].position).toEqual({ x: 1.01, y: 1 })

    editor.updateLayerElement(drain, { label: 'Ved dusjen' })
    expect(roomPoints(editor.plan.value!.rooms[0])[1].label).toBe('Ved dusjen')

    editor.select(drain)
    editor.remove(drain)
    expect(roomPoints(editor.plan.value!.rooms[0]).map((point) => point.id)).toEqual(['point-socket'])
    expect(editor.selection.value).toEqual({ kind: 'room', roomId: 'room-bad' })
  })

  it('stops drawing in a layer that is hidden, and shows a layer that is drawn in', () => {
    const editor = editorWith()

    editor.startTool({ kind: 'point', layer: 'electrical', type: 'socket' })
    editor.toggleLayer('electrical')
    expect(editor.hiddenLayers.value).toEqual(['electrical'])
    expect(editor.tool.value).toBeNull()

    editor.startTool({ kind: 'point', layer: 'electrical', type: 'socket' })
    expect(editor.hiddenLayers.value).toEqual([])
  })
})

describe('the drawing', () => {
  const mount = async (plan: FloorPlanDocument, props: Record<string, unknown> = {}) => {
    const mounted = mountWithApp(FloorPlanDrawing, { plan, label: 'Skisse', locale: 'no', ...props })

    await flush()

    return mounted
  }

  it('draws every element with its name, in its layer’s colour', async () => {
    const { el } = await mount(planOf(layeredBathroom()))

    expect([...el.querySelectorAll('.fp-point title')].map((title) => title.textContent)).toEqual(['Dobbel stikkontakt', 'Sluk'])
    expect([...el.querySelectorAll('.fp-run title')].map((title) => title.textContent)).toEqual(['Kaldtvannsrør', 'Avløpsrør'])
    expect([...el.querySelectorAll('.fp-zone title')].map((title) => title.textContent)).toEqual(['Flis'])
    expect(el.querySelector('[data-run-id="run-waste"] .fp-run__line')?.getAttribute('stroke')).toBe(layerTone('plumbing'))
    expect(el.querySelector('[data-zone-id="zone-tiles"] .fp-zone__edge')?.getAttribute('stroke')).toBe(layerTone('tiling'))
  })

  it('draws nothing of a hidden layer, and nothing at all for a plan without layers', async () => {
    const { el } = await mount(planOf(layeredBathroom()), { hiddenLayers: ['plumbing'] })

    expect(el.querySelectorAll('.fp-point')).toHaveLength(1)
    expect(el.querySelectorAll('.fp-run')).toHaveLength(0)
    expect(el.querySelectorAll('.fp-zone')).toHaveLength(1)

    const plain = await mount(floorPlan())

    expect(plain.el.querySelectorAll('.fp-point, .fp-run, .fp-zone')).toHaveLength(0)
  })

  it('finds what a trade drew before the room under it, but not in a hidden layer', () => {
    const plan = planOf(layeredBathroom())

    expect(hitLayerElement(plan, { x: 1.2, y: 1.32 }, 0.05)).toEqual({ kind: 'point', roomId: 'room-bad', elementId: 'point-drain' })
    expect(hitLayerElement(plan, { x: 0.7, y: 0.65 }, 0.05)).toEqual({ kind: 'run', roomId: 'room-bad', elementId: 'run-waste' })
    expect(hitLayerElement(plan, { x: 0.7, y: 0.65 }, 0.05, new Set(['plumbing']))).toBeNull()
    expect(hitLayerElement(plan, { x: 2, y: 2 }, 0.05)).toBeNull()
  })

  it('where the drawing only picks, a press finds what a trade drew — and the room under a hidden layer (SIGN-2036)', async () => {
    const numbers = (text: string | null | undefined): number[] => (text ?? '').match(/-?\d+(\.\d+)?/g)?.map(Number) ?? []
    const pick = async (props: Record<string, unknown>) => {
      const selected: unknown[] = []
      const { el } = await mount(planOf(layeredBathroom()), { interactive: 'pick', onSelect: (selection: unknown) => selected.push(selection), ...props })
      const svg = el.querySelector<SVGSVGElement>('svg')!
      const [x, y, scale] = numbers(svg.querySelector('.fp-plan')?.getAttribute('transform'))

      // The floor drain, in the middle of the floor.
      svg.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 1, pointerType: 'mouse', clientX: 1.2 * scale + x, clientY: 1.3 * scale + y }))
      await flush()

      return { selected, svg }
    }

    expect((await pick({})).selected).toEqual([{ kind: 'point', roomId: 'room-bad', elementId: 'point-drain' }])
    expect((await pick({ hiddenLayers: ['plumbing'] })).selected).toEqual([{ kind: 'room', roomId: 'room-bad' }])

    // What the person pointed at is outlined like anything else they point at.
    const { svg } = await pick({ marks: { elements: {}, ghosts: [], attention: [], picked: ['point:point-drain', 'zone:zone-tiles'] } })

    expect([...svg.querySelectorAll('.fp-picked')].map((mark) => mark.getAttribute('data-picked'))).toEqual(['point:point-drain', 'zone:zone-tiles'])
  })

  it('marks a point a sketch has added and shows where a removed one sat', () => {
    const rooms = [layeredBathroom()]
    const baseRooms = [{ ...layeredBathroom(), points: [{ ...element('point-old', 'plumbing', 'stop_valve'), position: { x: 0.3, y: 2.3 }, mount: 'floor', height: null }] }]
    const marks = sketchMarks({
      rooms,
      baseRooms,
      changes: [
        { elementType: 'point', elementId: 'point-socket', roomId: 'room-bad', change: 'added' },
        { elementType: 'point', elementId: 'point-old', roomId: 'room-bad', change: 'removed' },
      ],
    })

    expect(marks.elements['point:point-socket']).toBe('added')
    expect(marks.ghosts).toEqual([{ key: 'point:point-old', change: 'removed', shape: { kind: 'box', center: { x: 0.3, y: 2.3 }, width: 0.3, depth: 0.3, rotation: 0 } }])
  })
})

describe('the plan as a whole', () => {
  it('lists the layers in use, the catalogue’s first, with how much each has', () => {
    const room: FloorPlanRoom = { ...layeredBathroom(), runs: [...roomRuns(layeredBathroom()), { ...element('r9', 'roofing', null, 'Takrenne'), path: [{ x: 0, y: 0 }, { x: 1, y: 0 }], mount: null, height: null, length: 1 }] }
    const plan = planOf(room)

    expect(layersUsed(plan)).toEqual(['electrical', 'plumbing', 'tiling', 'roofing'])
    expect(layerCounts(plan)).toEqual({ electrical: 1, plumbing: 3, tiling: 1, roofing: 1 })
  })

  it('has a marker in the 3D view for every element that is shown, and none unless asked', () => {
    const plan = planOf(layeredBathroom())
    const layerMeshesOf = (hidden?: string[]) => buildFloorPlan3d(plan, undefined, hidden === undefined ? {} : { layers: { hidden } }).meshes.filter((mesh) => mesh.kind === 'layer')

    expect(layerMeshesOf()).toEqual([])
    expect(layerMeshesOf([]).map((mesh) => mesh.id)).toEqual(['point-socket', 'point-drain', 'run-water', 'run-waste', 'zone-tiles'])
    expect(layerMeshesOf(['plumbing']).map((mesh) => mesh.id)).toEqual(['point-socket', 'zone-tiles'])
  })
})
