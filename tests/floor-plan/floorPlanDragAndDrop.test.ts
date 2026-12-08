// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import FloorPlan3dView from '../../src/floor-plan/FloorPlan3dView.vue'
import FloorPlanDrawing from '../../src/floor-plan/FloorPlanDrawing.vue'
import FloorPlanLayerPanel from '../../src/floor-plan/FloorPlanLayerPanel.vue'
import { pointSeatOf3dHit, selectionOf3dHit, type FloorPlan3dHit, type LayerPointSeat } from '../../src/floor-plan/floorPlan3dEditing'
import type { FloorPlanSelection } from '../../src/floor-plan/floorPlanEditing'
import { hasLayerDrag, LAYER_DRAG_TYPE, readLayerDrag, writeLayerDrag, type LayerDragElement } from '../../src/floor-plan/floorPlanLayerDrag'
import { roomPoints } from '../../src/floor-plan/floorPlanLayers'
import type { FloorPlanDocument, FloorPlanRoom } from '../../src/floor-plan/model'
import { useFloorPlanEditor } from '../../src/floor-plan/useFloorPlanEditor'
import { bathroom } from './support/floorPlanFixture'
import { flush, mountWithApp } from './support/mount'

// SIGN-2079: an element of a trade's layer is dragged from the palette and
// dropped where it sits — in the 2D drawing or on a wall in the 3D view, where
// the height is the one it was dropped at — and the 3D view is a place to
// work: a press selects, furniture and points are dragged, Delete removes.
// «Hvordan skal jeg kunne lage en stikkontakt over benkeplaten?» (Tommy, 02.12.2026).

/** The fixture's bathroom, 2.4 × 2.6 m: `bad-n` is the wall from (0, 0) to (2.4, 0). With a socket on it and a drain in the floor. */
const room = (): FloorPlanRoom => ({
  ...bathroom(),
  points: [
    { id: 'point-socket', layer: 'electrical', type: 'socket_double', label: null, position: { x: 1.5, y: 0 }, mount: 'wall', height: 0.3 },
    { id: 'point-drain', layer: 'plumbing', type: 'floor_drain', label: null, position: { x: 1.2, y: 1.3 }, mount: 'floor', height: null },
  ],
})

const plan = (): FloorPlanDocument => ({ rooms: [room()] })

const hit = (kind: FloorPlan3dHit['kind'], id: string | null, point: [number, number, number]): FloorPlan3dHit => ({ kind, roomId: 'room-bad', id, point })

/** What a browser hands a drop target: the data by type. */
const transfer = (): DataTransfer => {
  const data = new Map<string, string>()

  return {
    get types() {
      return [...data.keys()]
    },
    setData: (type: string, value: string) => void data.set(type, value),
    getData: (type: string) => data.get(type) ?? '',
    effectAllowed: 'none',
    dropEffect: 'none',
  } as unknown as DataTransfer
}

const dragEvent = (type: string, data: DataTransfer, at: { clientX: number; clientY: number } = { clientX: 0, clientY: 0 }): Event =>
  Object.assign(new Event(type, { bubbles: true, cancelable: true }), { dataTransfer: data, ...at })

describe('what is dragged from the palette', () => {
  it('carries the layer and the type, and nothing else is taken for it', () => {
    const data = transfer()

    expect(hasLayerDrag(data)).toBe(false)
    writeLayerDrag(data, { layer: 'electrical', type: 'socket_double' })

    expect(hasLayerDrag(data)).toBe(true)
    expect(readLayerDrag(data)).toEqual({ layer: 'electrical', type: 'socket_double', label: null })

    const foreign = transfer()
    foreign.setData(LAYER_DRAG_TYPE, '{"layer":"","type":"socket"}')
    expect(readLayerDrag(foreign)).toBeNull()
    foreign.setData(LAYER_DRAG_TYPE, 'not json')
    expect(readLayerDrag(foreign)).toBeNull()
    expect(readLayerDrag(null)).toBeNull()
  })
})

