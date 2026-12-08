<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { useTheme } from 'vuetify'
import type { FloorPlanDocument } from './model'
import {
  DEFAULT_3D_TONES,
  ILLUSTRATION_3D_BACKGROUND,
  buildFloorPlan3d,
  buildIllustration3d,
  hexToRgb,
  mixHex,
  type FloorPlan3dMarks,
  type FloorPlan3dScene,
  type FloorPlan3dTones,
  type Rgb,
  type FloorPlanCameraView,
} from './floorPlan3d'
import { pointSeatOf3dHit, selectionOf3dHit, type FloorPlan3dHit, type LayerPointSeat } from './floorPlan3dEditing'
import type { FloorPlan3dRenderer } from './floorPlan3dRenderer'
import type { FloorPlanSelection } from './floorPlanEditing'
import { hasLayerDrag, readLayerDrag, type LayerDragElement } from './floorPlanLayerDrag'
import { layerDraftMeshes } from './floorPlan3dLayers'
import { roomPoints } from './floorPlanLayers'
import type { FloorPlanPoint } from './model'
import { floorPlan3dRuntime } from './floorPlan3dRuntime'
import { floorPlan3dTexts } from './floorPlan3dTexts'

/**
 * 3D-visningen av en plantegning (SIGN-1981): rommene sett ovenfra på skrå,
 * som et dukkehus uten tak, bygd av planens egne data — så den alltid
 * stemmer med det som er redigert. Dra for å snu, rull eller knip for å
 * zoome, høyreklikk-dra (eller to fingre) for å flytte; piltastene snur,
 * + og − zoomer, og Home eller 0 setter visningen tilbake.
 *
 * Geometrien regnes i `floorPlan3d` (rene tall). Tegningen gjøres av
 * three.js, som lastes først når en 3D-visning åpnes (`floorPlan3dRuntime`) —
 * biblioteket er aldri med i det appen starter med. Uten WebGL sier
 * visningen det, uten å hente biblioteket.
 *
 * Fargene er planens egne der personen har valgt; ellers tonene fra temaet,
 * lest på nytt når temaet byttes. Endres planen (en annen lagrer den),
 * bygges scenen på nytt, og kameraet står der personen har satt det.
 * Ingenting beveger seg av seg selv, så det er ingenting å dempe for
 * `prefers-reduced-motion`.
 *
 * SIGN-2014: `marks` shows what a sketch has changed — what is new is tinted
 * with the success tone, and the walls and objects that are gone stand as
 * translucent ghosts in the error tone. `snapshot()` gives a PNG of what the
 * camera sees now, WITHOUT the marks and always in light tones, whatever the
 * theme: the picture «Lag bilde» is made from shows the rooms as they will
 * be, not how they were changed. `snapshotWithCamera()` gives the same
 * picture and where the camera stood (SIGN-2054).
 *
 * SIGN-2075: `fill` makes the view fill the box it is given — the stage takes
 * the whole height, and the hint and «Reset» lie over its bottom edge instead
 * of under it, so nothing is pushed out of the box. The host gives the view a
 * box with a height, and can lay its own things (a legend) over the stage in
 * the `overlay` slot: they stand above the hint, never on it. The camera, the
 * keys and the snapshots are the same. Without `fill` the view is as before.
 *
 * SIGN-2079: with `interactive` the view is a place to work, not only to
 * look. A press selects what is under it (`select`) and what is selected is
 * tinted. Furniture is dragged over the floor and a point of a trade's layer
 * along a wall and up and down it (`drag`, with the height it was dragged
 * to). An element dragged from the layer palette is dropped on the surface
 * it belongs on (`place`) — on a wall it sits at the height it was dropped
 * at — and with a point `tool` a press places one. Delete removes what is
 * selected (`remove`), Esc lets go. The view changes nothing itself: the
 * host applies what it says, as with the 2D drawing. A drag that starts on
 * nothing that can be moved turns the view as before.
 */
