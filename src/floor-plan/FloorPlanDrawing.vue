<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useId, watch } from 'vue'
import type { FloorPlanDocument, FloorPlanPoint } from './model'
import { floorPlanBounds, measured, toFloorPlanObjectCategory, toFloorPlanOpeningKind } from './model'
import { distance, doorSwing, isInside, isSharedWall, midpoint, normalToward, readableAngle, roomCenter } from './floorPlanGeometry'
import { readableInk } from './floorPlanColors'
import { hitTest, SPLIT_END_REACH, splitTarget, type FloorPlanSelection } from './floorPlanEditing'
import { furniturePlan, type FurnitureShape } from './floorPlanFurniture'
import { sketchElementKey, type FloorPlanGhost, type FloorPlanMarks } from './sketchMarks'
import { floorPlanNames } from './floorPlanNames'
import { formatArea, formatLength } from './measurements'
import FloorPlanLayerShapes from './FloorPlanLayerShapes.vue'
import { findLayerElement, hitLayerElement, layerElementMiddle, roomPoints, roomRuns, roomZones } from './floorPlanLayers'
import { hasLayerDrag, readLayerDrag, type LayerDragElement } from './floorPlanLayerDrag'
import { layerElementShape } from './sketchMarks'
import { toBcp47 } from '../money'
import { fillFloorPlanText } from './textFiles'
import {
  clampFloorPlanView,
  fitFloorPlanView,
  FLOOR_PLAN_ZOOM_MAX,
  FLOOR_PLAN_ZOOM_MIN,
  FLOOR_PLAN_ZOOM_STEP,
  floorPlanPressAction,
  floorPlanViewToPixels,
  floorPlanViewToPlan,
  floorPlanWheelZoom,
  floorPlanZoomLevel,
  isFittedFloorPlanView,
  panFloorPlanView,
  zoomFloorPlanView,
  type FloorPlanView,
  type FloorPlanZoomState,
} from './floorPlanViewport'

/**
 * Tegner én plantegning (SIGN-794) som SVG av rommenes geometri. Planens
 * tall brukes som de er — meter, x mot høyre, y nedover — inne i én gruppe
 * som skaleres til plassen komponenten har; teksten står utenfor gruppa, så
 * skriften er like stor uansett hvor stor planen er.
 *
 * Gulvet er en rolig flate, veggene tykke streker, og åpningene er skåret ut
 * av veggen: en dør har blad og slagbue inn i rommet den hører til, et vindu
 * en tynn farget strek, en åpen passasje en stiplet. Hva noe er, leses fra
 * typefeltet (`kind`, `category`) — en type tegneren ikke kjenner, får et
 * nøytralt merke og gjettes ikke.
 *
 * Mål og navn skrives bare der det er plass på skjermen: en vegg som er
 * tegnet kortere enn ca. 46 px får ikke lengde, og et rom som er tegnet
 * mindre enn ca. 56 × 34 px får ikke navn og areal. En vegg som deles med et
 * annet rom får ikke lengde i tegningen av hele planen — tegn rommet alene
 * (en plan med bare det rommet) for å få alle veggene med mål. `compact`
 * tegner uten mål og navn (miniatyren i widgeten).
 *
 * Farger (SIGN-1980): har rommet en gulvfarge, fylles gulvet med den, og en
 * vegg tegnes i sin egen farge eller rommets veggfarge. Fargene er data
 * personen har valgt og kan være hva som helst; uten dem gjelder temaets
 * toner. Navnet i rommet, dørslagene og inventaret får blekket som leses
 * best på den valgte gulvfargen (inventaret som en svak tone av det), og en
 * farget vegg får en tynn kant i blekk, så en hvit vegg synes på et hvitt
 * kort.
 *
 * `interactive` gjør tegningen til arbeidsflaten i redigeringen: et trykk
 * velger det som ligger under (hjørne foran åpning foran inventar foran vegg
 * foran rom), hjørner, inventar og åpninger kan dras, og tastaturet flytter,
 * sletter og angrer. Tegningen endrer ingenting selv — den sier hva
 * personen gjorde (`select`, `drag`, `nudge`, `remove`, `undo`, `redo`), og
 * den som eier planen bruker redigeringsreglene. Uten `interactive` er
 * tegningen et bilde, som før.
 *
 * SIGN-1982: en dør tegnes med bladet ut fra enden den er hengslet i, på
 * siden den slår mot (en dør som ikke sier noe, tegnes som før). Den valgte
 * veggen får «A» ved starten og «B» ved slutten, så høydene i feltene kan
 * leses mot tegningen. Og med `split` er tegningen i delemodus: et trykk
 * velger et sted på omrisset til rommet som deles (`splitPick`), og
 * skillelinja vises fra det første stedet til der pekeren står.
 *
 * SIGN-1987: inventaret tegnes som det det er — et toalett som et toalett,
 * en seng som en seng — med symbolet typen (og utformingen) har i
 * `floorPlanFurniture`, strukket til inventarets bredde og dybde og dreid
 * som det står. Baksiden (sisternen, hodeenden) er kanten ved −y i
 * inventarets egen ramme. Er inventaret tegnet mindre enn ca. 18 px på den
 * korteste siden, tegnes bare omrisset — detaljene ville blitt en klatt — så
 * symbolet leses også i miniatyren. En type uten symbol er et rektangel, som
 * før. Treffflaten er hele inventarets rektangel, ikke streken.
 *
 * SIGN-2014: `marks` shows what a sketch has changed, on top of the plan. The
 * mark is a thin contour AROUND the element — never paint on it — so the
 * element keeps its own look: a wall that was painted blue is seen blue,
 * with the contour saying it was changed. New is a full line in the success
 * tone, moved a dashed one and changed a dotted one in the action colour,
 * and what was removed is drawn as a dashed ghost in the error tone where it
 * stood (a moved element gets a faint ghost where it came from). `attention` pulses the
 * elements a question asks the person to choose between, and `picked`
 * outlines the ones the person has pointed at. The colours are the theme's
 * roles, and never the only carrier of meaning: the one who shows the
 * drawing gives the legend and the text read aloud. Without `marks` the
 * drawing is exactly as before.
 *
 * `interactive="pick"` makes the drawing a place to point: a press says what
 * is under it (`select`) — an opening, an object, a wall or a room, never a
 * corner — and nothing can be dragged, moved or removed.
 *
 * SIGN-2048: a painted wall is SEEN. The wall line alone is too thin to carry
 * a colour, and where two rooms share a wall the neighbour's line lies on
 * top of it — so the colour is also drawn as a band along the wall's inner
 * face, on the floor of the room it belongs to, with a thin edge in ink so a
 * white wall shows on a light floor (and in dark mode). The band is cut at
 * doors and windows like the wall, lies under the furniture, and the contour
 * of a «changed» mark goes around it. A ceiling colour cannot be drawn in a
 * plan seen from above, and is not (SIGN-1981: it is seen in the 3D view) —
 * unless the one who shows the drawing asks for it with `showCeilingColor`:
 * then the room's label says it, with the word and a patch of the colour.
 *
 * The room's name and area stand in the middle of the room when nothing is
 * there. When furniture or a door's swing is, the label is moved to the
 * nearest place in the room where it covers none of it — and stays in the
 * middle when the room has no such place.
 *
 * `magnification` draws everything that has a fixed size on a screen —
 * texts, line widths, the air around the plan — that many times larger. A
 * picture that is larger than a screen (the file a sketch sends to the
 * project) asks for it, so the measurements can be read in the picture.
 *
 * SIGN-2075: `fill` makes the drawing fill the box it is given — it measures
 * its own width AND height and fits the plan into both, in the middle;
 * `maxHeight` is not read. The one who shows it gives it a box with a height
 * (a flex or grid cell). With `zoomable` as well, the person can zoom and
 * move the view: the wheel or a pinch zooms about the pointer, a drag on
 * what cannot be dragged moves the view (and so does the middle button, or
 * Space held, anywhere), and with the keyboard + and − zoom, 0 or Home fits,
 * and the arrows move the view when nothing is selected. Zoom is view state
 * only: 1 is fitted, `FLOOR_PLAN_ZOOM_MAX` the most. Texts and line widths
 * keep their size on the screen, so a zoomed drawing has room for more
 * measurements, not larger letters. `zoomIn()`, `zoomOut()` and `fit()` are
 * exposed for the host's own buttons, and `zoom` says where the view stands.
 * Who gets a press is one rule, `floorPlanPressAction`. Nothing is animated.
 * Without `fill` the drawing is exactly as before.
 */
const props = withDefaults(
  defineProps<{
    plan: FloorPlanDocument
    /** Navnet på tegningen for skjermlesere («Plantegning: 1. etasje»). */
    label: string
    /** The user's UI locale (`no`, `sv`, `pt-BR`): the measurements are written as that language writes them, and the furniture is named in it. */
    locale: string
    /** Uten mål og romnavn, med tynnere streker — for miniatyrer. */
    compact?: boolean
    /** Den største høyden tegningen får, i piksler. */
    maxHeight?: number
    /** Arbeidsflate i redigeringen: velg, dra og bruk tastaturet. `pick`: bare velg (SIGN-2014). */
    interactive?: boolean | 'pick'
    /** Det som er valgt (bare med `interactive`). */
    selection?: FloorPlanSelection | null
    /** Delemodus (bare med `interactive`): rommet som deles, og stedet skillelinja starter når det er valgt. */
    split?: { roomId: string; from: FloorPlanPoint | null; via?: readonly FloorPlanPoint[] } | null
    /** What a sketch has changed, drawn on top of the plan (SIGN-2014). Without it nothing is marked. */
    marks?: FloorPlanMarks | null
    /**
     * How many times its size on a screen everything with a fixed size is drawn (SIGN-2048): texts, line widths and
     * the air around the plan. 1 on a screen; a picture wider than a screen asks for more (2 for a picture 1600 px wide).
     */
    magnification?: number
    /**
     * Says a room's ceiling colour in its label (SIGN-2048): one more line, with the word and a patch of the colour.
     * Off by default — a plan seen from above shows no ceiling, and the colour is seen in the 3D view.
     */
    showCeilingColor?: boolean
    /** The trades' layers that are not shown (SIGN-2034): their points, runs and zones are neither drawn nor hit. */
    hiddenLayers?: readonly string[]
    /**
     * Drawing mode (only with `interactive`, SIGN-2034): an element of a layer is being drawn. Every press is a place
     * (`place`) instead of a selection; `path` is the places set so far, drawn with the stretch to where the pointer is.
     */
    tool?: { kind: 'point' | 'run' | 'zone'; layer: string; path: readonly FloorPlanPoint[] } | null
    /**
     * Draws the plan as a map without words (SIGN-2054): no measurements, no room names and no names on the furniture —
     * the walls, the openings and the objects alone, with the lines as they are. Off by default.
     */
    withoutTexts?: boolean
    /**
     * Fills the box it is given (SIGN-2075): the drawing measures its own width and height and fits the plan into
     * both. The host gives it a box with a height. `maxHeight` is not read. Off by default.
     */
    fill?: boolean
    /** With `fill`: the person can zoom and move the view (SIGN-2075). Off by default. */
    zoomable?: boolean
  }>(),
  {
    compact: false,
    maxHeight: undefined,
    interactive: false,
    selection: null,
    split: null,
    marks: null,
    magnification: 1,
    showCeilingColor: false,
    hiddenLayers: () => [],
    tool: null,
    withoutTexts: false,
    fill: false,
    zoomable: false,
  },
)

