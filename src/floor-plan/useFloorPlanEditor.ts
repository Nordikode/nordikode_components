import { computed, ref, shallowRef, type ComputedRef, type Ref } from 'vue'
import type { FloorPlanDocument, FloorPlanObjectCategory, FloorPlanOpeningKind, FloorPlanPoint, FloorPlanRoom } from './model'
import { toFloorPlanRoomInput } from './model'
import {
  addObject,
  addOpening,
  deleteObject,
  deleteOpening,
  mergeRooms,
  moveCorner,
  moveObject,
  moveOpening,
  newFloorPlanId,
  openingDistanceAt,
  splitTarget,
  selectionExists,
  snapCorner,
  splitRoom,
  updateRoom,
  type FloorPlanSelection,
} from './floorPlanEditing'
import { roomMeasurements } from './floorPlanGeometry'
import { divideRoom } from './floorPlanRooms'
import {
  addLayerPoint,
  addLayerRun,
  addLayerZone,
  addLayerZoneOnWall,
  addLayerZoneOnWholeSurface,
  deleteLayerElement,
  findLayerElement,
  layerElementMiddle,
  LAYER_WALL_REACH,
  moveLayerElement,
  nearestWall,
  roomAt,
  RUN_PATH_RANGE,
  updateLayerElement,
  withLayerMeasures,
  ZONE_OUTLINE_RANGE,
  type FloorPlanLayerKind,
  type FloorPlanLayerMount,
  type LayerElementChange,
} from './floorPlanLayers'
import { canRedo, canUndo, commit, createHistory, isDirty, redo, undo, type EditHistory } from './floorPlanHistory'

/**
 * Redigeringen av én plantegning (SIGN-1980): planen slik den står nå, det
 * som er valgt, og angre/gjør om. Selve endringene er redigeringsreglene i
 * `support/floorPlanEditing` — her holdes de sammen med historikken, så hver
 * endring er ett steg som kan angres.
 *
 * Målene på et rom som er endret regnes på nytt av geometrien med en gang
 * (`roomMeasurements`), bare for visning: serveren regner dem ved lagring, og
 * svaret derfra er fasiten.
 *
 * `P` is the app's own plan type (SIGN-2041): the editor only reads and
 * changes `rooms`, and every other field the app has on its plan (id, name,
 * timestamps) follows along untouched.
 */