const props = withDefaults(
  defineProps<{
    plan: FloorPlanDocument
    /** Navnet for skjermlesere: hva som vises (planens navn og antall rom). */
    label: string
    /** The user's UI locale (`no`, `sv`, `pt-BR`): the language of the view's own texts. */
    locale: string
    /** What a sketch has changed (SIGN-2014). Without it nothing is marked. */
    marks?: FloorPlan3dMarks | null
    /** The trades' layers that are not shown (SIGN-2034). */
    hiddenLayers?: readonly string[]
    /** Fills the box it is given (SIGN-2075): the stage takes the whole height, with the hint and «Reset» laid over its bottom edge. Off by default. */
    fill?: boolean
    /** A place to work (SIGN-2079): select, drag, drop and delete. Off by default — then the view is only for looking. */
    interactive?: boolean
    /** What is selected (only with `interactive`): it is tinted. */
    selection?: FloorPlanSelection | null
    /** With `interactive`: the point that is being drawn in a layer — a press on a surface places one. */
    tool?: { kind: string; layer: string; type: string | null; label?: string | null; path?: readonly FloorPlanPoint[] } | null
  }>(),
  { marks: null, hiddenLayers: () => [], fill: false, interactive: false, selection: null, tool: null },
)

const emit = defineEmits<{
  /** A press in the view: what is under it, or null for nothing. */
  select: [selection: FloorPlanSelection | null]
  /** Furniture or a point is dragged: `to` is where it is dragged to in the plan, `height` how high up a wall (a point on a wall only). */
  drag: [payload: { selection: FloorPlanSelection; to: FloorPlanPoint; height?: number }]
  /** The drag is let go of. */
  dragEnd: [selection: FloorPlanSelection]
  /** Delete: remove what is selected. */
  remove: [selection: FloorPlanSelection]
  /** A point of a layer is put on a surface — dropped from the palette, or pressed with the point tool. */
  place: [element: LayerDragElement, seat: LayerPointSeat]
  /** A run or a surface is drawn (SIGN-2083): a place on a surface is pressed, in the plan's numbers. The same place twice is the end of it. */
  toolPlace: [point: FloorPlanPoint]
  /** Enter: the run or the surface that is drawn is done. */
  toolDone: []
  /** Backspace: the last place is taken away. */
  toolUndo: []
  /** Esc: stop drawing. */
  toolCancel: []
}>()

defineSlots<{
  /** Only with `fill`: what the host lays over the bottom of the stage, above the hint (a legend). */
  overlay?: () => unknown
}>()

const text = computed(() => floorPlan3dTexts(props.locale))
const theme = useTheme()

/** Ett trykk på en piltast snur så mye, og ett trykk på + eller − zoomer så mye. */
const ORBIT_STEP = Math.PI / 24
const ZOOM_STEP = 0.88

type Status = 'loading' | 'ready' | 'unavailable' | 'error'

const status = ref<Status>('loading')
const stage = ref<HTMLElement | null>(null)
const canvas = ref<HTMLCanvasElement | null>(null)
const renderer = shallowRef<FloorPlan3dRenderer | null>(null)
let observer: ResizeObserver | null = null
let unmounted = false

/** En temafarge som `#rrggbb`; temaet kan i prinsippet bære andre former, og da gjelder reserven. */
const themeColor = (name: string, fallback: string): string => {
  const value: unknown = theme.current.value.colors[name]

  if (typeof value !== 'string') {
    return fallback
  }

  // Kortformen `#abc` er `#aabbcc`.
  const full = /^#[0-9a-f]{3}$/i.test(value) ? `#${[...value.slice(1)].map((digit) => digit + digit).join('')}` : value

  return /^#[0-9a-f]{6}$/i.test(full) ? full.toLowerCase() : fallback
}

/** Kortflaten visningen står på, og tonene som gjelder der personen ikke har valgt farge. */
const surface = computed(() => themeColor('surface', '#ffffff'))