const emit = defineEmits<{
  /** Et trykk i tegningen: det som ligger under, eller null for tom flate. */
  select: [selection: FloorPlanSelection | null]
  /** Et hjørne, et inventar eller en åpning dras: `to` er dit ankerpunktet (hjørnet, midten) er dratt, i planens tall. */
  drag: [payload: { selection: FloorPlanSelection; to: FloorPlanPoint }]
  /** Draget er sluppet. */
  dragEnd: [selection: FloorPlanSelection]
  /** Piltastene: flytt det valgte hjørnet eller inventaret så mange meter. */
  nudge: [payload: { selection: FloorPlanSelection; dx: number; dy: number }]
  /** Delete: fjern den valgte åpningen eller det valgte inventaret. */
  remove: [selection: FloorPlanSelection]
  undo: []
  redo: []
  /** Delemodus: et sted i tegningen er valgt for skillelinja, i planens tall. */
  /** `reach`: hvor nær omrisset trykket regnes som enden av linja, i meter — fingeren eller pekeren treffer like lett uansett forstørrelse. */
  splitPick: [point: FloorPlanPoint, reach: number]
  /** Det siste punktet i skillelinja tas bort (Backspace). */
  splitUndo: []
  /** Delemodus: Esc avbryter delingen. */
  splitCancel: []
  /** Drawing mode: a place in the drawing is pressed, in the plan's numbers. `reach`: how near a wall counts as on it, in metres. */
  place: [point: FloorPlanPoint, reach: number]
  /** Drawing mode: Enter — the run or the zone that is drawn is done. */
  toolDone: []
  /** Drawing mode: Backspace — the last place is taken away. */
  toolUndo: []
  /** Drawing mode: Esc — stop drawing. */
  toolCancel: []
  /** An element of a layer was dragged from the palette and dropped here (SIGN-2079): what it is, and the place in the plan's numbers. Only in the editor. */
  dropElement: [element: LayerDragElement, point: FloorPlanPoint]
  /** With `zoomable`: the view was zoomed, moved or fitted — the level, and what can be done from here. */
  zoom: [state: FloorPlanZoomState]
}>()

const names = computed(() => floorPlanNames(props.locale))

/** Bredden tegningen regner med til den er målt (og i tester, der ingenting har bredde). */
const FALLBACK_WIDTH = 640
const FALLBACK_WIDTH_COMPACT = 96
const MAX_HEIGHT = 520
const MAX_HEIGHT_COMPACT = 72
/** Lufta rundt planen: plass til veggmålene på utsiden. */
const PADDING = 30
const PADDING_COMPACT = 3
const WALL_WIDTH = 4
const WALL_WIDTH_COMPACT = 1.5
const THIN_WIDTH = 1.25
const THIN_WIDTH_COMPACT = 0.75
/** Hvor langt utenfor veggen målet står. */
const WALL_LABEL_OFFSET = 13
/** Den korteste veggen, slik den er tegnet, som får lengden sin skrevet. */
const WALL_LABEL_MIN_LENGTH = 46
/** Det minste rommet, slik det er tegnet, som får navn og areal. */
const ROOM_LABEL_MIN_WIDTH = 56
const ROOM_LABEL_MIN_HEIGHT = 34
/** Omtrent hvor bredt ett tegn i romnavnet er: et navn som er bredere enn rommet, skrives ikke. */
const ROOM_LABEL_CHAR = 7.2
const ROOM_LINE_HEIGHT = 16
/** The air a room's label keeps to furniture, and to the walls, when it is moved away from the middle. */
const ROOM_LABEL_CLEARANCE = 4
const ROOM_LABEL_WALL_CLEARANCE = 9
/** How fine the places a label can be moved to are searched, in pixels — and the most steps across a room. */
const ROOM_LABEL_STEP = 6
const ROOM_LABEL_MAX_STEPS = 60
/** The patch of the ceiling colour in a room's label, and the gap to the word beside it. */
const CEILING_PATCH = 10
const CEILING_PATCH_GAP = 5
/** How wide the band of a wall's colour is, along the wall's inner face. */
const WALL_PAINT_WIDTH = 5
const WALL_PAINT_WIDTH_COMPACT = 1.5
/** How far inside a wall it is looked for the room's floor, in metres — which side of the wall the room is on. */
const INNER_FACE_PROBE = 0.05

/** Hvor nær et hjørne, en åpning eller en vegg et trykk må være, i piksler: romsligere for en finger enn for en mus. */
const HIT_TOLERANCE = 9
const HIT_TOLERANCE_TOUCH = 18
/** Hvor langt pekeren må flytte seg før et trykk regnes som et drag. */
const DRAG_THRESHOLD = 3
/** Ett trykk på en piltast flytter én centimeter. */
const NUDGE_STEP = 0.01
const CORNER_RADIUS = 5
/** Den korteste siden et inventar må ha, slik det er tegnet, for at detaljene i symbolet skal tegnes. */
const OBJECT_DETAIL_MIN = 18

/** The drawing takes the pointer and the keyboard: as the editor's work surface, or only to point (`pick`). */
/** Drawn without measurements and names: a miniature, or a map asked for without words. */
const wordless = computed(() => props.compact || props.withoutTexts)
const live = computed(() => props.interactive !== false)
/** The work surface of the editor: corners, dragging and the editing keys. */
const editing = computed(() => props.interactive === true)

const host = ref<HTMLElement | null>(null)
const svgElement = ref<SVGSVGElement | null>(null)
const hostWidth = ref(0)
/** Only read with `fill`: the height of the box the drawing is given. */
const hostHeight = ref(0)
let observer: ResizeObserver | null = null

onMounted(() => {
  if (!host.value) {
    return
  }

  hostWidth.value = host.value.clientWidth
  hostHeight.value = host.value.clientHeight

  if (typeof ResizeObserver === 'undefined') {
    return
  }

  observer = new ResizeObserver((entries) => {
    hostWidth.value = entries[0]?.contentRect.width ?? hostWidth.value
    hostHeight.value = entries[0]?.contentRect.height ?? hostHeight.value
  })
  observer.observe(host.value)
})

onBeforeUnmount(() => {
  observer?.disconnect()
})

const maskId = `floor-plan-openings-${useId()}`
const paintMaskId = `${maskId}-paint`

const wallWidth = computed(() => (props.compact ? WALL_WIDTH_COMPACT : WALL_WIDTH))
const thinWidth = computed(() => (props.compact ? THIN_WIDTH_COMPACT : THIN_WIDTH))
const wallPaintWidth = computed(() => (props.compact ? WALL_PAINT_WIDTH_COMPACT : WALL_PAINT_WIDTH))

/** How many times larger than on a screen the fixed sizes are drawn; anything that is not a size is 1. */
const magnification = computed(() => (Number.isFinite(props.magnification) && props.magnification > 0 ? props.magnification : 1))

/** A size in screen pixels as it is drawn: magnified. */
const sized = (pixels: number): number => pixels * magnification.value

/** The texts follow the magnification through one variable; on a screen (1) nothing is set. */
const svgStyle = computed(() => (magnification.value === 1 ? undefined : { '--fp-magnification': String(magnification.value) }))

/**
 * Rammen: planens ytterkant pluss luft, i piksler. Målestokken er den
 * største som får hele planen inn i bredden komponenten har og høyden den
 * får bruke.
 */
/** The view the person has zoomed or moved to (only with `fill` and `zoomable`); null is the fitted view. */
const chosenView = shallowRef<FloorPlanView | null>(null)
const zooming = computed(() => props.fill && props.zoomable)
/** The air around the fitted plan, in pixels. */
const viewPadding = computed(() => sized(props.compact ? PADDING_COMPACT : PADDING))

/** With `fill`: the box the drawing fills. Until it is measured (and in tests, where nothing has a size) it is the size the drawing has always fallen back on. */
const box = computed(() => ({
  width: hostWidth.value > 0 ? hostWidth.value : props.compact ? FALLBACK_WIDTH_COMPACT : FALLBACK_WIDTH,
  height: hostHeight.value > 0 ? hostHeight.value : props.compact ? MAX_HEIGHT_COMPACT : MAX_HEIGHT,
}))

/** With `fill`: the frame is the box itself, and the plan stands in it where the view says. */
const filledFrame = (bounds: NonNullable<ReturnType<typeof floorPlanBounds>>) => {
  const fitted = fitFloorPlanView(bounds, box.value, viewPadding.value)
  // The plan or the box may have changed since the person chose the view: it is kept inside the limits as they are now.
  const view = chosenView.value === null || !zooming.value ? fitted : clampFloorPlanView(chosenView.value, bounds, box.value, viewPadding.value)
  const { width, height } = box.value

  return {
    bounds,
    scale: view.scale,
    width,
    height,
    viewBox: `0 0 ${round(width)} ${round(height)}`,
    transform: `translate(${round(view.x)} ${round(view.y)}) scale(${round(view.scale, 4)})`,
    toPixels: (point: FloorPlanPoint): FloorPlanPoint => floorPlanViewToPixels(view, point),
    toPlan: (pixel: FloorPlanPoint): FloorPlanPoint => floorPlanViewToPlan(view, pixel),
    view,
    zoom: floorPlanZoomLevel(view, fitted),
    fitted: isFittedFloorPlanView(view, fitted),
  }
}

const fittedFrame = computed(() => {
  const bounds = floorPlanBounds(props.plan)

  if (bounds === null) {
    return null
  }

  if (props.fill) {
    return filledFrame(bounds)
  }

  const padding = sized(props.compact ? PADDING_COMPACT : PADDING)
  const availableWidth = hostWidth.value > 0 ? hostWidth.value : props.compact ? FALLBACK_WIDTH_COMPACT : FALLBACK_WIDTH
  const availableHeight = props.maxHeight ?? (props.compact ? MAX_HEIGHT_COMPACT : MAX_HEIGHT)
  // En plan uten utstrekning i én retning (én vegg) får en liten flate å stå på.
  const planWidth = Math.max(bounds.maxX - bounds.minX, 0.01)
  const planHeight = Math.max(bounds.maxY - bounds.minY, 0.01)
  const scale = Math.max(
    Math.min((availableWidth - padding * 2) / planWidth, (availableHeight - padding * 2) / planHeight),
    0.01,
  )
  const width = round(planWidth * scale + padding * 2)
  const height = round(planHeight * scale + padding * 2)

  return {
    bounds,
    scale,
    width,
    height,
    viewBox: `0 0 ${width} ${height}`,
    transform: `translate(${round(padding - bounds.minX * scale)} ${round(padding - bounds.minY * scale)}) scale(${round(scale, 4)})`,
    toPixels: (point: FloorPlanPoint): FloorPlanPoint => ({
      x: (point.x - bounds.minX) * scale + padding,
      y: (point.y - bounds.minY) * scale + padding,
    }),
    toPlan: (pixel: FloorPlanPoint): FloorPlanPoint => ({
      x: (pixel.x - padding) / scale + bounds.minX,
      y: (pixel.y - padding) / scale + bounds.minY,
    }),
    view: { scale, x: padding - bounds.minX * scale, y: padding - bounds.minY * scale },
    zoom: 1,
    fitted: true,
  }
})

// Mens noe dras står rammen stille: ellers ville tegningen skalert seg om
// under pekeren hver gang planen ble større eller mindre.
const dragFrame = shallowRef<typeof fittedFrame.value>(null)
const frame = computed(() => dragFrame.value ?? fittedFrame.value)

function round(value: number, digits = 2): number {
  const factor = 10 ** digits

  return Math.round(value * factor) / factor
}

/** En strekbredde i piksler, uttrykt i planens tall (gruppa er skalert). */
const stroke = (pixels: number): number => (frame.value ? round(sized(pixels) / frame.value.scale, 5) : 0)

const rooms = computed(() =>
  props.plan.rooms.map((room) => ({
    room,
    center: roomCenter(room.outline),
    points: room.outline.map((point) => `${point.x},${point.y}`).join(' '),
    // Fargen personen har valgt for gulvet, og blekket som leses best oppå den.
    floorColor: room.floorColor ?? null,
    ink: readableInk(room.floorColor),
  })),
)

const walls = computed(() =>
  props.plan.rooms.flatMap((room) =>
    // Veggens egen farge vinner over rommets veggfarge; uten noen av dem gjelder temaets blekk.
    room.walls.map((wall) => ({ ...wall, roomId: room.id, paint: wall.color ?? room.wallColor ?? null })),
  ),
)

const paintedWalls = computed(() => walls.value.filter((wall) => wall.paint !== null))

/**
 * The unit vector across a wall that points into the room: the side where
 * the floor is, just inside the wall's middle. A wall with floor on both
 * sides (it stands in the room) or on neither gets the side of the room's
 * middle. Null for a wall without length.
 */
const innerNormal = (wall: { start: FloorPlanPoint; end: FloorPlanPoint }, outline: readonly FloorPlanPoint[], center: FloorPlanPoint | null): FloorPlanPoint | null => {
  const normal = normalToward(wall.start, wall.end, null)

  if (normal === null) {
    return null
  }

  const middle = midpoint(wall.start, wall.end)
  const floorAt = (side: number): boolean => isInside({ x: middle.x + normal.x * INNER_FACE_PROBE * side, y: middle.y + normal.y * INNER_FACE_PROBE * side }, outline)
  const ahead = floorAt(1)

  return ahead === floorAt(-1) ? normalToward(wall.start, wall.end, center) : ahead ? normal : { x: -normal.x, y: -normal.y }
}