describe('a surface in the 3D view, in the plan’s own terms', () => {
  it('a press selects the element the surface belongs to — a marker is what its list says it is', () => {
    expect(selectionOf3dHit(plan(), hit('wall', 'bad-n', [1, 1, 0.05]))).toEqual({ kind: 'wall', roomId: 'room-bad', wallId: 'bad-n' })
    expect(selectionOf3dHit(plan(), hit('pane', 'bad-window', [0, 1, 1]))).toEqual({ kind: 'opening', roomId: 'room-bad', openingId: 'bad-window' })
    expect(selectionOf3dHit(plan(), hit('door', 'bad-door', [1, 1, 2.6]))).toEqual({ kind: 'opening', roomId: 'room-bad', openingId: 'bad-door' })
    expect(selectionOf3dHit(plan(), hit('object', 'object-toilet', [2, 0.4, 0.5]))).toEqual({ kind: 'object', roomId: 'room-bad', objectId: 'object-toilet' })
    expect(selectionOf3dHit(plan(), hit('layer', 'point-drain', [1.2, 0.05, 1.3]))).toEqual({ kind: 'point', roomId: 'room-bad', elementId: 'point-drain' })
    expect(selectionOf3dHit(plan(), hit('floor', null, [1, 0, 1]))).toEqual({ kind: 'room', roomId: 'room-bad' })
    expect(selectionOf3dHit(plan(), hit('wall', 'gone', [1, 1, 0]))).toBeNull()
    expect(selectionOf3dHit(plan(), { ...hit('floor', null, [1, 0, 1]), roomId: 'other' })).toBeNull()
  })

  it('a point put on a wall sits on the wall’s line at the height that was pointed at', () => {
    // The face of the wall is a little inside its line; 1.1 m up is over a worktop.
    expect(pointSeatOf3dHit(plan(), hit('wall', 'bad-n', [1.2, 1.1, 0.06]), 'socket_double')).toEqual({ roomId: 'room-bad', position: { x: 1.2, y: 0 }, mount: 'wall', height: 1.1 })
    expect(pointSeatOf3dHit(plan(), hit('wall', 'bad-n', [1.2, 1.2345, 0.06]), 'switch')?.height).toBe(1.23)
  })

  it('anywhere else — or a type that cannot sit on a wall — is put at the place, and the plan’s own rule says the rest', () => {
    expect(pointSeatOf3dHit(plan(), hit('floor', null, [1.2, 0, 1.3]), 'socket')).toEqual({ roomId: 'room-bad', position: { x: 1.2, y: 1.3 }, mount: null, height: null })
    expect(pointSeatOf3dHit(plan(), hit('wall', 'bad-n', [1.2, 1.1, 0.06]), 'floor_drain')).toEqual({ roomId: 'room-bad', position: { x: 1.2, y: 0.06 }, mount: null, height: null })
    expect(pointSeatOf3dHit(plan(), { ...hit('floor', null, [1, 0, 1]), roomId: 'other' }, 'socket')).toBeNull()
  })
})