const tones = computed<FloorPlan3dTones>(() => {
  const ink = themeColor('on-surface', '')

  if (ink === '') {
    return DEFAULT_3D_TONES
  }

  return {
    // Gulvet som i plantegningen: kortflaten med et dryss blekk. Veggene litt
    // mørkere, inventaret mørkere igjen, og ruta et røykfarget glass.
    floor: mixHex(surface.value, ink, 0.08),
    wall: mixHex(surface.value, ink, 0.2),
    object: mixHex(surface.value, ink, 0.42),
    pane: mixHex(surface.value, ink, 0.55),
    // Inventarets lyse deler (porselen, madrass, puter) ligger nær kortflaten, de mørke (skjerm, glass, sokkel) nær blekket.
    objectSoft: mixHex(surface.value, ink, 0.28),
    objectStrong: mixHex(surface.value, ink, 0.66),
    // The marks of a sketch: the theme's own tones for «done» and «error».
    added: themeColor('success', ''),
    removed: themeColor('error', ''),
  }
})

/** How much of the action colour what is selected takes. */
const SELECTED_TINT = 0.6

/** The element a selection is in the scene: the kinds of its surfaces, and its id. A room is not tinted. */
const selectedInScene = computed<{ kinds: readonly string[]; id: string } | null>(() => {
  const selection = props.interactive ? props.selection : null

  switch (selection?.kind) {
    case 'wall':
      return { kinds: ['wall'], id: selection.wallId }
    case 'opening':
      return { kinds: ['pane', 'door'], id: selection.openingId }
    case 'object':
      return { kinds: ['object'], id: selection.objectId }
    case 'point':
    case 'run':
    case 'zone':
      return { kinds: ['layer'], id: selection.elementId }
    default:
      return null
  }
})

const scene = computed<FloorPlan3dScene>(() => {
  const built = buildFloorPlan3d(props.plan, tones.value, { marks: props.marks, layers: { hidden: props.hiddenLayers } })
  // What is being drawn shows while it is drawn, as in the plan (SIGN-2083).
  const drafted = props.interactive && props.tool?.path && props.tool.path.length > 0 ? layerDraftMeshes(props.plan.rooms[0]?.id ?? '', props.tool.layer, props.tool.path) : []
  const meshes = drafted.length > 0 ? [...built.meshes, ...drafted] : built.meshes
  const selected = selectedInScene.value
  const tint = hexToRgb(themeColor('primary', ''))

  if (selected === null || tint === null) {
    return { ...built, meshes }
  }

  const tinted = (color: Rgb): Rgb => [color[0] + (tint[0] - color[0]) * SELECTED_TINT, color[1] + (tint[1] - color[1]) * SELECTED_TINT, color[2] + (tint[2] - color[2]) * SELECTED_TINT]

  return { ...built, meshes: meshes.map((mesh) => (mesh.id === selected.id && selected.kinds.includes(mesh.kind) ? { ...mesh, color: tinted(mesh.color) } : mesh)) }
})

const show = (): void => {
  renderer.value?.setScene(scene.value, surface.value)
}

const fitToStage = (): void => {
  const element = stage.value

  if (element !== null) {
    renderer.value?.resize(element.clientWidth, element.clientHeight)
  }
}

const start = async (): Promise<void> => {
  status.value = 'loading'

  // Uten WebGL hentes ikke biblioteket: visningen sier fra med en gang.
  if (!floorPlan3dRuntime.isWebGlAvailable()) {
    status.value = 'unavailable'

    return
  }

  let create: Awaited<ReturnType<typeof floorPlan3dRuntime.loadRenderer>>

  try {
    // three.js lastes her, første gang en 3D-visning åpnes.
    create = await floorPlan3dRuntime.loadRenderer()
  } catch {
    status.value = 'error'

    return
  }

  if (unmounted || canvas.value === null) {
    return
  }

  try {
    renderer.value = create(canvas.value)
  } catch {
    // Nettleseren sa ja til WebGL, men ga ingen kontekst likevel (for mange åpne, eller slått av).
    status.value = 'unavailable'

    return
  }

  fitToStage()
  show()
  status.value = 'ready'

  if (typeof ResizeObserver !== 'undefined' && stage.value !== null) {
    observer = new ResizeObserver(fitToStage)
    observer.observe(stage.value)
  }
}