export interface FloorPlanEditor<P extends FloorPlanDocument = FloorPlanDocument> {
  /** Planen slik den står nå; null til en plan er lastet. */
  plan: ComputedRef<P | null>
  selection: Ref<FloorPlanSelection | null>
  /** Rommet det valgte hører til. */
  selectedRoom: ComputedRef<FloorPlanRoom | null>
  canUndo: ComputedRef<boolean>
  canRedo: ComputedRef<boolean>
  /** Er planen en annen enn den som sist ble lagret eller lastet? */
  dirty: ComputedRef<boolean>
  /** Starter på nytt fra `plan` (lastet, lagret eller hentet på nytt): historikken tømmes. */
  load: (plan: P) => void
  select: (selection: FloorPlanSelection | null) => void
  /** Én endring av planen. Endringer med samme `coalesceKey` rett etter hverandre blir ett steg. */
  apply: (edit: (plan: P) => P, coalesceKey?: string) => void
  /** Én endring av ett rom. */
  editRoom: (roomId: string, edit: (room: FloorPlanRoom) => FloorPlanRoom, coalesceKey?: string) => void
  undo: () => void
  redo: () => void
  /** Et hjørne, et inventar eller en åpning dras til `to`. */
  drag: (payload: { selection: FloorPlanSelection; to: FloorPlanPoint; height?: number | null }) => void
  /** Piltastene: det valgte hjørnet eller inventaret flyttes så mange meter. */
  nudge: (payload: { selection: FloorPlanSelection; dx: number; dy: number }) => void
  /** Fjerner den valgte åpningen eller det valgte inventaret; rommet det sto i blir valgt. */
  remove: (selection: FloorPlanSelection) => void
  /** Ny dør, nytt vindu eller ny åpning midt på veggen; den nye blir valgt. Uten plass på veggen skjer ingenting. */
  addOpening: (roomId: string, wallId: string, kind: FloorPlanOpeningKind) => void
  /** Nytt inventar midt i rommet; det nye blir valgt. */
  addObject: (roomId: string, category: FloorPlanObjectCategory) => void
  /** Delingen som pågår (SIGN-1982): rommet som deles, stedet skillelinja starter når det er valgt, og knekkpunktene etter det (SIGN-2056). */
  split: Ref<FloorPlanSplit | null>
  /** Starter delingen av et rom: de to neste stedene som velges, er skillelinjas ender. */
  startSplit: (roomId: string) => void
  cancelSplit: () => void
  /**
   * Et sted for skillelinja er valgt (`splitTarget`). Det første legges på
   * rommets omriss og huskes (`started`). Et sted inne i rommet er et
   * knekkpunkt (`bend`, SIGN-2056). Et sted ved omrisset — nærmere enn
   * `reach` meter — avslutter linja og deler rommet (`split`), eller ikke,
   * når linja ikke går gjennom rommet (`refused`, og delingen står klar for
   * et nytt forsøk fra samme sted). `name` er navnet det nye rommet får.
   */
  pickSplitPoint: (point: FloorPlanPoint, name: string, reach?: number) => 'started' | 'bend' | 'split' | 'refused' | 'idle'
  /** Tar bort det siste punktet i skillelinja som tegnes: et knekkpunkt, eller starten. */
  undoSplitPoint: () => void
  /** Deler rommet med en skillelinje mellom to steder på omrisset, rett eller med knekkpunktene `via`; det nye rommet blir valgt. Usann når rommet ikke kunne deles slik. */
  splitRoom: (roomId: string, from: FloorPlanPoint, to: FloorPlanPoint, name: string, via?: readonly FloorPlanPoint[]) => boolean
  /** Slår rommet sammen med et rom det møter langs en kant; rommet som består blir valgt. Usann når de ikke møtes. */
  mergeRooms: (roomId: string, otherRoomId: string) => boolean
  /**
   * Divides the room into the rooms its walls enclose (SIGN-2263) — one step in the history. `name` gives each new
   * room its name (`index` counts the new rooms from 1). The room that keeps the id is selected. False when the walls
   * do not enclose several rooms.
   */
  divideRoom: (roomId: string, name: (index: number) => string) => boolean
  /** The trades' layers (SIGN-2034): the layer the person draws in. Null until one is picked. */
  activeLayer: Ref<string | null>
  /** The layers that are not shown. The app keeps them between visits. */
  hiddenLayers: Ref<string[]>
  /** Shows a hidden layer, hides a shown one. The layer that is drawn in is always shown. */
  toggleLayer: (layer: string) => void
  /** What is being drawn in a layer; null when the drawing selects as usual. */
  tool: Ref<FloorPlanLayerTool | null>
  /** Starts drawing: every place pressed in the drawing is now a place of this element. The layer becomes the one drawn in, and is shown. */
  startTool: (tool: Omit<FloorPlanLayerTool, 'path'>) => void
  /**
   * A place is pressed while a tool is on. A point is put there at once (and the tool stays on, for the next one). A
   * run and a zone get one more place. A zone on a wall is put on the wall nearest the place (within `reach`).
   */
  placeAt: (point: FloorPlanPoint, reach?: number) => void
  /**
   * Puts a point of a layer in a room (SIGN-2079) — what a drop from the palette does. Without a mount the plan's own
   * rule decides: near a wall it sits on the wall, at the type's usual height. With `mount` and `height` it sits
   * exactly there (a drop on a wall in the 3D view). False when nothing was added.
   */
  addPointAt: (roomId: string, element: { layer: string; type: string | null; label?: string | null }, seat: { position: FloorPlanPoint; mount?: FloorPlanLayerMount | null; height?: number | null }) => boolean
  /** The same for a place in the plan: the room is the one the place is in. */
  dropPoint: (element: { layer: string; type: string | null; label?: string | null }, point: FloorPlanPoint) => boolean
  /** The run or the zone that is drawn is done; it is selected and the tool stays on. False when it has too few places. */
  finishTool: () => boolean
  /** Takes the last place of what is drawn away. */
  undoToolPlace: () => void
  /** Stops drawing. */
  stopTool: () => void
  /** A zone on the whole floor or the whole ceiling of a room; it is selected. */
  addZoneOnWholeSurface: (roomId: string, element: { layer: string; type: string | null; label?: string | null }, surface: 'floor' | 'ceiling') => void
  /** Changes the selected point, run or zone. */
  updateLayerElement: (selection: FloorPlanSelection, change: LayerElementChange) => void
}