describe('the editor', () => {
  const editorWith = () => {
    const editor = useFloorPlanEditor<FloorPlanDocument>()

    editor.load(plan())

    return editor
  }

  it('a drop on a wall in 3D puts the point at that height, selects it and can be undone', () => {
    const editor = editorWith()

    expect(editor.addPointAt('room-bad', { layer: 'electrical', type: 'socket_double' }, { position: { x: 1.2, y: 0 }, mount: 'wall', height: 1.1 })).toBe(true)

    const added = roomPoints(editor.plan.value!.rooms[0]).at(-1)!

    expect(added).toMatchObject({ layer: 'electrical', type: 'socket_double', position: { x: 1.2, y: 0 }, mount: 'wall', height: 1.1 })
    expect(editor.selection.value).toEqual({ kind: 'point', roomId: 'room-bad', elementId: added.id })
    expect(editor.activeLayer.value).toBe('electrical')

    editor.undo()
    expect(roomPoints(editor.plan.value!.rooms[0])).toHaveLength(2)
  })

  it('a drop in the 2D drawing follows the plan’s rule: near a wall it sits on it at the type’s usual height', () => {
    const editor = editorWith()

    expect(editor.dropPoint({ layer: 'electrical', type: 'switch' }, { x: 1, y: 0.1 })).toBe(true)
    expect(roomPoints(editor.plan.value!.rooms[0]).at(-1)).toMatchObject({ type: 'switch', position: { x: 1, y: 0 }, mount: 'wall', height: 1 })
  })

  it('the last place pressed once more finishes a run — nobody has to find a button (SIGN-2083)', () => {
    const editor = editorWith()

    editor.startTool({ kind: 'run', layer: 'plumbing', type: 'waste_pipe' })
    editor.placeAt({ x: 1.2, y: 1.3 }, 0.05)
    // The same place again before there is anything to finish is just not a new place.
    editor.placeAt({ x: 1.21, y: 1.3 }, 0.05)
    expect(editor.tool.value?.path).toHaveLength(1)

    editor.placeAt({ x: 2.2, y: 1.3 }, 0.05)
    editor.placeAt({ x: 2.2, y: 1.31 }, 0.05)

    const run = editor.plan.value!.rooms[0].runs?.at(-1)

    expect(run).toMatchObject({ layer: 'plumbing', type: 'waste_pipe', path: [{ x: 1.2, y: 1.3 }, { x: 2.2, y: 1.3 }], length: 1 })
    expect(editor.selection.value).toMatchObject({ kind: 'run' })
    // The tool stays on for the next one, with nothing drawn.
    expect(editor.tool.value?.path).toEqual([])
  })

  it('a point dragged on a wall in 3D moves along it and up it, as one step to undo', () => {
    const editor = editorWith()
    const selection: FloorPlanSelection = { kind: 'point', roomId: 'room-bad', elementId: 'point-socket' }

    editor.drag({ selection, to: { x: 0.8, y: 0 }, height: 0.9 })
    editor.drag({ selection, to: { x: 0.6, y: 0 }, height: 1.1 })

    expect(roomPoints(editor.plan.value!.rooms[0])[0]).toMatchObject({ position: { x: 0.6, y: 0 }, mount: 'wall', height: 1.1 })

    editor.undo()
    expect(roomPoints(editor.plan.value!.rooms[0])[0]).toMatchObject({ position: { x: 1.5, y: 0 }, height: 0.3 })
  })
})

describe('the palette of the layer panel', () => {
  const mountPanel = async () => {
    const editor = useFloorPlanEditor<FloorPlanDocument>()

    editor.load(plan())
    editor.activeLayer.value = 'electrical'

    const mounted = mountWithApp(FloorPlanLayerPanel as never, { editor, locale: 'no', choices: { layers: [{ key: 'electrical', name: 'Elektriker' }, { key: 'plumbing', name: 'Rørlegger' }], more: [] } })
    await flush()

    return { ...mounted, editor }
  }

  const tile = (el: Element, kind: string, key: string): HTMLButtonElement => el.querySelector<HTMLButtonElement>(`[data-testid="floor-plan-layer-tile-${kind}-${key}"]`)!

  it('shows the layer’s own points, runs and surfaces as tiles with the drawing’s symbols — no list to open', async () => {
    const { el } = await mountPanel()

    expect(el.querySelector('[data-testid="floor-plan-layer-type"]')).toBeNull()
    expect(tile(el, 'point', 'socket_double').textContent).toContain('Dobbel stikkontakt')
    expect(tile(el, 'point', 'socket_double').querySelector('svg circle')).not.toBeNull()
    expect(tile(el, 'run', 'cable')).not.toBeNull()
    expect(tile(el, 'zone', 'underfloor_heating')).not.toBeNull()
    // The plumber's things are another layer's: one press away, not in the way.
    expect(tile(el, 'point', 'floor_drain')).toBeNull()

    el.querySelector<HTMLElement>('[data-testid="floor-plan-layer-palette-all"]')!.click()
    await flush()
    expect(tile(el, 'point', 'floor_drain')).not.toBeNull()
  })

  it('a point is dragged with its layer and type; a run, a surface and one without a type are not', async () => {
    const { el } = await mountPanel()
    const data = transfer()

    expect(tile(el, 'point', 'socket_double').getAttribute('draggable')).toBe('true')
    expect(tile(el, 'point', 'custom').getAttribute('draggable')).toBe('false')
    expect(tile(el, 'run', 'cable').getAttribute('draggable')).toBe('false')

    tile(el, 'point', 'socket_double').dispatchEvent(dragEvent('dragstart', data))
    expect(readLayerDrag(data)).toEqual({ layer: 'electrical', type: 'socket_double', label: null })
  })

  it('a press on a tile draws that — for a finger and the keyboard — and a press again stops', async () => {
    const { el, editor } = await mountPanel()

    tile(el, 'point', 'switch').click()
    await flush()
    expect(editor.tool.value).toMatchObject({ kind: 'point', layer: 'electrical', type: 'switch' })
    expect(tile(el, 'point', 'switch').getAttribute('aria-pressed')).toBe('true')

    tile(el, 'run', 'cable').click()
    await flush()
    expect(editor.tool.value).toMatchObject({ kind: 'run', type: 'cable' })

    tile(el, 'run', 'cable').click()
    await flush()
    expect(editor.tool.value).toBeNull()
  })
})