onMounted(() => void start())

// Planen er endret (lagret av en annen, eller redigert), eller temaet er
// byttet: scenen bygges på nytt. Kameraet står.
watch(scene, show)

onBeforeUnmount(() => {
  unmounted = true
  observer?.disconnect()
  renderer.value?.dispose()
  renderer.value = null
})

const reset = (): void => {
  renderer.value?.reset()
}

/**
 * Reads something from the view while it shows the rooms as they are: without
 * the marks, and in light tones on a white ground also when the app is dark.
 * Null when the view is not drawing (still loading, no WebGL) or the reading
 * failed. What the person looks at comes back afterwards.
 */
const readIllustration = async <T,>(read: (view: FloorPlan3dRenderer) => Promise<T>): Promise<T | null> => {
  const view = renderer.value

  if (view === null || status.value !== 'ready') {
    return null
  }

  try {
    view.setScene(buildIllustration3d(props.plan), ILLUSTRATION_3D_BACKGROUND)

    return await read(view)
  } catch {
    return null
  } finally {
    // What the person looks at comes back: the theme's tones and the marks.
    if (renderer.value === view) {
      show()
    }
  }
}

/**
 * A PNG of what the camera sees now: the rooms as they are, from the angle
 * the person has set. Null when the view is not drawing or the picture could
 * not be read.
 */
const snapshot = (): Promise<Blob | null> => readIllustration((view) => view.snapshot())

/**
 * The same picture together with where the camera stood when it was taken
 * (SIGN-2054), in the plan's own coordinates: metres, x to the right, y
 * downwards, `height` above the floor.
 */
const snapshotWithCamera = (): Promise<{ image: Blob; camera: FloorPlanCameraView } | null> =>
  readIllustration(async (view) => {
    // The camera is read in the same task as the frame is drawn: the two are the same moment.
    const camera = view.camera()

    return { image: await view.snapshot(), camera }
  })

defineExpose({ snapshot, snapshotWithCamera, status })

const onKeydown = (event: KeyboardEvent): void => {
  const view = renderer.value

  if (view === null || event.altKey || event.ctrlKey || event.metaKey) {
    return
  }

  if (onWorkKey(event)) {
    event.preventDefault()

    return
  }

  switch (event.key) {
    case 'ArrowLeft':
      view.orbit(-ORBIT_STEP, 0)
      break
    case 'ArrowRight':
      view.orbit(ORBIT_STEP, 0)
      break
    case 'ArrowUp':
      view.orbit(0, -ORBIT_STEP)
      break
    case 'ArrowDown':
      view.orbit(0, ORBIT_STEP)
      break
    case '+':
    case '=':
      view.zoom(ZOOM_STEP)
      break
    case '-':
    case '−':
      view.zoom(1 / ZOOM_STEP)
      break
    case 'Home':
    case '0':
      view.reset()
      break
    default:
      return
  }

  // Tasten er brukt: siden ruller ikke.
  event.preventDefault()
}

/* ---------- working in the view (SIGN-2079) ---------- */

const working = computed(() => props.interactive && status.value === 'ready')

/** A pointer that moves less than this many pixels has pressed, not dragged. */
const PRESS_SLACK = 4

/** What can be dragged in the view: furniture, and a point of a layer. */
type Movable = { kind: 'object'; roomId: string; objectId: string } | { kind: 'point'; roomId: string; elementId: string }

const movableOf = (selection: FloorPlanSelection | null): Movable | null =>
  selection?.kind === 'object'
    ? { kind: 'object', roomId: selection.roomId, objectId: selection.objectId }
    : selection?.kind === 'point'
      ? { kind: 'point', roomId: selection.roomId, elementId: selection.elementId }
      : null