/** An element of a layer that is being drawn. */
/** A press this near the last place of what is drawn is the same place again, in metres. */
const SAME_PLACE_REACH = 0.15

export interface FloorPlanLayerTool {
  kind: FloorPlanLayerKind
  layer: string
  /** A key from the catalogue of the kind; null = only the label. */
  type: string | null
  label?: string | null
  /** A zone: the surface it is on. `wall`: one press on a wall puts it there. */
  surface?: 'floor' | 'ceiling' | 'wall'
  /** The places set so far — of a run, or of a zone on a floor or a ceiling. */
  path: FloorPlanPoint[]
}

export interface FloorPlanSplit {
  roomId: string
  from: FloorPlanPoint | null
  /** Knekkpunktene som er satt etter starten, i rekkefølge. */
  via: FloorPlanPoint[]
}

export interface FloorPlanEditorOptions<P extends FloorPlanDocument> {
  /**
   * What is saved, as a text: two plans with the same text are the same plan,
   * and `dirty` is false. The default is the rooms as they are saved (without
   * measurements). An app that saves more than the rooms — the plan's name —
   * gives its own, so a change of that also counts.
   */
  signature?: (plan: P) => string
}

/** Det som lagres, som tekst: to planer med samme innhold er like, uansett mål og tidsstempler. */
const roomsSignature = (plan: FloorPlanDocument): string => JSON.stringify(plan.rooms.map(toFloorPlanRoomInput))

/** Rommene som er endret får målene regnet på nytt av geometrien, for visning. */
const withPreview = <P extends FloorPlanDocument>(before: P, after: P): P =>
  after === before
    ? after
    : {
        ...after,
        rooms: after.rooms.map((room) => (before.rooms.includes(room) ? room : withLayerMeasures({ ...room, measurements: { ...room.measurements, ...roomMeasurements(room) } }))),
      }

/** Nøkkelen som slår sammen endringer av samme håndtak til ett steg. */
const handleKey = (selection: FloorPlanSelection): string => {
  switch (selection.kind) {
    case 'corner':
      return `corner:${selection.roomId}:${selection.index}`
    case 'object':
      return `object:${selection.roomId}:${selection.objectId}`
    case 'opening':
      return `opening:${selection.roomId}:${selection.openingId}`
    case 'wall':
      return `wall:${selection.roomId}:${selection.wallId}`
    case 'room':
      return `room:${selection.roomId}`
    case 'point':
    case 'run':
    case 'zone':
      return `${selection.kind}:${selection.roomId}:${selection.elementId}`
  }
}

const isLayerSelection = (selection: FloorPlanSelection): selection is Extract<FloorPlanSelection, { elementId: string }> =>
  selection.kind === 'point' || selection.kind === 'run' || selection.kind === 'zone'