describe('the 2D drawing takes what is dropped on it', () => {
  it('in the editor a drop says what was dropped and where in the plan; a drawing that is only looked at takes nothing', async () => {
    const dropped: Array<[LayerDragElement, { x: number; y: number }]> = []
    const { el } = mountWithApp(FloorPlanDrawing, { plan: plan(), label: 'Skisse', locale: 'no', interactive: true, onDropElement: (element: LayerDragElement, point: { x: number; y: number }) => dropped.push([element, point]) })
    await flush()

    const svg = el.querySelector<SVGSVGElement>('svg')!
    const [x, y, scale] = (svg.querySelector('.fp-plan')?.getAttribute('transform') ?? '').match(/-?\d+(\.\d+)?/g)!.map(Number)
    const data = transfer()

    writeLayerDrag(data, { layer: 'electrical', type: 'switch' })

    const over = dragEvent('dragover', data)
    svg.dispatchEvent(over)
    expect(over.defaultPrevented).toBe(true)

    svg.dispatchEvent(dragEvent('drop', data, { clientX: 1.2 * scale + x, clientY: 0.5 * scale + y }))
    await flush()

    expect(dropped).toHaveLength(1)
    expect(dropped[0][0]).toEqual({ layer: 'electrical', type: 'switch', label: null })
    expect(dropped[0][1].x).toBeCloseTo(1.2, 1)
    expect(dropped[0][1].y).toBeCloseTo(0.5, 1)

    const looking = mountWithApp(FloorPlanDrawing, { plan: plan(), label: 'Skisse', locale: 'no' })
    await flush()

    const ignored = dragEvent('dragover', data)
    looking.el.querySelector('svg')!.dispatchEvent(ignored)
    expect(ignored.defaultPrevented).toBe(false)
  })
})

const three = vi.hoisted(() => ({ hit: null as unknown, floor: null as { x: number; y: number } | null, navigation: [] as boolean[], scenes: [] as Array<{ meshes: Array<{ kind: string; id: string | null; color: number[] }> }> }))

vi.mock('../../src/floor-plan/webgl', () => ({ isWebGlAvailable: () => true }))

vi.mock('../../src/floor-plan/floorPlan3dRenderer', () => ({
  createFloorPlan3dRenderer: () => ({
    setScene: (scene: (typeof three.scenes)[number]) => void three.scenes.push(scene),
    resize: vi.fn(),
    orbit: vi.fn(),
    zoom: vi.fn(),
    reset: vi.fn(),
    dispose: vi.fn(),
    camera: vi.fn(),
    snapshot: vi.fn(),
    pick: (_x: number, _y: number, skip?: (mesh: { kind: string }) => boolean) => {
      const current = three.hit as FloorPlan3dHit | null

      return current !== null && skip?.(current) ? null : current
    },
    pointAtHeight: () => three.floor,
    setNavigation: (enabled: boolean) => void three.navigation.push(enabled),
  }),
}))