interface Press {
  pointerId: number
  x: number
  y: number
  hit: FloorPlan3dHit | null
  selection: FloorPlanSelection | null
  /** What is dragged, when the press was on something that can be. */
  dragging: Movable | null
  moved: boolean
}

let press: Press | null = null
const dragging = ref(false)

/** The markers of the layers are never something to put a point on: the surface behind them is. */
const isMarker = (mesh: { kind: string }): boolean => mesh.kind === 'layer'

const typeOfPoint = (selection: { roomId: string; elementId: string }): string | null =>
  roomPoints(props.plan.rooms.find((room) => room.id === selection.roomId) ?? {}).find((point) => point.id === selection.elementId)?.type ?? null

// In the capture phase, so the view's own turning has not started when a drag of an element does.
const onPointerDown = (event: PointerEvent): void => {
  const view = renderer.value

  if (view === null || event.button !== 0) {
    return
  }

  const hit = view.pick(event.clientX, event.clientY)
  const selection = hit === null ? null : selectionOf3dHit(props.plan, hit)
  // While a point is drawn, a press places one: nothing is dragged.
  const movable = props.tool === null ? movableOf(selection) : null

  press = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, hit, selection, dragging: movable, moved: false }

  if (movable !== null) {
    view.setNavigation(false)
    stage.value?.setPointerCapture?.(event.pointerId)
    emit('select', movable)
  }
}

const onPointerMove = (event: PointerEvent): void => {
  const view = renderer.value

  if (press === null || view === null || event.pointerId !== press.pointerId) {
    return
  }

  if (!press.moved && Math.hypot(event.clientX - press.x, event.clientY - press.y) < PRESS_SLACK) {
    return
  }

  press.moved = true

  const target = press.dragging

  if (target === null) {
    return
  }

  dragging.value = true

  if (target.kind === 'object') {
    // Furniture stands on the floor: it follows the pointer over it.
    const to = view.pointAtHeight(event.clientX, event.clientY, 0)

    if (to !== null) {
      emit('drag', { selection: target, to })
    }

    return
  }

  const hit = view.pick(event.clientX, event.clientY, isMarker)
  const seat = hit === null ? null : pointSeatOf3dHit(props.plan, hit, typeOfPoint(target))

  // A point stays in its room: dragged over another room's surface it waits where it is.
  if (seat !== null && seat.roomId === target.roomId) {
    emit('drag', { selection: target, to: seat.position, ...(seat.mount === 'wall' && seat.height !== null ? { height: seat.height } : {}) })
  }
}

const onPointerUp = (event: PointerEvent): void => {
  const current = press

  if (current === null || event.pointerId !== current.pointerId) {
    return
  }

  press = null
  dragging.value = false

  if (current.dragging !== null) {
    renderer.value?.setNavigation(true)
    stage.value?.releasePointerCapture?.(event.pointerId)

    if (current.moved) {
      emit('dragEnd', current.dragging)
    }

    return
  }

  // The view was turned: nothing was pressed.
  if (current.moved || event.type === 'pointercancel') {
    return
  }

  if (props.tool?.kind === 'point') {
    const seat = current.hit === null || current.hit.kind === 'layer' ? null : pointSeatOf3dHit(props.plan, current.hit, props.tool.type)

    if (seat !== null) {
      emit('place', { layer: props.tool.layer, type: props.tool.type, label: props.tool.label ?? null }, seat)
    }

    return
  }

  // A run or a surface is drawn place by place, on whatever surface is pressed: a place on a wall is on the wall's line.
  if (props.tool !== null) {
    const seat = current.hit === null || current.hit.kind === 'layer' ? null : pointSeatOf3dHit(props.plan, current.hit, null)

    if (seat !== null) {
      emit('toolPlace', seat.position)
    }

    return
  }

  emit('select', current.selection)
}

/** Something from the layer palette is held over the view: the view says it takes it. */
const dropping = ref(false)

const onDragOver = (event: DragEvent): void => {
  if (hasLayerDrag(event.dataTransfer)) {
    event.preventDefault()
    dropping.value = true

    if (event.dataTransfer !== null) {
      event.dataTransfer.dropEffect = 'copy'
    }
  }
}