/**
 * The colour of each painted wall as a band along its inner face (SIGN-2048):
 * a line beside the wall, on the floor of its own room, from one neighbouring
 * wall's face to the other's. `side` says which side of the wall — seen from
 * its start towards its end — the band is on: 1 is the right of the line as
 * the plan is drawn, −1 the left.
 */
const wallPaints = computed(() => {
  if (!frame.value) {
    return []
  }

  const inset = stroke(wallWidth.value / 2)
  const offset = stroke(wallWidth.value / 2 + wallPaintWidth.value / 2)

  return rooms.value.flatMap(({ room, center, ink }) =>
    room.walls.flatMap((wall) => {
      const paint = wall.color ?? room.wallColor ?? null
      const length = distance(wall.start, wall.end)
      const inward = paint === null ? null : innerNormal(wall, room.outline, center)

      if (paint === null || inward === null || length <= inset * 2) {
        return []
      }

      const along = { x: (wall.end.x - wall.start.x) / length, y: (wall.end.y - wall.start.y) / length }

      return [
        {
          key: `${room.id}:${wall.id}`,
          wallId: wall.id,
          paint,
          // On a floor colour the person chose, the edge is the ink that reads on it.
          ink,
          side: inward.x * -along.y + inward.y * along.x >= 0 ? 1 : -1,
          x1: round(wall.start.x + along.x * inset + inward.x * offset, 5),
          y1: round(wall.start.y + along.y * inset + inward.y * offset, 5),
          x2: round(wall.end.x - along.x * inset + inward.x * offset, 5),
          y2: round(wall.end.y - along.y * inset + inward.y * offset, 5),
        },
      ]
    }),
  )
})

/** Which side of a wall its colour band is on, by the wall's key as an element of a sketch — the contour of a mark goes around it. */
const wallPaintSides = computed(() => new Map(wallPaints.value.map((band) => [sketchElementKey('wall', band.wallId), band.side])))