export const useFloorPlanEditor = <P extends FloorPlanDocument = FloorPlanDocument>(options: FloorPlanEditorOptions<P> = {}): FloorPlanEditor<P> => {
  const signature = options.signature ?? roomsSignature
  const history = shallowRef<EditHistory<P> | null>(null)
  const selection = ref<FloorPlanSelection | null>(null)
  const split = ref<FloorPlanSplit | null>(null)
  const activeLayer = ref<string | null>(null)
  const hiddenLayers = ref<string[]>([])
  const tool = ref<FloorPlanLayerTool | null>(null)

  const plan = computed(() => history.value?.present ?? null)

  /** Etter angring kan det valgte være borte: da er ingenting valgt. Det samme gjelder rommet som er i ferd med å deles. */
  const keepSelection = (): void => {
    if (plan.value === null || !selectionExists(plan.value, selection.value)) {
      selection.value = null
    }

    if (split.value !== null && !(plan.value?.rooms.some((room) => room.id === split.value?.roomId) ?? false)) {
      split.value = null
    }
  }

  const apply: FloorPlanEditor<P>['apply'] = (edit, coalesceKey) => {
    const current = history.value

    if (current === null) {
      return
    }

    history.value = commit(current, withPreview(current.present, edit(current.present)), coalesceKey ?? null)
    keepSelection()
  }

  const editRoom: FloorPlanEditor<P>['editRoom'] = (roomId, edit, coalesceKey) => apply((current) => updateRoom(current, roomId, edit), coalesceKey)

  const splitSelectedRoom: FloorPlanEditor<P>['splitRoom'] = (roomId, from, to, name, via = []) => {
    const before = plan.value
    const newRoomId = newFloorPlanId()

    apply((current) => splitRoom(current, roomId, from, to, { name, roomId: newRoomId, via }))

    if (plan.value === before || !(plan.value?.rooms.some((room) => room.id === newRoomId) ?? false)) {
      return false
    }

    split.value = null
    selection.value = { kind: 'room', roomId: newRoomId }

    return true
  }

  /** One new element of a layer in a room; it is selected when the room took it. */
  const addAndSelect = (roomId: string, kind: FloorPlanLayerKind, elementId: string, add: (room: FloorPlanRoom) => FloorPlanRoom): boolean => {
    const added: FloorPlanSelection = { kind, roomId, elementId }

    editRoom(roomId, add)

    if (plan.value === null || !selectionExists(plan.value, added)) {
      return false
    }

    selection.value = added

    return true
  }

  const addPointAt: FloorPlanEditor<P>['addPointAt'] = (roomId, element, seat) => {
    const id = newFloorPlanId()

    // Whoever drops something draws in that layer from then on, and sees it.
    activeLayer.value = element.layer
    hiddenLayers.value = hiddenLayers.value.filter((hidden) => hidden !== element.layer)

    return addAndSelect(roomId, 'point', id, (room) => {
      const added = addLayerPoint(room, { id, layer: element.layer, type: element.type, label: element.label ?? null }, seat.position)

      return added !== room && seat.mount ? updateLayerElement(added, 'point', id, { mount: seat.mount, height: seat.height ?? null }) : added
    })
  }

  const finishTool: FloorPlanEditor<P>['finishTool'] = () => {
    const current = tool.value
    const room = current === null || current.path.length === 0 || plan.value === null ? null : roomAt(plan.value, current.path[0])

    if (current === null || room === null || current.kind === 'point' || current.path.length < (current.kind === 'run' ? RUN_PATH_RANGE.min : ZONE_OUTLINE_RANGE.min)) {
      return false
    }

    const id = newFloorPlanId()
    const element = { id, layer: current.layer, type: current.type, label: current.label ?? null }
    const added =
      current.kind === 'run'
        ? addAndSelect(room.id, 'run', id, (target) => addLayerRun(target, element, current.path))
        : addAndSelect(room.id, 'zone', id, (target) => addLayerZone(target, element, current.surface === 'ceiling' ? 'ceiling' : 'floor', current.path))

    if (added) {
      tool.value = { ...current, path: [] }
    }

    return added
  }

  return {
    plan,
    selection,
    selectedRoom: computed(() => plan.value?.rooms.find((room) => room.id === selection.value?.roomId) ?? null),
    canUndo: computed(() => history.value !== null && canUndo(history.value)),
    canRedo: computed(() => history.value !== null && canRedo(history.value)),
    dirty: computed(() => history.value !== null && isDirty(history.value, signature)),
    load: (source) => {
      history.value = createHistory(source)
      keepSelection()
    },
    select: (next) => {
      selection.value = next
    },
    apply,
    editRoom,
    undo: () => {
      if (history.value !== null) {
        history.value = undo(history.value)
        keepSelection()
      }
    },
    redo: () => {
      if (history.value !== null) {
        history.value = redo(history.value)
        keepSelection()
      }
    },
    drag: ({ selection: target, to, height }) => {
      if (target.kind === 'corner') {
        // Mens et hjørne dras, legger det seg på nabohjørnets x eller y når det er nær nok.
        editRoom(target.roomId, (room) => moveCorner(room, target.index, snapCorner(room, target.index, to)), handleKey(target))
      } else if (target.kind === 'object') {
        editRoom(target.roomId, (room) => moveObject(room, target.objectId, to), handleKey(target))
      } else if (isLayerSelection(target)) {
        editRoom(
          target.roomId,
          (room) => {
            const moved = moveLayerElement(room, target.kind, target.elementId, to)

            // Dragged on a wall in the 3D view: it sits on the wall at the height it was dragged to.
            return target.kind === 'point' && typeof height === 'number' ? updateLayerElement(moved, 'point', target.elementId, { mount: 'wall', height }) : moved
          },
          handleKey(target),
        )
      } else if (target.kind === 'opening') {
        editRoom(
          target.roomId,
          (room) => {
            const distance = openingDistanceAt(room, target.openingId, to)

            return distance === null ? room : moveOpening(room, target.openingId, distance)
          },
          handleKey(target),
        )
      }
    },
    nudge: ({ selection: target, dx, dy }) => {
      if (target.kind === 'corner') {
        editRoom(
          target.roomId,
          (room) => {
            const corner = room.outline[target.index]

            return corner === undefined ? room : moveCorner(room, target.index, { x: corner.x + dx, y: corner.y + dy })
          },
          handleKey(target),
        )
      } else if (target.kind === 'object') {
        editRoom(
          target.roomId,
          (room) => {
            const object = room.objects.find((candidate) => candidate.id === target.objectId)

            return object === undefined ? room : moveObject(room, target.objectId, { x: object.center.x + dx, y: object.center.y + dy })
          },
          handleKey(target),
        )
      } else if (isLayerSelection(target)) {
        editRoom(
          target.roomId,
          (room) => {
            const element = findLayerElement(room, target.kind, target.elementId)

            if (element === null) {
              return room
            }

            const middle = layerElementMiddle(target.kind, element)

            return moveLayerElement(room, target.kind, target.elementId, { x: middle.x + dx, y: middle.y + dy })
          },
          handleKey(target),
        )
      }
    },
    remove: (target) => {
      if (target.kind === 'opening') {
        editRoom(target.roomId, (room) => deleteOpening(room, target.openingId))
      } else if (target.kind === 'object') {
        editRoom(target.roomId, (room) => deleteObject(room, target.objectId))
      } else if (isLayerSelection(target)) {
        editRoom(target.roomId, (room) => deleteLayerElement(room, target.kind, target.elementId))
      } else {
        return
      }

      selection.value = plan.value?.rooms.some((room) => room.id === target.roomId) ? { kind: 'room', roomId: target.roomId } : null
    },
    addOpening: (roomId, wallId, kind) => {
      const openingId = newFloorPlanId()
      const added: FloorPlanSelection = { kind: 'opening', roomId, openingId }

      editRoom(roomId, (room) => addOpening(room, wallId, kind, openingId))

      if (plan.value !== null && selectionExists(plan.value, added)) {
        selection.value = added
      }
    },
    addObject: (roomId, category) => {
      const objectId = newFloorPlanId()
      const added: FloorPlanSelection = { kind: 'object', roomId, objectId }

      editRoom(roomId, (room) => addObject(room, category, objectId))

      if (plan.value !== null && selectionExists(plan.value, added)) {
        selection.value = added
      }
    },
    split,
    startSplit: (roomId) => {
      tool.value = null

      if (plan.value?.rooms.some((room) => room.id === roomId)) {
        split.value = { roomId, from: null, via: [] }
        selection.value = { kind: 'room', roomId }
      }
    },
    cancelSplit: () => {
      split.value = null
    },
    pickSplitPoint: (point, name, reach) => {
      const current = split.value
      const room = current === null ? undefined : plan.value?.rooms.find((candidate) => candidate.id === current.roomId)

      if (current === null || room === undefined) {
        return 'idle'
      }

      const target = splitTarget(room, current.from === null ? [] : [current.from, ...current.via], point, reach)

      if (target === null) {
        return 'refused'
      }

      const picked = { x: target.point.x, y: target.point.y }

      if (target.kind === 'start' || current.from === null) {
        split.value = { roomId: current.roomId, from: picked, via: [] }

        return 'started'
      }

      if (target.kind === 'bend') {
        split.value = { ...current, via: [...current.via, picked] }

        return 'bend'
      }

      return splitSelectedRoom(current.roomId, current.from, picked, name, current.via) ? 'split' : 'refused'
    },
    undoSplitPoint: () => {
      const current = split.value

      if (current === null || current.from === null) {
        return
      }

      split.value = current.via.length > 0 ? { ...current, via: current.via.slice(0, -1) } : { ...current, from: null }
    },
    splitRoom: splitSelectedRoom,
    mergeRooms: (roomId, otherRoomId) => {
      const before = plan.value

      apply((current) => mergeRooms(current, roomId, otherRoomId))

      if (plan.value === before) {
        return false
      }

      split.value = null
      selection.value = { kind: 'room', roomId }

      return true
    },
    divideRoom: (roomId, name) => {
      const before = plan.value

      apply((current) => divideRoom(current, roomId, { name }))

      if (plan.value === before) {
        return false
      }

      split.value = null
      selection.value = { kind: 'room', roomId }

      return true
    },
    activeLayer,
    hiddenLayers,
    toggleLayer: (layer) => {
      hiddenLayers.value = hiddenLayers.value.includes(layer) ? hiddenLayers.value.filter((hidden) => hidden !== layer) : [...hiddenLayers.value, layer]

      // Nobody draws in a layer they cannot see.
      if (hiddenLayers.value.includes(layer) && tool.value?.layer === layer) {
        tool.value = null
      }
    },
    tool,
    startTool: (next) => {
      split.value = null
      activeLayer.value = next.layer
      hiddenLayers.value = hiddenLayers.value.filter((hidden) => hidden !== next.layer)
      tool.value = { ...next, path: [] }
    },
    placeAt: (point, reach = LAYER_WALL_REACH) => {
      const current = tool.value
      const room = plan.value === null ? null : roomAt(plan.value, point)

      if (current === null || room === null) {
        return
      }

      const id = newFloorPlanId()
      const element = { id, layer: current.layer, type: current.type, label: current.label ?? null }

      if (current.kind === 'point') {
        addAndSelect(room.id, 'point', id, (target) => addLayerPoint(target, element, point))
      } else if (current.kind === 'zone' && current.surface === 'wall') {
        const seat = nearestWall(room, point, Math.max(reach, LAYER_WALL_REACH))

        if (seat !== null) {
          addAndSelect(room.id, 'zone', id, (target) => addLayerZoneOnWall(target, element, seat.wall.id))
        }
      } else {
        const last = current.path.at(-1)

        // The last place pressed once more — a double press — says the run or the zone is drawn (SIGN-2083): nobody
        // has to look for a button. A press there before there is enough to finish is just not a new place.
        if (last !== undefined && Math.hypot(point.x - last.x, point.y - last.y) <= Math.min(reach, SAME_PLACE_REACH)) {
          finishTool()

          return
        }

        if (current.path.length < (current.kind === 'run' ? RUN_PATH_RANGE.max : ZONE_OUTLINE_RANGE.max)) {
          tool.value = { ...current, path: [...current.path, { x: Math.round(point.x * 100) / 100, y: Math.round(point.y * 100) / 100 }] }
        }
      }
    },
    finishTool,
    undoToolPlace: () => {
      if (tool.value !== null && tool.value.path.length > 0) {
        tool.value = { ...tool.value, path: tool.value.path.slice(0, -1) }
      }
    },
    stopTool: () => {
      tool.value = null
    },
    addPointAt,
    dropPoint: (element, point) => {
      const room = plan.value === null ? null : roomAt(plan.value, point)

      return room !== null && addPointAt(room.id, element, { position: point })
    },
    addZoneOnWholeSurface: (roomId, element, surface) => {
      const id = newFloorPlanId()

      addAndSelect(roomId, 'zone', id, (room) => addLayerZoneOnWholeSurface(room, { id, ...element }, surface))
    },
    updateLayerElement: (target, change) => {
      if (isLayerSelection(target)) {
        editRoom(target.roomId, (room) => updateLayerElement(room, target.kind, target.elementId, change), `${handleKey(target)}:${Object.keys(change).sort().join(',')}`)
      }
    },
  }
}