const onDragLeave = (): void => {
  dropping.value = false
}

const onDrop = (event: DragEvent): void => {
  const element = readLayerDrag(event.dataTransfer)

  dropping.value = false

  if (element === null) {
    return
  }

  event.preventDefault()

  const hit = renderer.value?.pick(event.clientX, event.clientY, isMarker) ?? null
  const seat = hit === null ? null : pointSeatOf3dHit(props.plan, hit, element.type)

  if (seat !== null) {
    stage.value?.focus({ preventScroll: true })
    emit('place', element, seat)
  }
}

const REMOVABLE: readonly string[] = ['opening', 'object', 'point', 'run', 'zone']

/** The keys of the work: Delete removes what is selected, Esc lets go. True when the key was used. */
const onWorkKey = (event: KeyboardEvent): boolean => {
  const selection = props.selection

  // While something is drawn the keys are the drawing's, as in the plan.
  if (working.value && props.tool !== null) {
    if (event.key === 'Enter') {
      emit('toolDone')

      return true
    }

    if (event.key === 'Backspace') {
      emit('toolUndo')

      return true
    }

    if (event.key === 'Escape') {
      emit('toolCancel')

      return true
    }
  }

  if (!working.value || selection === null) {
    return false
  }

  if ((event.key === 'Delete' || event.key === 'Backspace') && REMOVABLE.includes(selection.kind)) {
    emit('remove', selection)

    return true
  }

  if (event.key === 'Escape') {
    emit('select', null)

    return true
  }

  return false
}

// Bare en visning som tegner, lytter på tastaturet.
const listeners = computed(() => ({
  ...(status.value === 'ready' ? { keydown: onKeydown } : {}),
  ...(working.value
    ? {
        pointerdownCapture: onPointerDown,
        pointermove: onPointerMove,
        pointerup: onPointerUp,
        pointercancel: onPointerUp,
        dragover: onDragOver,
        dragleave: onDragLeave,
        drop: onDrop,
      }
    : {}),
}))
</script>

<template>
  <div class="plan-3d" :class="{ 'plan-3d--fill': fill }" data-testid="floor-plan-3d" :data-status="status">
    <p v-if="status === 'unavailable'" class="plan-3d-message" data-testid="floor-plan-3d-unavailable" role="status">
      {{ text.unavailable }}
    </p>

    <div v-else-if="status === 'error'" class="plan-3d-message" data-testid="floor-plan-3d-error" role="alert">
      <p>{{ text.loadError }}</p>
      <v-btn size="small" variant="outlined" @click="start">{{ text.retry }}</v-btn>
    </div>

    <template v-else>
      <!-- Visningen er ett bilde med navn; tegneflaten under er bare piksler. -->
      <div
        ref="stage"
        :aria-busy="status === 'loading'"
        :aria-label="label"
        class="plan-3d-stage"
        :class="{ 'plan-3d-stage--working': working, 'plan-3d-stage--dragging': dragging, 'plan-3d-stage--dropping': dropping }"
        :role="interactive ? 'application' : 'img'"
        :tabindex="status === 'ready' ? 0 : undefined"
        v-on="listeners"
      >
        <canvas ref="canvas" aria-hidden="true" class="plan-3d-canvas" />
        <div v-if="status === 'loading'" class="plan-3d-loading" data-testid="floor-plan-3d-loading">
          <v-progress-circular color="primary" indeterminate size="18" width="2" />
          <span>{{ text.loading }}</span>
        </div>
      </div>

      <div class="plan-3d-foot">
        <div v-if="fill && $slots.overlay" class="plan-3d-overlay"><slot name="overlay" /></div>
        <p class="plan-3d-hint">{{ interactive ? text.workHint : `${text.hint} ${text.keyboardHint}` }}</p>
        <v-btn
          class="plan-3d-reset"
          data-testid="floor-plan-3d-reset"
          :disabled="status !== 'ready'"
          prepend-icon="mdi-restore"
          size="small"
          variant="text"
          @click="reset"
        >
          {{ text.reset }}
        </v-btn>
      </div>
    </template>
  </div>