/** En form i symbolet som `d` for en `<path>` (linjer og mangekanter). */
const pathData = (shape: Extract<FurnitureShape, { kind: 'path' }>): string =>
  `${shape.points.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x} ${point.y}`).join(' ')}${shape.closed ? ' Z' : ''}`

/** Navnet på typen, for den som holder pekeren over symbolet eller leser tegningen opp. */
const objectName = (category: string): string => {
  const known = toFloorPlanObjectCategory(category)

  return known === null ? names.value.furniture : names.value.objects[known]
}

const objects = computed(() => {
  const scale = frame.value?.scale ?? 0

  return rooms.value.flatMap(({ room, ink }) =>
    room.objects.map((object) => {
      const degrees = round((object.rotation * 180) / Math.PI, 3)
      // Så lite at detaljene ikke kan leses: bare omrisset tegnes.
      const detailed = Math.min(object.width, object.depth) * scale >= sized(OBJECT_DETAIL_MIN)

      return {
        key: `${room.id}:${object.id}`,
        roomId: room.id,
        id: object.id,
        ink,
        category: object.category,
        name: objectName(object.category),
        // Rektangelet rundt inventaret: det som markeres når inventaret er valgt.
        x: object.center.x - object.width / 2,
        y: object.center.y - object.depth / 2,
        width: object.width,
        height: object.depth,
        radius: Math.min(object.width, object.depth) * 0.18,
        transform: `rotate(${degrees} ${object.center.x} ${object.center.y})`,
        // Symbolet er regnet i inventarets egen ramme: flyttet til midtpunktet og dreid.
        frame: `translate(${object.center.x} ${object.center.y}) rotate(${degrees})`,
        shapes: furniturePlan(object)
          .filter((shape) => shape.stroke !== 'none' || shape.fill !== 'none')
          // A beam is nothing but its dashed outline, so that stays too (SIGN-2014).
          .filter((shape) => detailed || shape.stroke === 'outline' || shape.stroke === 'dashed'),
      }
    }),
  )
})

const openings = computed(() =>
  rooms.value.flatMap(({ room, center, ink }) =>
    room.openings.map((opening) => {
      const kind = toFloorPlanOpeningKind(opening.kind)

      return {
        id: `${room.id}:${opening.id}`,
        roomId: room.id,
        openingId: opening.id,
        ink,
        // Typen bestemmer tegnet; en ukjent type får det nøytrale merket.
        kind: kind ?? 'unknown',
        start: opening.start,
        end: opening.end,
        // Døra sier selv hvor den er hengslet og hvilken vei den slår; sier den ingenting, tegnes den som før.
        swing: kind === 'door' ? doorSwing(opening.start, opening.end, center, opening) : null,
      }
    }),
  ),
)

/** Stiplingen på en åpen passasje, i planens tall. */
const dashes = computed(() => `${stroke(4)} ${stroke(4)}`)

/** Maska som skjærer åpningene ut av veggene: hvitt beholder, svart fjerner. */
const mask = computed(() => {
  if (!frame.value) {
    return null
  }

  const { bounds } = frame.value
  // I redigeringen kan en vegg dras langt utenfor rammen: maska dekker alt planen kan nå.
  const margin = editing.value ? 2000 : stroke(wallWidth.value * 2 + 8)

  return {
    x: bounds.minX - margin,
    y: bounds.minY - margin,
    width: bounds.maxX - bounds.minX + margin * 2,
    height: bounds.maxY - bounds.minY + margin * 2,
    // Litt bredere enn veggen, så ingenting står igjen når skanningen ikke ligger helt på linjen.
    cut: stroke(wallWidth.value + 3),
    // The colour bands lie beside the wall: the cut that opens them for a door reaches past them on both sides.
    paintCut: stroke(wallWidth.value + wallPaintWidth.value * 2 + 3),
  }
})

interface WallLabel {
  key: string
  text: string
  x: number
  y: number
  transform: string
}

/**
 * Lengden på hver yttervegg, skrevet langs veggen på utsiden av rommet. En
 * vegg som deles med et annet rom får ikke mål her (utsiden er naborommet,
 * der målet ville stått oppå inventar, dører og romnavn), og heller ikke en
 * vegg som er tegnet for kort til at tallet får plass.
 */
const wallLabels = computed<WallLabel[]>(() => {
  const drawing = frame.value

  if (!drawing || wordless.value) {
    return []
  }

  return rooms.value.flatMap(({ room, center }) => {
    const others = rooms.value.filter((other) => other.room.id !== room.id).map((other) => other.room.outline)

    return room.walls.flatMap((wall) => {
      const length = distance(wall.start, wall.end)
      const outward = normalToward(wall.start, wall.end, center, true)

      if (outward === null || length * drawing.scale < sized(WALL_LABEL_MIN_LENGTH) || isSharedWall(wall.start, wall.end, center, others)) {
        return []
      }

      const anchor = drawing.toPixels(midpoint(wall.start, wall.end))
      const x = round(anchor.x + outward.x * sized(WALL_LABEL_OFFSET))
      const y = round(anchor.y + outward.y * sized(WALL_LABEL_OFFSET))

      return [
        {
          key: `${room.id}:${wall.id}`,
          text: formatLength(length, props.locale),
          x,
          y,
          transform: `rotate(${round(readableAngle(wall.start, wall.end))} ${x} ${y})`,
        },
      ]
    })
  })
})

interface RoomLabel {
  key: string
  name: string
  area: string
  x: number
  y: number
  /** Gulvfargen personen har valgt, og blekket som leses på den; null gir temaets farger. */
  floorColor: string | null
  ink: string | null
  /** The ceiling colour the person chose (SIGN-2048), with where its line, its patch and its word stand. Null without one. */
  ceiling: { color: string; y: number; patchX: number; patchY: number; textX: number } | null
}

const lineHeight = computed(() => sized(ROOM_LINE_HEIGHT))

interface PixelBox {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

/** The rectangle around some points of the plan as they are drawn, in pixels. */
const boxAround = (points: readonly FloorPlanPoint[], toPixels: (point: FloorPlanPoint) => FloorPlanPoint): PixelBox => {
  const pixels = points.map(toPixels)

  return {
    minX: Math.min(...pixels.map((pixel) => pixel.x)),
    minY: Math.min(...pixels.map((pixel) => pixel.y)),
    maxX: Math.max(...pixels.map((pixel) => pixel.x)),
    maxY: Math.max(...pixels.map((pixel) => pixel.y)),
  }
}

/** The corners of an object's (turned) rectangle. */
const objectCorners = (object: FloorPlanDocument['rooms'][number]['objects'][number]): FloorPlanPoint[] => {
  const cos = Math.cos(object.rotation)
  const sin = Math.sin(object.rotation)

  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([sideX, sideY]) => {
    const localX = (sideX * object.width) / 2
    const localY = (sideY * object.depth) / 2

    return { x: object.center.x + localX * cos - localY * sin, y: object.center.y + localX * sin + localY * cos }
  })
}

/**
 * What a room's label must not cover (SIGN-2048), as rectangles in pixels:
 * the furniture of every room, and the floor every door swings over — the
 * square between the opening, the leaf and the arc.
 */
const labelObstacles = computed<PixelBox[]>(() => {
  const drawing = frame.value

  if (!drawing || wordless.value) {
    return []
  }

  return [
    ...props.plan.rooms.flatMap((room) => room.objects.map((object) => boxAround(objectCorners(object), drawing.toPixels))),
    ...openings.value.flatMap((opening) => (opening.swing === null ? [] : [boxAround([opening.start, opening.end, opening.swing.leaf.to], drawing.toPixels)])),
  ]
})

/**
 * Where the middle of a room's label stands (SIGN-2048), in pixels: in the
 * middle of the room when the label covers no furniture and no door's swing
 * there — exactly as before. Otherwise the place nearest the middle where
 * the label, with a little air around it, lies on the floor inside the walls
 * and covers nothing. A room with no such place keeps the label in the
 * middle: a label on a table is better than no label.
 */
const labelSpot = (
  room: FloorPlanDocument['rooms'][number],
  boxes: readonly PixelBox[],
  toPixels: (point: FloorPlanPoint) => FloorPlanPoint,
  middle: FloorPlanPoint,
  width: number,
  height: number,
): FloorPlanPoint => {
  const air = sized(ROOM_LABEL_CLEARANCE)
  const covers = (at: FloorPlanPoint): boolean =>
    boxes.some((box) => at.x + width / 2 + air > box.minX && at.x - width / 2 - air < box.maxX && at.y + height / 2 + air > box.minY && at.y - height / 2 - air < box.maxY)

  if (!covers(middle)) {
    return middle
  }

  const outline = room.outline.map(toPixels)
  const reachX = width / 2 + sized(ROOM_LABEL_WALL_CLEARANCE)
  const reachY = height / 2 + sized(ROOM_LABEL_WALL_CLEARANCE)
  // Inside the walls: the label's corners, sides and middle are on the floor, and no corner of the room pokes into it.
  const onFloor = (at: FloorPlanPoint): boolean =>
    [-1, 0, 1].every((sideX) => [-1, 0, 1].every((sideY) => isInside({ x: at.x + sideX * reachX, y: at.y + sideY * reachY }, outline))) &&
    !outline.some((corner) => Math.abs(corner.x - at.x) < reachX && Math.abs(corner.y - at.y) < reachY)

  const minX = Math.min(...outline.map((corner) => corner.x))
  const maxX = Math.max(...outline.map((corner) => corner.x))
  const minY = Math.min(...outline.map((corner) => corner.y))
  const maxY = Math.max(...outline.map((corner) => corner.y))
  const step = Math.max(sized(ROOM_LABEL_STEP), Math.max(maxX - minX, maxY - minY) / ROOM_LABEL_MAX_STEPS)
  let best: { at: FloorPlanPoint; gap: number } | null = null

  // The places are counted out from the middle, so the label can move straight to the side or straight up or down.
  for (let column = Math.ceil((minX - middle.x) / step); middle.x + column * step <= maxX; column += 1) {
    for (let row = Math.ceil((minY - middle.y) / step); middle.y + row * step <= maxY; row += 1) {
      const at = { x: middle.x + column * step, y: middle.y + row * step }
      const gap = Math.hypot(at.x - middle.x, at.y - middle.y)

      if ((best === null || gap < best.gap - 1e-6) && !covers(at) && onFloor(at)) {
        best = { at, gap }
      }
    }
  }

  return best?.at ?? middle
}

/**
 * Navnet og gulvarealet i rommet — bare når rommet er tegnet stort nok til
 * at begge linjene får plass. Et navn som er bredere enn rommet, skrives
 * ikke; arealet står da alene. Etiketten står midt i rommet, eller ved siden
 * av inventaret og dørslagene når det står noe der (`labelSpot`). Med
 * `showCeilingColor` sier en linje til rommets takfarge — ordet og en rute i
 * fargen — når rommet har en og er høyt nok.
 */
const roomLabels = computed<RoomLabel[]>(() => {
  const drawing = frame.value

  if (!drawing || wordless.value) {
    return []
  }

  return rooms.value.flatMap(({ room, center, floorColor, ink }) => {
    if (center === null) {
      return []
    }

    const xs = room.outline.map((point) => point.x)
    const ys = room.outline.map((point) => point.y)
    const roomWidth = (Math.max(...xs) - Math.min(...xs)) * drawing.scale
    const roomHeight = (Math.max(...ys) - Math.min(...ys)) * drawing.scale

    if (roomWidth < sized(ROOM_LABEL_MIN_WIDTH) || roomHeight < sized(ROOM_LABEL_MIN_HEIGHT)) {
      return []
    }

    const char = sized(ROOM_LABEL_CHAR)
    const area = formatArea(measured(room.measurements.floorArea), props.locale)
    const name = room.name.length * char <= roomWidth ? room.name : ''

    if (name === '' && area === '') {
      return []
    }

    const textLines = (name === '' ? 0 : 1) + (area === '' ? 0 : 1)
    const ceilingWidth = sized(CEILING_PATCH + CEILING_PATCH_GAP) + names.value.ceiling.length * char
    // The ceiling's line is written when it is asked for, and the room has the colour and room for one more line.
    const ceilingColor =
      props.showCeilingColor && room.ceilingColor && ceilingWidth <= roomWidth && roomHeight >= sized(ROOM_LABEL_MIN_HEIGHT) + lineHeight.value ? room.ceilingColor : null
    const lines = textLines + (ceilingColor === null ? 0 : 1)
    const width = Math.max(name.length * char, area.length * char, ceilingColor === null ? 0 : ceilingWidth)
    const spot = labelSpot(room, labelObstacles.value, drawing.toPixels, drawing.toPixels(center), width, lines * lineHeight.value)
    const x = round(spot.x)
    const y = round(spot.y - ((lines - 1) * lineHeight.value) / 2)
    const ceilingY = y + textLines * lineHeight.value

    return [
      {
        key: room.id,
        name,
        area,
        x,
        y,
        floorColor,
        ink,
        ceiling:
          ceilingColor === null
            ? null
            : {
                color: ceilingColor,
                y: round(ceilingY),
                patchX: round(x - ceilingWidth / 2),
                patchY: round(ceilingY - sized(CEILING_PATCH) / 2),
                textX: round(x - ceilingWidth / 2 + sized(CEILING_PATCH + CEILING_PATCH_GAP)),
              },
      },
    ]
  })
})

/* ------------------------------------------------------------------ */
/* Marks: what a sketch has changed (SIGN-2014)                        */
/* ------------------------------------------------------------------ */

const hiddenLayerSet = computed(() => new Set(props.hiddenLayers))

type Overlay = {
  id: string
  /** `ghost` (a base element), `mark` (a changed element), `attention` (a candidate) or `picked` (pointed at). */
  layer: 'ghost' | 'mark' | 'attention' | 'picked'
  key: string
  /** The change for ghosts and marks; the layer itself otherwise. */
  tone: string
  shape: FloorPlanGhost['shape']
}

/** Every element of the plan that is drawn, as the shape a mark on it takes. */
const elementShapes = computed(() => {
  const shapes = new Map<string, FloorPlanGhost['shape']>()

  if (props.marks === null) {
    return shapes
  }

  for (const room of props.plan.rooms) {
    shapes.set(sketchElementKey('room', room.id), { kind: 'outline', points: room.outline })

    for (const wall of room.walls) {
      shapes.set(sketchElementKey('wall', wall.id), { kind: 'line', of: 'wall', start: wall.start, end: wall.end })
    }

    for (const opening of room.openings) {
      shapes.set(sketchElementKey('opening', opening.id), { kind: 'line', of: 'opening', start: opening.start, end: opening.end })
    }

    for (const object of room.objects) {
      shapes.set(sketchElementKey('object', object.id), { kind: 'box', center: object.center, width: object.width, depth: object.depth, rotation: object.rotation })
    }

    // The trades' layers (SIGN-2034); a hidden layer has no marks either.
    for (const [kind, elements] of [['point', roomPoints(room)], ['run', roomRuns(room)], ['zone', roomZones(room)]] as const) {
      for (const element of elements) {
        const shape = hiddenLayerSet.value.has(element.layer) ? null : layerElementShape(kind, element)

        if (shape !== null) {
          shapes.set(sketchElementKey(kind, element.id), shape)
        }
      }
    }
  }

  return shapes
})

const overlays = computed<Overlay[]>(() => {
  const marks = props.marks

  if (marks === null) {
    return []
  }

  const onPlan = (layer: Overlay['layer'], key: string, tone: string): Overlay[] => {
    const shape = elementShapes.value.get(key)

    return shape === undefined ? [] : [{ id: `${layer}:${key}`, layer, key, tone, shape }]
  }

  return [
    // Ghosts first, so what stands now is drawn on top of what stood there.
    ...marks.ghosts.map((ghost): Overlay => ({ id: `ghost:${ghost.key}`, layer: 'ghost', key: ghost.key, tone: ghost.change, shape: ghost.shape })),
    ...Object.entries(marks.elements).flatMap(([key, change]) => onPlan('mark', key, change)),
    ...(marks.picked ?? []).flatMap((key) => onPlan('picked', key, 'picked')),
    ...(marks.attention ?? []).flatMap((key) => onPlan('attention', key, 'attention')),
  ]
})

const overlayClasses = (overlay: Overlay): string[] => [
  `fp-${overlay.layer}`,
  `fp-${overlay.layer}--${overlay.tone}`,
  `fp-${overlay.layer}--${overlay.shape.kind === 'line' ? overlay.shape.of : overlay.shape.kind}`,
]

/** The element's key as a data attribute named after the layer (`data-mark="wall:…"`). */
const overlayData = (overlay: Overlay): Record<string, string> => ({ [`data-${overlay.layer}`]: overlay.key })

/** How wide the line of an overlay is, in the plan's numbers. */
const overlayLineWidth = (overlay: Overlay): number => {
  const onWall = overlay.shape.kind === 'line' && overlay.shape.of === 'wall'

  if (overlay.layer === 'attention' || overlay.layer === 'picked') {
    return stroke(overlay.shape.kind === 'line' ? wallWidth.value + 4 : 2)
  }

  // A mark is a thin contour around the element, whatever the element is.
  if (overlay.layer === 'mark') {
    return stroke(props.compact ? 1 : 1.75)
  }

  if (overlay.shape.kind !== 'line') {
    return stroke(1.5)
  }

  return stroke(onWall ? wallWidth.value : Math.max(thinWidth.value * 2.4, 2))
}

/**
 * New is a full line, moved a dashed one, changed a dotted one, and removed
 * a dashed ghost: the pattern says it too, not only the colour.
 */
const overlayDashes = (overlay: Overlay): string | undefined => {
  if (overlay.layer === 'ghost') {
    return overlay.tone === 'removed' ? dashes.value : `${stroke(2)} ${stroke(3)}`
  }

  if (overlay.layer !== 'mark' || overlay.tone === 'added') {
    return undefined
  }

  return overlay.tone === 'moved' ? `${stroke(5)} ${stroke(2.5)}` : `${stroke(1.5)} ${stroke(2.5)}`
}

/** How far outside a wall or an opening its contour stands, in pixels. */
const CONTOUR_GAP = 3.5

/**
 * The contour around a wall or an opening: a narrow frame along it, a little
 * outside it on every side, so the element itself — its colour, its door —
 * is seen as it is.
 */
const overlayContour = (
  shape: Extract<FloorPlanGhost['shape'], { kind: 'line' }>,
  key: string,
): { x: number; y: number; width: number; height: number; rx: number; transform: string } => {
  const length = distance(shape.start, shape.end)
  const middle = midpoint(shape.start, shape.end)
  const gap = stroke(props.compact ? 1.5 : CONTOUR_GAP)
  const thickness = stroke(wallWidth.value)
  const degrees = round((Math.atan2(shape.end.y - shape.start.y, shape.end.x - shape.start.x) * 180) / Math.PI, 3)
  // A painted wall has its colour band on one side (SIGN-2048): the contour goes around the band too.
  const side = shape.of === 'wall' ? (wallPaintSides.value.get(key) ?? 0) : 0
  const band = side === 0 ? 0 : stroke(wallPaintWidth.value)

  return {
    x: middle.x - length / 2 - gap,
    y: middle.y - thickness / 2 - gap - (side < 0 ? band : 0),
    width: length + gap * 2,
    height: thickness + gap * 2 + band,
    rx: gap,
    transform: `rotate(${degrees} ${middle.x} ${middle.y})`,
  }
}

const overlayPoints = (shape: Extract<FloorPlanGhost['shape'], { kind: 'outline' }>): string => shape.points.map((corner) => `${corner.x},${corner.y}`).join(' ')

const overlayBox = (shape: Extract<FloorPlanGhost['shape'], { kind: 'box' }>): { x: number; y: number; width: number; height: number; transform: string } => ({
  x: shape.center.x - shape.width / 2,
  y: shape.center.y - shape.depth / 2,
  width: shape.width,
  height: shape.depth,
  transform: `rotate(${round((shape.rotation * 180) / Math.PI, 3)} ${shape.center.x} ${shape.center.y})`,
})

/* ------------------------------------------------------------------ */
/* Redigeringen: valg, drag og tastatur                                */
/* ------------------------------------------------------------------ */

const selectedRoom = computed(() => (live.value && props.selection ? (rooms.value.find((entry) => entry.room.id === props.selection?.roomId) ?? null) : null))

/** Det valgte, slik det tegnes oppå planen. */
const highlight = computed(() => {
  const selection = props.selection
  const entry = selectedRoom.value

  if (!live.value || !selection || entry === null) {
    return null
  }

  switch (selection.kind) {
    case 'room':
      return { kind: 'room' as const, points: entry.points }
    case 'wall': {
      const wall = entry.room.walls.find((candidate) => candidate.id === selection.wallId)

      return wall === undefined ? null : { kind: 'line' as const, target: 'wall', start: wall.start, end: wall.end }
    }
    case 'opening': {
      const opening = entry.room.openings.find((candidate) => candidate.id === selection.openingId)

      return opening === undefined ? null : { kind: 'line' as const, target: 'opening', start: opening.start, end: opening.end }
    }
    case 'object': {
      const object = objects.value.find((candidate) => candidate.roomId === selection.roomId && candidate.id === selection.objectId)

      return object === undefined ? null : { kind: 'object' as const, object }
    }
    case 'corner':
    // An element of a layer shows that it is selected itself (`FloorPlanLayerShapes`).
    case 'point':
    case 'run':
    case 'zone':
      return null
  }
})

/** «A» ved starten og «B» ved slutten av den valgte veggen, like utenfor veggen, i piksler. */
const END_BADGE_OFFSET = 16

const wallEnds = computed(() => {
  const selection = props.selection
  const entry = selectedRoom.value
  const drawing = frame.value

  if (!drawing || !selection || selection.kind !== 'wall' || entry === null) {
    return []
  }

  const wall = entry.room.walls.find((candidate) => candidate.id === selection.wallId)
  const outward = wall === undefined ? null : normalToward(wall.start, wall.end, entry.center, true)

  if (wall === undefined || outward === null) {
    return []
  }

  return [
    { letter: 'A', at: wall.start },
    { letter: 'B', at: wall.end },
  ].map(({ letter, at }) => {
    const pixel = drawing.toPixels(at)

    return { letter, x: round(pixel.x + outward.x * sized(END_BADGE_OFFSET)), y: round(pixel.y + outward.y * sized(END_BADGE_OFFSET)) }
  })
})

/* ------------------------------------------------------------------ */
/* Delemodus: to steder på omrisset blir en skillelinje               */
/* ------------------------------------------------------------------ */

const splitRoom = computed(() => (editing.value && props.split ? (props.plan.rooms.find((room) => room.id === props.split?.roomId) ?? null) : null))

/** Stedet neste trykk gir, mens pekeren beveger seg over tegningen: på omrisset, eller et knekkpunkt inne i rommet. */
const splitHover = ref<{ point: FloorPlanPoint; kind: 'start' | 'bend' | 'end' } | null>(null)

/** Skillelinja så langt: starten og knekkpunktene. */
const splitPath = computed<FloorPlanPoint[]>(() => (props.split?.from ? [props.split.from, ...(props.split.via ?? [])] : []))

/** Så nær omrisset avslutter et trykk linja: fjorten punkter på skjermen, aldri under det regelen selv bruker. */
const splitReach = (): number => Math.max(SPLIT_END_REACH, stroke(14))

const splitTargetAt = (point: FloorPlanPoint | null): { point: FloorPlanPoint; kind: 'start' | 'bend' | 'end' } | null =>
  point === null || splitRoom.value === null ? null : splitTarget(splitRoom.value, splitPath.value, point, splitReach())

const splitGuide = computed(() => {
  const room = splitRoom.value

  if (room === null) {
    return null
  }

  const path = splitPath.value
  const hover = splitHover.value
  const last = path[path.length - 1] ?? null
  const reach = hover !== null && last !== null ? Math.hypot(hover.point.x - last.x, hover.point.y - last.y) : 0

  return {
    points: room.outline.map((point) => `${point.x},${point.y}`).join(' '),
    from: props.split?.from ?? null,
    bends: path.slice(1),
    // Linja som er satt, og stykket videre til der pekeren står.
    line: [...path, ...(hover !== null && path.length > 0 ? [hover.point] : [])].map((point) => `${point.x},${point.y}`).join(' '),
    hover,
    // Lengden på stykket som tegnes nå, midt på det.
    measure:
      hover !== null && last !== null && reach >= 0.1
        ? { x: (hover.point.x + last.x) / 2, y: (hover.point.y + last.y) / 2, text: formatLength(reach, props.locale) }
        : null,
  }
})

/** Håndtakene: ett i hvert hjørne av hvert rom. Det valgte er fylt. */
const corners = computed(() =>
  editing.value
    ? props.plan.rooms.flatMap((room) =>
        room.outline.map((point, index) => ({
          key: `${room.id}:${index}`,
          roomId: room.id,
          index,
          x: point.x,
          y: point.y,
          selected: props.selection?.kind === 'corner' && props.selection.roomId === room.id && props.selection.index === index,
        })),
      )
    : [],
)

/** Where the pointer is in the drawing, in the drawing's own pixels. */
const pointerPixel = (event: { clientX: number; clientY: number }): FloorPlanPoint | null => {
  const drawing = frame.value
  const element = svgElement.value

  if (!drawing || !element) {
    return null
  }

  const rect = element.getBoundingClientRect()
  // Tegningen kan være krympet av CSS: regn om fra skjermens piksler til tegningens.
  const scaleX = rect.width > 0 ? drawing.width / rect.width : 1
  const scaleY = rect.height > 0 ? drawing.height / rect.height : 1

  const pixel = { x: (event.clientX - rect.left) * scaleX, y: (event.clientY - rect.top) * scaleY }

  // An event without a place (a synthetic one) is nowhere, not at «not a number».
  return Number.isFinite(pixel.x) && Number.isFinite(pixel.y) ? pixel : null
}

/** Hvor i planen pekeren står, i meter. */
const pointerPoint = (event: { clientX: number; clientY: number }): FloorPlanPoint | null => {
  const pixel = pointerPixel(event)

  return pixel === null || !frame.value ? null : frame.value.toPlan(pixel)
}

/** Punktet som følger pekeren når noe dras: hjørnet selv, inventarets midte, åpningens midtpunkt. */
const anchorOf = (selection: FloorPlanSelection): FloorPlanPoint | null => {
  const room = props.plan.rooms.find((candidate) => candidate.id === selection.roomId)

  if (room === undefined) {
    return null
  }

  if (selection.kind === 'corner') {
    return room.outline[selection.index] ?? null
  }

  if (selection.kind === 'object') {
    return room.objects.find((candidate) => candidate.id === selection.objectId)?.center ?? null
  }

  if (selection.kind === 'opening') {
    const opening = room.openings.find((candidate) => candidate.id === selection.openingId)

    return opening === undefined ? null : midpoint(opening.start, opening.end)
  }

  if (selection.kind === 'point' || selection.kind === 'run' || selection.kind === 'zone') {
    const element = findLayerElement(room, selection.kind, selection.elementId)

    // A zone on a wall is not dragged: it follows its wall.
    return element === null || (selection.kind === 'zone' && 'surface' in element && element.surface === 'wall') ? null : layerElementMiddle(selection.kind, element)
  }

  return null
}

/* ------------------------------------------------------------------ */
/* Zoom and pan (SIGN-2075)                                            */
/* ------------------------------------------------------------------ */

/** Where the view stands, for the one who shows the drawing: the level, and what can be done from here. */
const zoomState = computed<FloorPlanZoomState>(() => {
  const drawing = fittedFrame.value

  if (!drawing || !zooming.value) {
    return { zoom: 1, fitted: true, canZoomIn: false, canZoomOut: false }
  }

  const zoom = round(drawing.zoom, 3)

  return { zoom, fitted: drawing.fitted, canZoomIn: zoom < FLOOR_PLAN_ZOOM_MAX, canZoomOut: zoom > FLOOR_PLAN_ZOOM_MIN }
})

watch(zoomState, (state, before) => {
  if (state.zoom !== before.zoom || state.fitted !== before.fitted || state.canZoomIn !== before.canZoomIn || state.canZoomOut !== before.canZoomOut) {
    emit('zoom', state)
  }
})

// The box got another size while the view was zoomed: what was in the middle stays in the middle.
watch(box, (now, before) => {
  const view = chosenView.value

  if (view !== null) {
    chosenView.value = { scale: view.scale, x: view.x + (now.width - before.width) / 2, y: view.y + (now.height - before.height) / 2 }
  }
})

// A drawing that can no longer be zoomed is fitted, and stays so if it can be zoomed again.
watch(zooming, (on) => {
  if (!on) {
    chosenView.value = null
  }
})

/**
 * Changes the view, inside the limits; true when it moved. Nothing happens
 * while something is dragged — the frame stands still under the pointer then.
 */
const lookAt = (change: (view: FloorPlanView, bounds: NonNullable<ReturnType<typeof floorPlanBounds>>) => FloorPlanView): boolean => {
  const drawing = fittedFrame.value

  if (!drawing || !zooming.value || drag !== null) {
    return false
  }

  const next = change(drawing.view, drawing.bounds)

  chosenView.value = isFittedFloorPlanView(next, fitFloorPlanView(drawing.bounds, box.value, viewPadding.value)) ? null : next

  return next.scale !== drawing.view.scale || next.x !== drawing.view.x || next.y !== drawing.view.y
}

/** Zooms about a pixel of the drawing; without one, about the middle of the box. */
const zoomBy = (factor: number, about?: FloorPlanPoint | null): boolean =>
  lookAt((view, bounds) => zoomFloorPlanView(view, factor, about ?? { x: box.value.width / 2, y: box.value.height / 2 }, bounds, box.value, viewPadding.value))

const panBy = (dx: number, dy: number): boolean => lookAt((view, bounds) => panFloorPlanView(view, dx, dy, bounds, box.value, viewPadding.value))

/** What is read aloud after a zoom by the keyboard or by the host's buttons: «Zoom 150 %». The wheel and the fingers say nothing. */
const announcement = ref('')

const announce = (): void => {
  if (zooming.value) {
    const percent = new Intl.NumberFormat(toBcp47(props.locale), { style: 'percent', maximumFractionDigits: 0 }).format(zoomState.value.zoom)

    announcement.value = fillFloorPlanText(names.value.zoom, { percent })
  }
}

/** One step in, about the middle of the box. */
const zoomIn = (): void => {
  zoomBy(FLOOR_PLAN_ZOOM_STEP)
  announce()
}

/** One step out, about the middle of the box. */
const zoomOut = (): void => {
  zoomBy(1 / FLOOR_PLAN_ZOOM_STEP)
  announce()
}

/** Back to the whole plan, fitted to the box. */
const fit = (): void => {
  if (drag === null) {
    chosenView.value = null
  }

  announce()
}

defineExpose({ zoomIn, zoomOut, fit, zoomState })

/** How far a finger must move before a press is a drag of the view; a mouse uses `DRAG_THRESHOLD`. */
const PAN_THRESHOLD_TOUCH = 8
/** One press on an arrow key moves the view so many pixels. */
const PAN_STEP = 48

interface Pan {
  pointerId: number
  /** Where the pointer was last, in the drawing's pixels. */
  at: FloorPlanPoint
  moved: boolean
  touch: boolean
  /** What a press that never became a drag selects when it is let go; undefined when the press only moves the view. */
  select?: { hit: FloorPlanSelection | null }
}

let pan: Pan | null = null
/** The view is being moved: the pointer shows a closed hand. */
const panning = ref(false)
/** Space is held while the drawing has the keyboard: the next drag moves the view. */
const spaceHeld = ref(false)
/** The fingers on the drawing, for a pinch. */
const touches = new Map<number, FloorPlanPoint>()
let pinch: { distance: number; middle: FloorPlanPoint } | null = null

const pinchOf = (): { distance: number; middle: FloorPlanPoint } | null => {
  const [first, second] = [...touches.values()]

  return first === undefined || second === undefined
    ? null
    : { distance: Math.max(Math.hypot(second.x - first.x, second.y - first.y), 1), middle: { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 } }
}

const endPan = (): Pan | null => {
  const finished = pan

  if (finished !== null) {
    pan = null
    panning.value = false
    svgElement.value?.releasePointerCapture?.(finished.pointerId)
  }

  return finished
}

const beginPan = (event: PointerEvent, select?: { hit: FloorPlanSelection | null }): void => {
  pan = { pointerId: event.pointerId, at: pointerPixel(event) ?? { x: 0, y: 0 }, moved: false, touch: event.pointerType === 'touch', select }
  svgElement.value?.setPointerCapture?.(event.pointerId)
}

interface Drag {
  pointerId: number
  selection: FloorPlanSelection
  /** Der ankerpunktet sto og der pekeren sto da draget begynte. */
  anchor: FloorPlanPoint
  from: FloorPlanPoint
  moved: boolean
}

let drag: Drag | null = null

const onPointerDown = (event: PointerEvent): void => {
  const touch = event.pointerType === 'touch'

  if (zooming.value && touch) {
    // The first finger of a new touch: whatever an earlier one left behind is forgotten.
    if (event.isPrimary) {
      touches.clear()
      pinch = null
    }

    const pixel = pointerPixel(event)

    if (pixel !== null) {
      touches.set(event.pointerId, pixel)
    }

    // A second finger: the two pinch. While something is dragged, the second finger does nothing.
    if (touches.size > 1) {
      if (drag === null && touches.size === 2) {
        endPan()
        pinch = pinchOf()
      }

      return
    }
  }

  const drawing = frame.value
  const point = pointerPoint(event)
  const placing = splitRoom.value !== null || drawingTool.value !== null
  let hit: FloorPlanSelection | null = null
  let anchor: FloorPlanPoint | null = null

  if (live.value && event.button === 0 && !placing && drawing && point !== null) {
    const tolerance = (touch ? HIT_TOLERANCE_TOUCH : HIT_TOLERANCE) / drawing.scale
    // What a trade drew lies on top of the room, so it is what a press finds first.
    // Also where the drawing only picks: the conversation of a sketch can be told «move this one» about a socket or a pipe (SIGN-2036).
    const onLayer = hitLayerElement(props.plan, point, tolerance, hiddenLayerSet.value)

    // Where the drawing only picks, a corner is not something to pick — and nothing is dragged.
    hit = onLayer !== null ? { kind: onLayer.kind, roomId: onLayer.roomId, elementId: onLayer.elementId } : hitTest(props.plan, point, tolerance, props.selection?.roomId ?? null, editing.value)
    anchor = hit === null || !editing.value ? null : anchorOf(hit)
  }

  const action = floorPlanPressAction({
    zoomable: zooming.value,
    interactive: props.interactive,
    button: event.button,
    spaceHeld: spaceHeld.value,
    placing,
    draggable: anchor !== null,
    fitted: fittedFrame.value?.fitted ?? true,
    touch,
  })

  if (action === 'none') {
    return
  }

  if (action === 'pan') {
    // The middle button would otherwise start the browser's own scrolling.
    event.preventDefault()
    svgElement.value?.focus({ preventScroll: true })
    beginPan(event)

    return
  }

  if (!drawing || point === null) {
    return
  }

  if (action === 'place') {
    svgElement.value?.focus({ preventScroll: true })

    // Delemodus: trykket velger et sted for skillelinja, ingenting annet.
    if (splitRoom.value !== null) {
      emit('splitPick', point, splitReach())
      // Linja har fått et punkt til (eller rommet er delt): det neste regnes fra det.
      void nextTick(() => {
        splitHover.value = splitTargetAt(point)
      })

      return
    }

    // Drawing mode: the press is a place for what is drawn, nothing else.
    emit('place', point, stroke(touch ? 22 : 14))
    toolHover.value = null

    return
  }

  svgElement.value?.focus({ preventScroll: true })

  // Nothing to drag under the press: a drag moves the view, and the press selects when it is let go without one.
  if (action === 'pan-or-select') {
    beginPan(event, { hit })

    return
  }

  emit('select', hit)

  if (hit === null || anchor === null) {
    return
  }

  drag = { pointerId: event.pointerId, selection: hit, anchor: { x: anchor.x, y: anchor.y }, from: point, moved: false }
  dragFrame.value = drawing
  svgElement.value?.setPointerCapture?.(event.pointerId)
}

/** Drawing mode: what is being drawn, and where the pointer is. */
const drawingTool = computed(() => (editing.value ? props.tool : null))
const toolHover = ref<FloorPlanPoint | null>(null)
const layerDraft = computed(() => (drawingTool.value === null ? null : { ...drawingTool.value, hover: toolHover.value }))

const onPointerMove = (event: PointerEvent): void => {
  const drawing = frame.value

  if (touches.has(event.pointerId)) {
    const pixel = pointerPixel(event)

    if (pixel !== null) {
      touches.set(event.pointerId, pixel)
    }

    // Two fingers: the distance between them zooms, about the place between them, and that place moving moves the view.
    if (pinch !== null) {
      const now = pinchOf()

      if (now !== null) {
        const before = pinch

        event.preventDefault()
        lookAt((view, bounds) =>
          panFloorPlanView(
            zoomFloorPlanView(view, now.distance / before.distance, before.middle, bounds, box.value, viewPadding.value),
            now.middle.x - before.middle.x,
            now.middle.y - before.middle.y,
            bounds,
            box.value,
            viewPadding.value,
          ),
        )
        pinch = now
      }

      return
    }
  }

  if (pan !== null) {
    const pixel = event.pointerId === pan.pointerId ? pointerPixel(event) : null

    if (pixel === null) {
      return
    }

    const dx = pixel.x - pan.at.x
    const dy = pixel.y - pan.at.y

    // Et trykk med en skjelven hånd er ikke et drag.
    if (!pan.moved && Math.hypot(dx, dy) < (pan.touch ? PAN_THRESHOLD_TOUCH : DRAG_THRESHOLD)) {
      return
    }

    pan.moved = true
    pan.at = pixel
    panning.value = true
    event.preventDefault()
    panBy(dx, dy)

    return
  }

  if (drawingTool.value !== null) {
    toolHover.value = pointerPoint(event)

    return
  }

  if (splitRoom.value !== null) {
    const hovered = pointerPoint(event)

    splitHover.value = splitTargetAt(hovered)

    return
  }

  if (drag === null || event.pointerId !== drag.pointerId || !drawing) {
    return
  }

  const point = pointerPoint(event)

  if (point === null) {
    return
  }

  const dx = point.x - drag.from.x
  const dy = point.y - drag.from.y

  // Et trykk med en skjelven hånd er ikke et drag.
  if (!drag.moved && Math.hypot(dx, dy) * drawing.scale < DRAG_THRESHOLD) {
    return
  }

  drag.moved = true
  event.preventDefault()
  emit('drag', { selection: drag.selection, to: { x: drag.anchor.x + dx, y: drag.anchor.y + dy } })
}

const onPointerUp = (event: PointerEvent): void => {
  if (touches.delete(event.pointerId) && pinch !== null) {
    // One finger left the pinch: the other one does not go on to move the view or to select.
    if (touches.size < 2) {
      pinch = null
    }

    return
  }

  if (pan !== null && event.pointerId === pan.pointerId) {
    const finished = endPan()

    // A press that never became a drag is a press on what was under it.
    if (finished !== null && !finished.moved && finished.select !== undefined && event.type !== 'pointercancel') {
      emit('select', finished.select.hit)
    }

    return
  }

  if (drag === null || event.pointerId !== drag.pointerId) {
    return
  }

  const finished = drag
  drag = null
  dragFrame.value = null
  svgElement.value?.releasePointerCapture?.(event.pointerId)

  if (finished.moved) {
    emit('dragEnd', finished.selection)
  }
}

/** The wheel, or a pinch on a trackpad, zooms about the pointer. The page does not scroll under a drawing that can be zoomed. */
const onWheel = (event: WheelEvent): void => {
  event.preventDefault()
  zoomBy(floorPlanWheelZoom(event), pointerPixel(event))
}

const onKeyup = (event: KeyboardEvent): void => {
  if (event.key === ' ') {
    spaceHeld.value = false
  }
}

const onBlur = (): void => {
  spaceHeld.value = false
}

// Bare arbeidsflaten lytter: som bilde har tegningen verken peker- eller tastaturhendelser.
// A drawing that can be zoomed listens too, for the view alone (SIGN-2075).
/** Something from the palette is held over the drawing (SIGN-2079): the drawing says it takes it. */
const dropping = ref(false)

const onDragOver = (event: DragEvent): void => {
  if (hasLayerDrag(event.dataTransfer)) {
    // Without this the browser refuses the drop.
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
  const point = pointerPoint(event)

  dropping.value = false

  if (element !== null && point !== null) {
    event.preventDefault()
    svgElement.value?.focus({ preventScroll: true })
    emit('dropElement', element, point)
  }
}

const listeners = computed(() => ({
  ...(live.value || zooming.value
    ? { keydown: onKeydown, pointerdown: onPointerDown, pointermove: onPointerMove, pointerup: onPointerUp, pointercancel: onPointerUp }
    : {}),
  // Only the editor's work surface takes what is dragged from the palette.
  ...(editing.value ? { dragover: onDragOver, dragleave: onDragLeave, drop: onDrop } : {}),
  ...(zooming.value ? { wheel: onWheel, keyup: onKeyup, blur: onBlur } : {}),
}))

const ARROWS: Record<string, { dx: number; dy: number }> = {
  ArrowLeft: { dx: -NUDGE_STEP, dy: 0 },
  ArrowRight: { dx: NUDGE_STEP, dy: 0 },
  ArrowUp: { dx: 0, dy: -NUDGE_STEP },
  ArrowDown: { dx: 0, dy: NUDGE_STEP },
}

/**
 * The keys of the view (SIGN-2075), in a drawing that can be zoomed: + and −
 * zoom, 0 or Home fits, Space held makes the next drag move the view, and the
 * arrows move the view — but only when nothing is selected in the editor,
 * where they move what is selected. True when the key was the view's.
 */
const onViewKey = (event: KeyboardEvent): boolean => {
  if (event.key === ' ') {
    spaceHeld.value = true

    return true
  }

  switch (event.key) {
    case '+':
    case '=':
      zoomIn()

      return true
    case '-':
    case '−':
    case '_':
      zoomOut()

      return true
    case '0':
    case 'Home':
      fit()

      return true
  }

  const arrow = ARROWS[event.key]

  // An arrow that has nothing to move is left alone, so the page can use it.
  return arrow !== undefined && !(editing.value && props.selection) && panBy(-Math.sign(arrow.dx) * PAN_STEP, -Math.sign(arrow.dy) * PAN_STEP)
}

// Tastaturet i tegningen: piltastene flytter det valgte hjørnet eller
// inventaret én centimeter, Delete fjerner den valgte åpningen eller det
// valgte inventaret, Esc slipper valget, og Cmd/Ctrl+Z angrer (med Shift,
// eller Cmd/Ctrl+Y: gjør om) — snarveiene fra «Se tilbud» (SIGN-1957).
const onKeydown = (event: KeyboardEvent): void => {
  if (event.altKey) {
    return
  }

  const selection = props.selection
  const handled = (): void => {
    event.preventDefault()
    event.stopPropagation()
  }

  if (zooming.value && !event.metaKey && !event.ctrlKey && onViewKey(event)) {
    handled()

    return
  }

  if (!live.value) {
    return
  }

  // Where the drawing only picks, Esc lets go of what is picked; no key changes anything.
  if (!editing.value) {
    if (event.key === 'Escape' && !event.metaKey && !event.ctrlKey) {
      handled()
      emit('select', null)
    }

    return
  }

  if (event.metaKey || event.ctrlKey) {
    const key = event.key.toLowerCase()

    if (key === 'z' || key === 'y') {
      handled()

      if (key === 'y' || event.shiftKey) {
        emit('redo')
      } else {
        emit('undo')
      }
    }

    return
  }

  if (event.key === 'Escape' && props.split) {
    handled()
    emit('splitCancel')

    return
  }

  // Drawing mode: Enter is done, Backspace takes the last place away, Esc stops.
  if (drawingTool.value !== null && (event.key === 'Enter' || event.key === 'Backspace' || event.key === 'Escape')) {
    handled()

    if (event.key === 'Enter') {
      emit('toolDone')
    } else if (event.key === 'Backspace') {
      emit('toolUndo')
    } else {
      emit('toolCancel')
    }

    return
  }

  // Backspace tar bort det siste punktet i skillelinja.
  if (event.key === 'Backspace' && props.split?.from) {
    handled()
    emit('splitUndo')
    splitHover.value = null

    return
  }

  if (event.key === 'Escape' && selection) {
    handled()
    emit('select', null)

    return
  }

  if (!selection) {
    return
  }

  const arrow = ARROWS[event.key]

  if (arrow !== undefined && (selection.kind === 'corner' || selection.kind === 'object' || selection.kind === 'point' || selection.kind === 'run' || selection.kind === 'zone')) {
    handled()
    emit('nudge', { selection, ...arrow })

    return
  }

  if ((event.key === 'Delete' || event.key === 'Backspace') && selection.kind !== 'room' && selection.kind !== 'wall' && selection.kind !== 'corner') {
    handled()
    emit('remove', selection)
  }
}
</script>

<template>
  <div ref="host" class="floor-plan" :class="{ 'floor-plan--compact': compact, 'floor-plan--fill': fill }">
    <!-- I redigeringen er tegningen en arbeidsflate med eget tastatur, ikke et bilde. -->
    <svg
      v-if="frame && mask"
      ref="svgElement"
      :aria-label="label"
      class="floor-plan__svg"
      :class="{
        'floor-plan__svg--interactive': live,
        'floor-plan__svg--picking': live && !editing,
        'floor-plan__svg--splitting': splitGuide !== null || drawingTool !== null,
        'floor-plan__svg--zoomable': zooming,
        'floor-plan__svg--grab': zooming && (spaceHeld || (!live && !zoomState.fitted)),
        'floor-plan__svg--panning': panning,
      }"
      :height="frame.height"
      :role="live ? 'application' : 'img'"
      :style="svgStyle"
      :tabindex="live || zooming ? 0 : undefined"
      :viewBox="frame.viewBox"
      :width="frame.width"
      v-on="listeners"
    >
      <g class="fp-plan" :transform="frame.transform">
        <polygon
          v-for="entry in rooms"
          :key="entry.room.id"
          class="fp-floor"
          :data-room-id="entry.room.id"
          :points="entry.points"
          :style="entry.floorColor ? { fill: entry.floorColor } : undefined"
        />

        <!-- The colour of a painted wall (SIGN-2048): a band along its inner face, on the floor and under the furniture,
             with a thin edge in ink so a light colour shows on a light floor. Cut at doors and windows like the wall. -->
        <g v-if="wallPaints.length > 0" class="fp-wall-paints" :mask="`url(#${paintMaskId})`">
          <line
            v-for="band in wallPaints"
            :key="`edge:${band.key}`"
            class="fp-wall-paint-edge"
            :stroke-width="stroke(wallPaintWidth + (compact ? 1 : 2))"
            :style="band.ink ? { stroke: band.ink } : undefined"
            :x1="band.x1"
            :x2="band.x2"
            :y1="band.y1"
            :y2="band.y2"
          />
          <line
            v-for="band in wallPaints"
            :key="band.key"
            class="fp-wall-paint"
            :data-wall-paint="band.wallId"
            :stroke-width="stroke(wallPaintWidth)"
            :style="{ stroke: band.paint }"
            :x1="band.x1"
            :x2="band.x2"
            :y1="band.y1"
            :y2="band.y2"
          />
        </g>

        <!-- Inventar: typens symbol i inventarets egen ramme. På en valgt gulvfarge tegnes det i blekket som leses på den. -->
        <g
          v-for="object in objects"
          :key="object.key"
          class="fp-object"
          :class="{ 'fp-object--painted': object.ink }"
          :data-category="object.category"
          :data-object-id="object.id"
          :style="object.ink ? { color: object.ink } : undefined"
          :transform="object.frame"
        >
          <title v-if="!wordless">{{ object.name }}</title>
          <template v-for="(shape, index) in object.shapes" :key="index">
            <rect
              v-if="shape.kind === 'rect'"
              class="fp-object__shape"
              :class="[`fp-object__shape--${shape.fill}`, `fp-object__shape--${shape.stroke}`]"
              :height="shape.height"
              :rx="shape.radius"
              :stroke-dasharray="shape.stroke === 'dashed' ? dashes : undefined"
              :stroke-width="stroke(thinWidth)"
              :width="shape.width"
              :x="shape.x"
              :y="shape.y"
            />
            <ellipse
              v-else-if="shape.kind === 'ellipse'"
              class="fp-object__shape"
              :class="[`fp-object__shape--${shape.fill}`, `fp-object__shape--${shape.stroke}`]"
              :cx="shape.cx"
              :cy="shape.cy"
              :rx="shape.rx"
              :ry="shape.ry"
              :stroke-width="stroke(thinWidth)"
            />
            <path
              v-else
              class="fp-object__shape"
              :class="[`fp-object__shape--${shape.fill}`, `fp-object__shape--${shape.stroke}`]"
              :d="pathData(shape)"
              :stroke-width="stroke(thinWidth)"
            />
          </template>
        </g>

        <mask :id="maskId" :height="mask.height" maskUnits="userSpaceOnUse" :width="mask.width" :x="mask.x" :y="mask.y">
          <rect class="fp-mask-keep" :height="mask.height" :width="mask.width" :x="mask.x" :y="mask.y" />
          <line
            v-for="opening in openings"
            :key="opening.id"
            class="fp-mask-cut"
            :stroke-width="mask.cut"
            :x1="opening.start.x"
            :x2="opening.end.x"
            :y1="opening.start.y"
            :y2="opening.end.y"
          />
        </mask>

        <mask v-if="wallPaints.length > 0" :id="paintMaskId" :height="mask.height" maskUnits="userSpaceOnUse" :width="mask.width" :x="mask.x" :y="mask.y">
          <rect class="fp-mask-keep" :height="mask.height" :width="mask.width" :x="mask.x" :y="mask.y" />
          <line
            v-for="opening in openings"
            :key="opening.id"
            class="fp-mask-cut"
            :stroke-width="mask.paintCut"
            :x1="opening.start.x"
            :x2="opening.end.x"
            :y1="opening.start.y"
            :y2="opening.end.y"
          />
        </mask>

        <g class="fp-walls" :mask="`url(#${maskId})`">
          <!-- En farget vegg får en tynn kant i blekk under seg, så den synes også når fargen er kortets egen. -->
          <line
            v-for="wall in paintedWalls"
            :key="`casing:${wall.roomId}:${wall.id}`"
            class="fp-wall-casing"
            :stroke-width="stroke(wallWidth + 2)"
            :x1="wall.start.x"
            :x2="wall.end.x"
            :y1="wall.start.y"
            :y2="wall.end.y"
          />
          <line
            v-for="wall in walls"
            :key="`${wall.roomId}:${wall.id}`"
            class="fp-wall"
            :data-wall-id="wall.id"
            :stroke-width="stroke(wallWidth)"
            :style="wall.paint ? { stroke: wall.paint } : undefined"
            :x1="wall.start.x"
            :x2="wall.end.x"
            :y1="wall.start.y"
            :y2="wall.end.y"
          />
        </g>

        <template v-for="opening in openings" :key="opening.id">
          <!-- Dør: bladet og buen det slår. -->
          <g
            v-if="opening.kind === 'door'"
            class="fp-opening fp-opening--door"
            data-kind="door"
            :data-opening-id="opening.openingId"
            :stroke-width="stroke(thinWidth)"
            :style="opening.ink ? { stroke: opening.ink, strokeOpacity: 0.7 } : undefined"
          >
            <template v-if="opening.swing">
              <line
                class="fp-door-leaf"
                :x1="opening.swing.leaf.from.x"
                :x2="opening.swing.leaf.to.x"
                :y1="opening.swing.leaf.from.y"
                :y2="opening.swing.leaf.to.y"
              />
              <path class="fp-door-swing" :d="opening.swing.arc" />
            </template>
          </g>
          <!-- Vindu: tynn farget strek i åpningen. Passasje: stiplet. Ukjent type: nøytral strek. -->
          <line
            v-else
            class="fp-opening"
            :class="`fp-opening--${opening.kind}`"
            :data-kind="opening.kind"
            :data-opening-id="opening.openingId"
            :stroke-dasharray="opening.kind === 'opening' ? dashes : undefined"
            :stroke-width="stroke(opening.kind === 'window' ? thinWidth * 1.6 : thinWidth)"
            :x1="opening.start.x"
            :x2="opening.end.x"
            :y1="opening.start.y"
            :y2="opening.end.y"
          />
        </template>

        <!-- The trades' layers (SIGN-2034): zones, runs and points on top of the room, under the marks of what is changed. -->
        <FloorPlanLayerShapes
          :compact="compact"
          :draft="layerDraft"
          :hidden="hiddenLayers"
          :locale="locale"
          :plan="plan"
          :selection="live ? selection : null"
          :unit="stroke(1)"
        />

        <!-- What a sketch has changed (SIGN-2014): ghosts of what stood there, marks on what is new or different,
             and outlines on what the person has pointed at or is asked to choose between. -->
        <g v-if="overlays.length > 0" class="fp-marks">
          <template v-for="overlay in overlays" :key="overlay.id">
            <polygon
              v-if="overlay.shape.kind === 'outline'"
              v-bind="overlayData(overlay)"
              :class="overlayClasses(overlay)"
              :points="overlayPoints(overlay.shape)"
              :stroke-dasharray="overlayDashes(overlay)"
              :stroke-width="overlayLineWidth(overlay)"
            />
            <!-- A wall or an opening that is new, moved or changed: a contour around it, so its own colour shows. -->
            <rect
              v-else-if="overlay.shape.kind === 'line' && overlay.layer === 'mark'"
              v-bind="{ ...overlayData(overlay), ...overlayContour(overlay.shape, overlay.key) }"
              :class="overlayClasses(overlay)"
              :stroke-dasharray="overlayDashes(overlay)"
              :stroke-width="overlayLineWidth(overlay)"
            />
            <line
              v-else-if="overlay.shape.kind === 'line'"
              v-bind="overlayData(overlay)"
              :class="overlayClasses(overlay)"
              :stroke-dasharray="overlayDashes(overlay)"
              :stroke-width="overlayLineWidth(overlay)"
              :x1="overlay.shape.start.x"
              :x2="overlay.shape.end.x"
              :y1="overlay.shape.start.y"
              :y2="overlay.shape.end.y"
            />
            <rect
              v-else
              v-bind="{ ...overlayData(overlay), ...overlayBox(overlay.shape) }"
              :class="overlayClasses(overlay)"
              :stroke-dasharray="overlayDashes(overlay)"
              :stroke-width="overlayLineWidth(overlay)"
            />
          </template>
        </g>

        <!-- Redigeringen: det valgte er markert, og hvert hjørne har et håndtak. -->
        <template v-if="live">
          <polygon v-if="highlight?.kind === 'room'" class="fp-selected fp-selected--room" :points="highlight.points" :stroke-width="stroke(2)" />
          <line
            v-else-if="highlight?.kind === 'line'"
            class="fp-selected"
            :class="`fp-selected--${highlight.target}`"
            :stroke-width="stroke(wallWidth + 4)"
            :x1="highlight.start.x"
            :x2="highlight.end.x"
            :y1="highlight.start.y"
            :y2="highlight.end.y"
          />
          <rect
            v-else-if="highlight?.kind === 'object'"
            class="fp-selected fp-selected--object"
            :height="highlight.object.height"
            :rx="highlight.object.radius"
            :stroke-width="stroke(2)"
            :transform="highlight.object.transform"
            :width="highlight.object.width"
            :x="highlight.object.x"
            :y="highlight.object.y"
          />

          <circle
            v-for="corner in corners"
            :key="corner.key"
            class="fp-corner"
            :class="{ 'fp-corner--selected': corner.selected }"
            :cx="corner.x"
            :cy="corner.y"
            :data-corner="corner.key"
            :r="stroke(corner.selected ? CORNER_RADIUS + 2 : CORNER_RADIUS)"
            :stroke-width="stroke(1.5)"
          />

          <!-- Delemodus: rommet som deles, stedet linja starter, og linja til der pekeren står. -->
          <g v-if="splitGuide" class="fp-split" data-testid="floor-plan-split">
            <polygon class="fp-split-room" :points="splitGuide.points" :stroke-width="stroke(2.5)" />
            <polyline
              v-if="splitGuide.from && splitGuide.line"
              class="fp-split-line"
              data-testid="floor-plan-split-line"
              fill="none"
              :points="splitGuide.line"
              :stroke-dasharray="dashes"
              :stroke-width="stroke(2)"
            />
            <text
              v-if="splitGuide.measure"
              class="fp-split-measure"
              data-testid="floor-plan-split-measure"
              :font-size="stroke(12)"
              text-anchor="middle"
              :x="splitGuide.measure.x"
              :y="splitGuide.measure.y - stroke(6)"
            >
              {{ splitGuide.measure.text }}
            </text>
            <circle
              v-if="splitGuide.hover"
              class="fp-split-spot"
              :class="{ 'fp-split-spot--bend': splitGuide.hover.kind === 'bend' }"
              :cx="splitGuide.hover.point.x"
              :cy="splitGuide.hover.point.y"
              :r="stroke(5)"
              :stroke-width="stroke(2)"
            />
            <circle
              v-for="(bend, index) in splitGuide.bends"
              :key="index"
              class="fp-split-spot fp-split-spot--set"
              :cx="bend.x"
              :cy="bend.y"
              data-testid="floor-plan-split-bend"
              :r="stroke(4)"
              :stroke-width="stroke(2)"
            />
            <circle
              v-if="splitGuide.from"
              class="fp-split-spot fp-split-spot--set"
              :cx="splitGuide.from.x"
              :cy="splitGuide.from.y"
              data-testid="floor-plan-split-from"
              :r="stroke(5)"
              :stroke-width="stroke(2)"
            />
          </g>
        </template>
      </g>

      <!-- Den valgte veggens ender: A er starten, B er slutten — de samme bokstavene som i feltene. -->
      <g v-for="end in wallEnds" :key="end.letter" class="fp-wall-end" :data-wall-end="end.letter">
        <circle :cx="end.x" :cy="end.y" :r="sized(8)" />
        <text dominant-baseline="central" text-anchor="middle" :x="end.x" :y="end.y">{{ end.letter }}</text>
      </g>

      <template v-if="!wordless">
        <text
          v-for="wallLabel in wallLabels"
          :key="wallLabel.key"
          class="fp-wall-label"
          dominant-baseline="central"
          text-anchor="middle"
          :transform="wallLabel.transform"
          :x="wallLabel.x"
          :y="wallLabel.y"
        >{{ wallLabel.text }}</text>

        <!-- På en gulvfarge personen har valgt, får navnet blekket som leses på den, med kant i gulvets farge. -->
        <text
          v-for="roomLabel in roomLabels"
          :key="roomLabel.key"
          class="fp-room-label"
          :class="{ 'fp-room-label--painted': roomLabel.floorColor }"
          dominant-baseline="central"
          :style="roomLabel.floorColor && roomLabel.ink ? { fill: roomLabel.ink, stroke: roomLabel.floorColor } : undefined"
          text-anchor="middle"
          :x="roomLabel.x"
          :y="roomLabel.y"
        >
          <tspan v-if="roomLabel.name" class="fp-room-name" :x="roomLabel.x">{{ roomLabel.name }}</tspan>
          <tspan v-if="roomLabel.area" class="fp-room-area" :dy="roomLabel.name ? lineHeight : 0" :x="roomLabel.x">{{ roomLabel.area }}</tspan>
        </text>

        <!-- The ceiling's colour, where it is asked for (SIGN-2048): a plan is seen from above, so the label says it — the word, and a patch of the colour. -->
        <template v-for="roomLabel in roomLabels" :key="`ceiling:${roomLabel.key}`">
          <g v-if="roomLabel.ceiling" class="fp-room-ceiling" :data-room-ceiling="roomLabel.key">
            <rect
              class="fp-room-ceiling-patch"
              :height="sized(CEILING_PATCH)"
              :rx="sized(2)"
              :style="{ fill: roomLabel.ceiling.color, stroke: roomLabel.ink ?? undefined }"
              :width="sized(CEILING_PATCH)"
              :x="roomLabel.ceiling.patchX"
              :y="roomLabel.ceiling.patchY"
            />
            <text
              class="fp-room-ceiling-word"
              :class="{ 'fp-room-ceiling-word--painted': roomLabel.floorColor }"
              dominant-baseline="central"
              :style="roomLabel.floorColor && roomLabel.ink ? { fill: roomLabel.ink, stroke: roomLabel.floorColor } : undefined"
              text-anchor="start"
              :x="roomLabel.ceiling.textX"
              :y="roomLabel.ceiling.y"
            >{{ names.ceiling }}</text>
          </g>
        </template>
      </template>
    </svg>
    <!-- A zoom by the keyboard or by the host's buttons is read aloud; nothing is shown. -->
    <span v-if="zooming" class="floor-plan__status" data-testid="floor-plan-zoom-status" role="status">{{ announcement }}</span>
  </div>
</template>

<style scoped>
/* Fargene er temaets roller, så tegningen leses i lys og mørk modus:
   gulvet er kortflaten med et dryss blekk (synlig mot kortet i begge
   moduser), inventaret kortflaten selv, veggene blekket, vinduet
   handlingsfargen (som linjen i diagrammene), resten dempet blekk.
   Skriften er fast i piksler — den følger ikke målestokken. */
.floor-plan {
  display: flex;
  justify-content: center;
  min-width: 0;
  width: 100%;
}

.floor-plan__svg {
  --fp-floor: color-mix(in srgb, rgb(var(--v-theme-on-surface)) 8%, rgb(var(--v-theme-surface)));

  display: block;
  height: auto;
  max-width: 100%;
}

.fp-floor {
  fill: var(--fp-floor);
  stroke: none;
}

/* Inventaret: symbolet tegnes i blekket (`color`), som er temaets — eller,
   på en gulvfarge personen har valgt, det som leses på den. Kroppen er
   kortflaten selv, de myke delene (puter, rygg, skål) et dryss blekk, og
   omrisset er tydeligere enn detaljene. */
.fp-object {
  color: rgb(var(--v-theme-on-surface));
}

.fp-object__shape {
  fill: none;
  stroke: none;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.fp-object__shape--body {
  fill: rgb(var(--v-theme-surface));
}

.fp-object__shape--soft {
  fill: color-mix(in srgb, currentColor 13%, rgb(var(--v-theme-surface)));
}

.fp-object--painted .fp-object__shape--body {
  fill: currentColor;
  fill-opacity: 0.14;
}

.fp-object--painted .fp-object__shape--soft {
  fill: currentColor;
  fill-opacity: 0.28;
}

.fp-object__shape--outline {
  stroke: currentColor;
  stroke-opacity: 0.58;
}

/* A column is solid — it carries the ceiling — and a beam is a dashed outline: it hangs above the floor (SIGN-2014). */
.fp-object__shape--solid {
  fill: currentColor;
  fill-opacity: 0.78;
}

.fp-object__shape--dashed {
  stroke: currentColor;
  stroke-linecap: butt;
  stroke-opacity: 0.7;
}

.fp-object__shape--detail {
  stroke: currentColor;
  stroke-opacity: 0.36;
}

/* Maska er ikke farge, men lysstyrke: hvitt beholder veggen, svart skjærer den bort. */
.fp-mask-keep {
  fill: white;
}

.fp-mask-cut {
  stroke: black;
  stroke-linecap: butt;
}

.fp-wall {
  stroke: rgb(var(--v-theme-on-surface));
  stroke-linecap: round;
}

.fp-wall-casing {
  stroke: rgba(var(--v-theme-on-surface), 0.55);
  stroke-linecap: round;
}

/* The colour of a painted wall, along its inner face (SIGN-2048). The colour
   is the person's own (set on the line); the edge under it is ink, so a white
   wall is seen on a light floor and a dark one in dark mode. */
.fp-wall-paint,
.fp-wall-paint-edge {
  fill: none;
  stroke-linecap: butt;
}

.fp-wall-paint-edge {
  stroke: rgb(var(--v-theme-on-surface));
  stroke-opacity: 0.55;
}

.fp-opening {
  fill: none;
  stroke: rgba(var(--v-theme-on-surface), 0.62);
  stroke-linecap: butt;
}

.fp-opening--window {
  stroke: rgb(var(--v-theme-primary));
}

.fp-wall-label {
  fill: var(--nk-text-secondary);
  font-size: calc(11px * var(--fp-magnification, 1));
  font-variant-numeric: tabular-nums;
}

/* Navnet står på gulvet, der det også kan gå et dørslag: en kant i gulvets
   farge holder det lesbart oppå streken. */
.fp-room-label,
.fp-room-ceiling-word {
  fill: rgb(var(--v-theme-on-surface));
  font-size: calc(12px * var(--fp-magnification, 1));
  paint-order: stroke fill;
  stroke: var(--fp-floor);
  stroke-linejoin: round;
  stroke-width: calc(4px * var(--fp-magnification, 1));
}

.fp-room-name {
  font-weight: 700;
}

.fp-room-area {
  fill: var(--nk-text-secondary);
  font-variant-numeric: tabular-nums;
}

/* På en valgt gulvfarge arver arealet navnets blekk, litt dempet. */
.fp-room-label--painted .fp-room-area {
  fill: inherit;
  fill-opacity: 0.8;
}

/* The ceiling's line in the label (SIGN-2048): the word in the area's tone,
   and a patch of the colour the person chose with a thin edge in ink. */
.fp-room-ceiling-word {
  fill: var(--nk-text-secondary);
}

.fp-room-ceiling-word--painted {
  fill-opacity: 0.8;
}

.fp-room-ceiling-patch {
  stroke: rgba(var(--v-theme-on-surface), 0.55);
  stroke-width: calc(1px * var(--fp-magnification, 1));
}

/* What a sketch has changed (SIGN-2014). The tones are the theme's roles:
   new is the success tone, moved and changed the action colour, removed the
   error tone at low strength. The line pattern says the same as the colour,
   and a mark is a contour around the element — never paint on it — so a wall
   that got a new colour shows that colour. */
.fp-marks {
  pointer-events: none;
}

.fp-ghost,
.fp-mark,
.fp-attention,
.fp-picked {
  fill: none;
  stroke-linecap: butt;
  stroke-linejoin: round;
}

.fp-ghost--removed {
  stroke: rgb(var(--v-theme-error));
  stroke-opacity: 0.6;
}

.fp-ghost--removed.fp-ghost--box,
.fp-ghost--removed.fp-ghost--outline {
  fill: rgba(var(--v-theme-error), 0.07);
}

.fp-ghost--moved {
  stroke: rgba(var(--v-theme-on-surface), 0.34);
}

.fp-mark--added {
  stroke: rgb(var(--v-theme-success));
}

.fp-mark--added.fp-mark--box,
.fp-mark--added.fp-mark--outline {
  fill: rgba(var(--v-theme-success), 0.16);
}

.fp-mark--moved,
.fp-mark--changed {
  stroke: rgb(var(--v-theme-primary));
}

/* Dots, not short dashes. */
.fp-mark--changed {
  stroke-linecap: round;
}

.fp-picked {
  stroke: rgb(var(--v-theme-primary));
  stroke-linecap: round;
  stroke-opacity: 0.55;
}

.fp-picked--box,
.fp-picked--outline {
  fill: rgba(var(--v-theme-primary), 0.1);
  stroke-opacity: 1;
}

/* The candidates of a question pulse until the person has chosen. */
.fp-attention {
  animation: fp-attention 1.4s ease-in-out infinite;
  stroke: rgb(var(--v-theme-primary));
  stroke-linecap: round;
}

.fp-attention--box,
.fp-attention--outline {
  fill: rgba(var(--v-theme-primary), 0.12);
}

@keyframes fp-attention {
  0%,
  100% {
    stroke-opacity: 0.85;
  }

  50% {
    stroke-opacity: 0.25;
  }
}

@media (prefers-reduced-motion: reduce) {
  .fp-attention {
    animation: none;
    stroke-opacity: 0.7;
  }
}

/* Where the drawing only picks, the pointer says that something can be pointed at. */
.floor-plan__svg--picking {
  cursor: pointer;
  touch-action: manipulation;
}

/* Redigeringen: tegningen tar imot pekeren selv (ingen rulling under et
   drag), det valgte er markert i handlingsfargen, og teksten slipper
   trykkene gjennom til det som ligger under. */
.floor-plan__svg--interactive {
  cursor: default;
  overflow: visible;
  touch-action: none;
  user-select: none;
}

.floor-plan__svg--interactive:focus-visible {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: 4px;
}

.floor-plan__svg--interactive text {
  pointer-events: none;
}

.fp-selected {
  fill: none;
  pointer-events: none;
  stroke: rgb(var(--v-theme-primary));
  stroke-linecap: round;
}

.fp-selected--room {
  fill: rgba(var(--v-theme-primary), 0.1);
  stroke-linejoin: round;
}

.fp-selected--wall,
.fp-selected--opening {
  stroke-opacity: 0.55;
}

.fp-corner {
  cursor: grab;
  fill: rgb(var(--v-theme-surface));
  stroke: rgb(var(--v-theme-primary));
}

.fp-corner--selected {
  fill: rgb(var(--v-theme-primary));
}

/* A og B på den valgte veggen: små merker i handlingsfargen, med etiketten som leses på den. */
.fp-wall-end {
  pointer-events: none;
}

.fp-wall-end circle {
  fill: rgb(var(--v-theme-primary));
}

.fp-wall-end text {
  fill: rgb(var(--v-theme-on-primary));
  font-size: calc(10px * var(--fp-magnification, 1));
  font-weight: 700;
}

/* Delemodus: pekeren velger et sted, og ingenting kan dras. */
.floor-plan__svg--splitting {
  cursor: crosshair;
}

.floor-plan__svg--splitting .fp-corner {
  cursor: crosshair;
}

.fp-split {
  pointer-events: none;
}

.fp-split-room {
  fill: rgba(var(--v-theme-primary), 0.08);
  stroke: rgb(var(--v-theme-primary));
  stroke-linejoin: round;
}

.fp-split-line {
  stroke: rgb(var(--v-theme-primary));
  stroke-linecap: round;
}

.fp-split-spot {
  fill: rgb(var(--v-theme-surface));
  stroke: rgb(var(--v-theme-primary));
}

.fp-split-spot--set {
  fill: rgb(var(--v-theme-primary));
}

/* Et knekkpunkt inne i rommet, før det er satt: mindre fylt enn stedene på omrisset. */
.fp-split-spot--bend {
  fill: rgba(var(--v-theme-primary), 0.24);
}

.fp-split-measure {
  fill: rgb(var(--v-theme-on-surface));
  font-weight: 600;
  paint-order: stroke;
  stroke: rgb(var(--v-theme-surface));
  stroke-width: 0.25em;
}

/* Fill mode (SIGN-2075): the drawing is the box it is given. The picture is
   laid over the box, so its own size never pushes the box — the box is what
   is measured. What lies outside the box is cut, also in the editor. */
.floor-plan--fill {
  display: block;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  position: relative;
}

.floor-plan--fill .floor-plan__svg {
  height: 100%;
  inset: 0;
  max-width: none;
  overflow: hidden;
  position: absolute;
  width: 100%;
}

/* The ring is drawn inside the box: outside it, it would be cut. */
.floor-plan--fill .floor-plan__svg:focus-visible {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: -2px;
}

/* A drawing that can be zoomed takes the wheel and the fingers itself. */
.floor-plan__svg--zoomable {
  touch-action: none;
  user-select: none;
}

/* The hand: open where a drag moves the view, closed while it does. */
.floor-plan__svg--grab,
.floor-plan__svg--grab .fp-corner {
  cursor: grab;
}

.floor-plan__svg--panning,
.floor-plan__svg--panning .fp-corner {
  cursor: grabbing;
}

/* Read aloud, never seen. */
.floor-plan__status {
  clip-path: inset(50%);
  height: 1px;
  overflow: hidden;
  position: absolute;
  white-space: nowrap;
  width: 1px;
}
</style>