describe('the 3D view as a place to work', () => {
  const mountView = async (props: Record<string, unknown> = {}) => {
    const said = {
      select: [] as Array<FloorPlanSelection | null>,
      drag: [] as unknown[],
      dragEnd: [] as unknown[],
      remove: [] as unknown[],
      place: [] as Array<[LayerDragElement, LayerPointSeat]>,
      toolPlace: [] as Array<{ x: number; y: number }>,
      tool: [] as string[],
    }

    three.hit = null
    three.floor = null
    three.navigation = []
    three.scenes = []

    const mounted = mountWithApp(FloorPlan3dView, {
      plan: plan(),
      label: 'Skisse i 3D',
      locale: 'no',
      interactive: true,
      onSelect: (selection: FloorPlanSelection | null) => said.select.push(selection),
      onDrag: (payload: unknown) => said.drag.push(payload),
      onDragEnd: (selection: unknown) => said.dragEnd.push(selection),
      onRemove: (selection: unknown) => said.remove.push(selection),
      onPlace: (element: LayerDragElement, seat: LayerPointSeat) => said.place.push([element, seat]),
      onToolPlace: (point: { x: number; y: number }) => said.toolPlace.push(point),
      onToolDone: () => said.tool.push('done'),
      onToolUndo: () => said.tool.push('undo'),
      onToolCancel: () => said.tool.push('cancel'),
      ...props,
    })

    await flush()
    await nextTick()
    await flush()

    return { ...mounted, said, stage: mounted.el.querySelector<HTMLElement>('.plan-3d-stage')! }
  }

  const pointer = (stage: HTMLElement, type: string, clientX: number, clientY: number): void => {
    stage.dispatchEvent(new PointerEvent(type, { bubbles: true, button: 0, pointerId: 1, clientX, clientY }))
  }

  it('says it is a place to work, and a press selects what is under it — a drag over nothing turns the view', async () => {
    const { stage, said } = await mountView()

    expect(stage.getAttribute('role')).toBe('application')
    expect(stage.parentElement?.textContent).toContain('Trykk for å velge.')

    three.hit = hit('wall', 'bad-n', [1, 1, 0.05])
    pointer(stage, 'pointerdown', 100, 100)
    pointer(stage, 'pointerup', 101, 100)

    three.hit = null
    pointer(stage, 'pointerdown', 100, 100)
    pointer(stage, 'pointermove', 160, 130)
    pointer(stage, 'pointerup', 160, 130)

    expect(said.select).toEqual([{ kind: 'wall', roomId: 'room-bad', wallId: 'bad-n' }])
    // The view was never stopped from turning.
    expect(three.navigation).toEqual([])
  })

  it('a drop from the palette on a wall places the point at the height it was dropped at', async () => {
    const { stage, said } = await mountView()
    const data = transfer()

    writeLayerDrag(data, { layer: 'electrical', type: 'socket_double' })
    three.hit = hit('wall', 'bad-n', [1.2, 1.1, 0.06])

    const over = dragEvent('dragover', data)
    stage.dispatchEvent(over)
    expect(over.defaultPrevented).toBe(true)

    stage.dispatchEvent(dragEvent('drop', data, { clientX: 200, clientY: 120 }))

    expect(said.place).toEqual([[{ layer: 'electrical', type: 'socket_double', label: null }, { roomId: 'room-bad', position: { x: 1.2, y: 0 }, mount: 'wall', height: 1.1 }]])
  })

  it('a point is dragged along the wall and up it, and furniture over the floor — the view stands still meanwhile', async () => {
    const { stage, said } = await mountView()

    three.hit = hit('layer', 'point-socket', [1.5, 0.3, 0.05])
    pointer(stage, 'pointerdown', 100, 100)
    // Under the pointer now: the wall behind the marker, higher up.
    three.hit = hit('wall', 'bad-n', [0.9, 1.2, 0.06])
    pointer(stage, 'pointermove', 60, 40)
    pointer(stage, 'pointerup', 60, 40)

    const socket = { kind: 'point', roomId: 'room-bad', elementId: 'point-socket' }

    expect(said.select).toEqual([socket])
    expect(said.drag).toEqual([{ selection: socket, to: { x: 0.9, y: 0 }, height: 1.2 }])
    expect(said.dragEnd).toEqual([socket])
    expect(three.navigation).toEqual([false, true])

    three.hit = hit('object', 'object-toilet', [2, 0.4, 0.5])
    three.floor = { x: 1.4, y: 1.8 }
    pointer(stage, 'pointerdown', 100, 100)
    pointer(stage, 'pointermove', 140, 160)
    pointer(stage, 'pointerup', 140, 160)

    expect(said.drag[1]).toEqual({ selection: { kind: 'object', roomId: 'room-bad', objectId: 'object-toilet' }, to: { x: 1.4, y: 1.8 } })
  })

  it('a run is drawn in the view too: every press on a surface is a place, it shows while it is drawn, and the keys are the drawing’s (SIGN-2083)', async () => {
    const { stage, said } = await mountView({ tool: { kind: 'run', layer: 'plumbing', type: 'waste_pipe', path: [{ x: 1.2, y: 1.3 }] } })

    // What is drawn so far stands in the scene, and is nothing to point at.
    expect(three.scenes.at(-1)!.meshes.filter((mesh) => mesh.kind === 'ghost')).toHaveLength(1)

    three.hit = hit('floor', null, [0.6, 0, 2])
    pointer(stage, 'pointerdown', 100, 100)
    pointer(stage, 'pointerup', 100, 100)
    // On a wall the place is on the wall's line.
    three.hit = hit('wall', 'bad-n', [2, 1.4, 0.06])
    pointer(stage, 'pointerdown', 120, 60)
    pointer(stage, 'pointerup', 120, 60)

    expect(said.toolPlace).toEqual([{ x: 0.6, y: 2 }, { x: 2, y: 0 }])
    expect(said.select).toEqual([])
    expect(said.place).toEqual([])

    for (const key of ['Enter', 'Backspace', 'Escape']) {
      stage.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
    }

    expect(said.tool).toEqual(['done', 'undo', 'cancel'])
  })

  it('with the point tool a press places one; Delete removes what is selected and Esc lets go', async () => {
    const selection: FloorPlanSelection = { kind: 'point', roomId: 'room-bad', elementId: 'point-drain' }
    const { stage, said, unmount } = await mountView({ tool: { kind: 'point', layer: 'plumbing', type: 'water_tap' }, selection })

    three.hit = hit('wall', 'bad-n', [0.5, 1, 0.06])
    pointer(stage, 'pointerdown', 100, 100)
    pointer(stage, 'pointerup', 100, 100)

    expect(said.place).toEqual([[{ layer: 'plumbing', type: 'water_tap', label: null }, { roomId: 'room-bad', position: { x: 0.5, y: 0 }, mount: 'wall', height: 1 }]])
    expect(said.select).toEqual([])

    // While something is drawn Esc stops the drawing; with nothing drawn it lets go of what is selected.
    stage.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(said.tool).toEqual(['cancel'])
    expect(said.select).toEqual([])
    unmount()

    const still = await mountView({ selection })

    still.stage.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }))
    still.stage.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))

    expect(still.said.remove).toEqual([selection])
    expect(still.said.select).toEqual([null])
  })

  it('what is selected is tinted, and a view that is only looked at says and takes nothing', async () => {
    const { said } = await mountView({ selection: { kind: 'wall', roomId: 'room-bad', wallId: 'bad-n' } })
    const walls = three.scenes.at(-1)!.meshes.filter((mesh) => mesh.kind === 'wall')
    const selected = walls.find((mesh) => mesh.id === 'bad-n')!
    const other = walls.find((mesh) => mesh.id !== 'bad-n')!

    expect(selected.color).not.toEqual(other.color)

    const looking = await mountView({ interactive: false })

    expect(looking.stage.getAttribute('role')).toBe('img')
    three.hit = hit('wall', 'bad-n', [1, 1, 0.05])
    pointer(looking.stage, 'pointerdown', 100, 100)
    pointer(looking.stage, 'pointerup', 100, 100)
    expect(looking.said.select).toEqual([])
    expect(said.select).toEqual([])
  })
})