</template>

<style scoped>
.plan-3d {
  display: flex;
  flex-direction: column;
  gap: var(--nk-space-unit);
  min-width: 0;
}

/* Flaten visningen tegnes på: kortets egen farge, like høy som plantegningen
   får bli, og aldri høyere enn skjermen har plass til. */
.plan-3d-stage {
  background: rgb(var(--v-theme-surface));
  border-radius: var(--nk-radius-md);
  cursor: grab;
  height: min(520px, 62vh);
  min-height: 240px;
  overflow: hidden;
  position: relative;
  /* Fingeren snur og zoomer visningen; siden ruller ikke under den. */
  touch-action: none;
  width: 100%;
}

.plan-3d-stage:active {
  cursor: grabbing;
}

/* A place to work (SIGN-2079): the pointer selects; what is dragged is held. */
.plan-3d-stage--working {
  cursor: default;
}

.plan-3d-stage--dragging {
  cursor: grabbing;
}

.plan-3d-stage--dropping {
  outline: 2px dashed rgb(var(--v-theme-primary));
  outline-offset: -2px;
}

.plan-3d-stage:focus-visible {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: 2px;
}

.plan-3d-canvas {
  display: block;
  height: 100%;
  width: 100%;
}

.plan-3d-loading {
  align-items: center;
  color: var(--nk-text-secondary);
  display: flex;
  font-size: 0.9rem;
  gap: var(--nk-space-unit);
  inset: 0;
  justify-content: center;
  position: absolute;
}

.plan-3d-message {
  align-items: center;
  color: var(--nk-text-secondary);
  display: flex;
  flex-direction: column;
  font-size: 0.9rem;
  gap: var(--nk-space-unit);
  margin: 0;
  padding: calc(var(--nk-space-unit) * 5) calc(var(--nk-space-unit) * 2);
  text-align: center;
}

.plan-3d-message p {
  margin: 0;
}

.plan-3d-foot {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--nk-space-unit) / 2) calc(var(--nk-space-unit) * 2);
  justify-content: space-between;
}

.plan-3d-hint {
  color: var(--nk-text-secondary);
  font-size: 0.8rem;
  margin: 0;
}

/* A supporting action: neutral text, never the action colour. !important is needed against Vuetify's text-primary utility. */
.v-btn.plan-3d-reset {
  color: var(--nk-text-secondary) !important;
}

/* Fill mode (SIGN-2075): the view is the box it is given, and the stage is
   all of it. The hint and the reset button lie over the bottom edge of the
   stage, each on a chip of the surface so they read on whatever is drawn
   under them. Only the buttons take the pointer — a drag that starts on the
   hint still turns the view. */
.plan-3d--fill {
  display: block;
  height: 100%;
  min-height: 0;
  position: relative;
}

.plan-3d--fill .plan-3d-stage {
  height: 100%;
  min-height: 0;
}

.plan-3d--fill .plan-3d-message {
  height: 100%;
  justify-content: center;
}

.plan-3d--fill .plan-3d-foot {
  align-items: flex-end;
  bottom: 0;
  inset-inline: 0;
  padding: var(--nk-space-unit);
  pointer-events: none;
  position: absolute;
}

.plan-3d-overlay {
  flex: 1 1 100%;
  min-width: 0;
}

.plan-3d-overlay > * {
  pointer-events: auto;
}

.plan-3d--fill .plan-3d-hint {
  background: rgba(var(--v-theme-surface), 0.88);
  border-radius: var(--nk-radius-sm);
  flex: 1 1 0;
  max-width: max-content;
  padding: calc(var(--nk-space-unit) / 2) var(--nk-space-unit);
}

.plan-3d--fill .plan-3d-reset {
  background: rgba(var(--v-theme-surface), 0.88);
  pointer-events: auto;
}
</style>
