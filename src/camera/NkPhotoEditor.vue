<script setup lang="ts">
// Bilderedigereren (SIGN-1959, felles i pakken siden SIGN-2195): brukeren kan
// tegne, sette på pil, ring eller firkant, skrive tekst, legge på emoji og
// merkelapper, sladde og beskjære, så den som ser bildet skjønner hva det
// gjelder. Den kom fra kundeinntaket i Sign og er den samme i alle appene
// («likt som Snapchat»).
//
// Komponenten er frittstående. Den får ett bilde og språket, og svarer med
// `use` (det tegnede bildet som ny fil, med originalen urørt ved siden av)
// eller `skip` (originalen). Den laster ikke opp noe, gjør ingen API-kall og
// vet ingenting om kameraet eller appen rundt: den som åpner den, tar seg av
// resten (SIGN-1860 punkt 32 og 33). Den lukker seg selv og gir fokus
// tilbake til elementet som hadde det da den åpnet.
//
// Utformingen er variant A fra laben (vedtak 19.11.2026): alt flyter over
// bildet, verktøyene står i en ikonkolonne til høyre og valgene for
// verktøyet i en kolonne til venstre. Tegnefargene er faste. Scenen og
// geometrien bor i `photoEditorScene`.
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import NkDialog from '../components/NkDialog.vue'
import { cameraTexts } from './cameraTexts'
import type { PhotoEditorInitialTool, PhotoEditorLabel, PhotoEditorResult } from './types'
import {
  BLUR_WIDTHS,
  DEFAULT_INK,
  INK_COLORS,
  PEN_WIDTHS,
  drawScene,
  emptyScene,
  hitObject,
  isEdited,
  luminance as luminanceOf,
  objectBox,
  pixelate,
  resizeCrop,
  rotateCanvas,
  rotateScene,
  sceneUnit,
  uprightScene,
  type Point,
  type SceneAssets,
  type SceneObject,
  type SceneOp,
  type SceneState,
  type ShapeKind,
  type TextStyle,
} from './photoEditorScene'

const props = defineProps<{
  /** Bildet som skal redigeres. */
  image: File | Blob
  /** Språkkoden tekstene vises på (brukerens språk, eller kundens i Signs kundeinntak). */
  locale?: string | null
  /**
   * Merkelappene brukeren kan velge. De er data fra den som åpner redigereren
   * (bedriftens egne, på brukerens språk). Uten dem vises standardsettet fra
   * språkfilene; en tom liste skjuler merkelappene.
   */
  labels?: PhotoEditorLabel[]
  /**
   * Verktøyet redigereren åpner med (SIGN-1860): den som åpner den fra et
   * bestemt valg — «Pil» ved bildet i kameraet — lander rett i det. Uten
   * verdi åpner den som før, uten noe verktøy valgt.
   */
  initialTool?: PhotoEditorInitialTool
  /**
   * Det kunden er bedt om å vise (SIGN-1860): når samtalen spør «Kan du
   * vise på bildet hvor det lekker?», står spørsmålet over bildet mens
   * kunden tegner. Teksten vises som den er.
   */
  hint?: string
}>()

defineSlots<{
  /**
   * Bildene kunden kan bytte mellom (SIGN-1860): den som åpner redigereren
   * legger miniatyrene her, og bytter `image` selv. Raden står over
   * «Hopp over» / «Bruk bildet» og viker for beskjæring og søppelbøtta.
   */
  photos?: () => unknown
}>()
const emit = defineEmits<{
  /** Kunden trykket «Bruk bildet». */
  use: [result: PhotoEditorResult]
  /** Kunden hoppet over, eller nettleseren kunne ikke åpne bildet (f.eks. HEIC). */
  skip: [original: File | Blob]
}>()

/** Tekstene følger språket som er gitt inn; pakken har sine egne språkfiler. */
const texts = computed(() => cameraTexts(props.locale).photoEditor)

type Tool = 'select' | 'pen' | 'blur' | 'crop'
/** Tegneverktøyet har fri tegning og formene samlet (Christers ønske 19.11). */
type DrawKind = 'free' | ShapeKind

const TOOLS = [
  { id: 'pen', icon: 'mdi-draw' },
  { id: 'text', icon: 'mdi-format-text' },
  { id: 'emoji', icon: 'mdi-emoticon-outline' },
  { id: 'blur', icon: 'mdi-blur' },
  { id: 'crop', icon: 'mdi-crop' },
] as const
const DRAW_KINDS: { id: DrawKind; icon: string }[] = [
  { id: 'free', icon: 'mdi-gesture' },
  { id: 'arrow', icon: 'mdi-arrow-top-right' },
  { id: 'ring', icon: 'mdi-circle-outline' },
  { id: 'rect', icon: 'mdi-rectangle-outline' },
]
const INK_NAMES = ['white', 'black', 'red', 'yellow', 'green', 'blue'] as const
const PEN_SIZE_NAMES = ['thin', 'medium', 'thick'] as const
const BLUR_SIZE_NAMES = ['narrow', 'wide'] as const
const TEXT_STYLES: TextStyle[] = ['bar', 'big', 'pill']
const DEFAULT_LABELS = [
  { key: 'here', color: '#e5322d' },
  { key: 'leak', color: '#1f7ae0' },
  { key: 'replace', color: '#ffcc00' },
  { key: 'paint', color: '#2fb344' },
  { key: 'damp', color: '#1f7ae0' },
  { key: 'dontTouch', color: '#111111' },
  { key: 'old', color: '#ffffff' },
] as const
const EMOJI = ['👉', '👆', '👇', '⬅️', '❗', '❓', '⚠️', '✅', '❌', '💧', '🔥', '⚡', '🔧', '🔨', '🪛', '📏', '🚿', '🚽', '🛁', '🪟', '🚪', '🧱', '🎨', '👀', '👍', '👎', '😬', '🙏', '❤️', '⭐']
/** Bildet redigeres i inntil 2048 px — samme tak som nedskaleringen før opplasting. */
const MAX_DIMENSION = 2048

const rootEl = ref<HTMLElement | null>(null)
const stageEl = ref<HTMLElement | null>(null)
const canvasEl = ref<HTMLCanvasElement | null>(null)
const trashEl = ref<HTMLElement | null>(null)
const textInput = ref<HTMLTextAreaElement | null>(null)

const ui = reactive({
  ready: false,
  tool: 'select' as Tool,
  color: DEFAULT_INK as string,
  size: 1,
  blurSize: 0,
  drawKind: 'free' as DrawKind,
  selectedId: null as number | null,
  canUndo: false,
  dragging: false,
  trashHot: false,
  sheetOpen: false,
  text: null as null | { objectId: number | null; style: TextStyle; color: string; value: string },
})

let original: HTMLCanvasElement | null = null
let assets: SceneAssets | null = null
let scene: SceneState = emptyScene(1, 1)
let history: string[] = []
let nextId = 1
let view = { scale: 1, offsetX: 0, offsetY: 0 }
let stageWidth = 0
let stageHeight = 0
let dpr = 1
let resizeObserver: ResizeObserver | null = null
let chromeInk = ''
/** Elementet som hadde fokus da redigereren åpnet; det får fokus tilbake. */
let returnFocusTo: HTMLElement | null = null
let unmounted = false
const open = ref(true)
const sheetLabels = computed<PhotoEditorLabel[]>(
  () => props.labels ?? DEFAULT_LABELS.map((label) => ({ text: texts.value.labels[label.key], color: label.color })),
)
const measure = document.createElement('canvas').getContext('2d')

const width = () => assets?.base.width ?? 1
const height = () => assets?.base.height ?? 1
const unit = () => sceneUnit(width(), height())
const selected = (): SceneObject | null => scene.objects.find((object) => object.id === ui.selectedId) ?? null
const selectedIsText = computed(() => ui.tool === 'select' && ui.selectedId !== null && selected()?.kind === 'text')

/* ---------- bildet ---------- */

/**
 * Gir minnet til et lerret tilbake med en gang. Safari på iPhone har et
 * lavt tak for samlet lerretsminne og rydder sent, så hvert lerret vi er
 * ferdige med, tømmes selv.
 */
const releaseCanvas = (canvas: HTMLCanvasElement | null | undefined) => {
  if (!canvas) return
  canvas.width = 0
  canvas.height = 0
}

const releaseAssets = () => {
  if (!assets) return
  if (assets.base !== original) releaseCanvas(assets.base)
  releaseCanvas(assets.pixelated)
  releaseCanvas(assets.mask)
  assets = null
}

const rebuildAssets = () => {
  if (!original || !rootEl.value) return
  releaseAssets()
  let base = original
  for (let i = 0; i < scene.rotation; i += 1) {
    const turned = rotateCanvas(base)
    if (base !== original) releaseCanvas(base)
    base = turned
  }
  const mask = document.createElement('canvas')
  mask.width = base.width
  mask.height = base.height
  assets = { base, pixelated: pixelate(base), mask, fontFamily: getComputedStyle(rootEl.value).fontFamily }
}

const loadImage = async () => {
  try {
    // Bildet åpnes slik kameraet mente det (EXIF-orienteringen): ellers
    // havner et stående mobilbilde på siden i nettlesere som ikke gjør det selv.
    const bitmap = await createImageBitmap(props.image, { imageOrientation: 'from-image' })
    const scale = Math.min(1, MAX_DIMENSION / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close?.()
    if (unmounted) {
      releaseCanvas(canvas)
      return
    }
    original = canvas
  } catch {
    // Nettleseren kan ikke åpne formatet (typisk HEIC): originalen går videre.
    if (!unmounted) close(() => emit('skip', props.image))
    return
  }
  scene = emptyScene(original.width, original.height)
  ui.ready = true
  await nextTick()
  if (rootEl.value) chromeInk = getComputedStyle(rootEl.value).getPropertyValue('--nk-on-surface-inverse').trim()
  rebuildAssets()
  resize()
  openInitialTool()
}

const openInitialTool = () => {
  if (props.initialTool === 'text') {
    openText(null)
  } else if (props.initialTool === 'blur') {
    ui.tool = 'blur'
  } else if (props.initialTool === 'pen' || props.initialTool === 'arrow') {
    ui.tool = 'pen'
    ui.drawKind = props.initialTool === 'arrow' ? 'arrow' : 'free'
  }

  if (props.initialTool) render()
}

/* ---------- historikk ---------- */

const pushHistory = () => {
  history.push(JSON.stringify(scene))
  if (history.length > 80) history.shift()
  ui.canUndo = true
}

const dropHistory = () => {
  history.pop()
  ui.canUndo = history.length > 0
}

const undo = () => {
  const previous = history.pop()
  if (!previous) return
  const state = JSON.parse(previous) as SceneState
  const rotated = state.rotation !== scene.rotation
  scene = state
  ui.selectedId = null
  ui.canUndo = history.length > 0
  if (rotated) rebuildAssets()
  render()
}

/* ---------- visning ---------- */

const resize = () => {
  const stage = stageEl.value
  const canvas = canvasEl.value
  if (!stage || !canvas) return
  const rect = stage.getBoundingClientRect()
  stageWidth = rect.width
  stageHeight = rect.height
  dpr = window.devicePixelRatio || 1
  canvas.width = Math.max(1, Math.round(stageWidth * dpr))
  canvas.height = Math.max(1, Math.round(stageHeight * dpr))
  render()
}

const computeView = () => {
  const cropMode = ui.tool === 'crop'
  const region = cropMode ? { x: 0, y: 0, w: width(), h: height() } : scene.crop
  // Under beskjæring får bildet luft til håndtakene, Angre-knappen og
  // knapperaden nederst.
  const pad = cropMode ? 24 : 0
  const top = cropMode ? 64 : 0
  const bottom = cropMode ? 150 : 0
  const availableWidth = stageWidth - pad * 2
  const availableHeight = stageHeight - pad * 2 - top - bottom
  const scale = Math.max(0.0001, Math.min(availableWidth / region.w, availableHeight / region.h))
  view = {
    scale,
    offsetX: (stageWidth - region.w * scale) / 2 - region.x * scale,
    offsetY: top + pad + (availableHeight - region.h * scale) / 2 - region.y * scale,
  }
}

const render = () => {
  const canvas = canvasEl.value
  const context = canvas?.getContext('2d')
  if (!canvas || !context || !assets) return
  computeView()
  const { scale, offsetX, offsetY } = view
  const cropMode = ui.tool === 'crop'

  context.setTransform(1, 0, 0, 1, 0, 0)
  context.clearRect(0, 0, canvas.width, canvas.height)
  context.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * offsetX, dpr * offsetY)

  context.save()
  if (!cropMode) {
    context.beginPath()
    context.rect(scene.crop.x, scene.crop.y, scene.crop.w, scene.crop.h)
    context.clip()
  }
  drawScene(context, scene, assets)
  context.restore()

  const object = selected()
  if (object && !cropMode && !object.hidden && measure) {
    const { w, h } = objectBounds(object)
    const s = scale * object.scale
    context.save()
    context.translate(object.x, object.y)
    context.rotate(object.rotation)
    context.scale(object.scale, object.scale)
    context.setLineDash([8 / s, 6 / s])
    context.lineWidth = 1.5 / s
    context.strokeStyle = chromeInk
    context.strokeRect(-w / 2 - 8 / s, -h / 2 - 8 / s, w + 16 / s, h + 16 / s)
    context.restore()
  }

  if (cropMode) drawCropFrame(context)
}

/** Mål for markeringen rundt valgt objekt — samme som tegningen bruker. */
const objectBounds = (object: SceneObject) =>
  measure && assets ? objectBox(measure, object, unit(), assets.fontFamily) : { w: 0, h: 0 }

const drawCropFrame = (context: CanvasRenderingContext2D) => {
  const { x, y, w, h } = scene.crop
  const s = view.scale
  context.save()
  context.fillStyle = 'rgba(0, 0, 0, 0.6)'
  context.beginPath()
  context.rect(0, 0, width(), height())
  context.rect(x, y, w, h)
  context.fill('evenodd')
  context.strokeStyle = chromeInk
  context.globalAlpha = 0.35
  context.lineWidth = 1 / s
  context.beginPath()
  for (let i = 1; i < 3; i += 1) {
    context.moveTo(x + (w * i) / 3, y)
    context.lineTo(x + (w * i) / 3, y + h)
    context.moveTo(x, y + (h * i) / 3)
    context.lineTo(x + w, y + (h * i) / 3)
  }
  context.stroke()
  context.globalAlpha = 1
  context.lineWidth = 2 / s
  context.strokeRect(x, y, w, h)
  const arm = 24 / s
  context.lineWidth = 5 / s
  context.lineCap = 'square'
  context.beginPath()
  const corners: [number, number, number, number][] = [
    [x, y, 1, 1],
    [x + w, y, -1, 1],
    [x, y + h, 1, -1],
    [x + w, y + h, -1, -1],
  ]
  corners.forEach(([cx, cy, dx, dy]) => {
    context.moveTo(cx + dx * arm, cy)
    context.lineTo(cx, cy)
    context.lineTo(cx, cy + dy * arm)
  })
  context.stroke()
  context.restore()
}

/* ---------- peker og berøring ---------- */

type Gesture =
  | { type: 'stroke'; op: Extract<SceneOp, { type: 'pen' | 'blur' }> }
  | { type: 'shape'; op: Extract<SceneOp, { from: Point }> }
  | { type: 'drag'; object: SceneObject; start: Point; origin: Point; moved: boolean; wasSelected: boolean }
  | { type: 'pinch'; object: SceneObject; distance: number; angle: number; mid: Point; scale: number; rotation: number; origin: Point; pushed: boolean }
  | { type: 'crop'; handle: string; start: Point; crop: SceneState['crop']; pushed: boolean }
  | { type: 'none' }

interface Pointer {
  x: number
  y: number
  clientX: number
  clientY: number
}

const pointers = new Map<number, Pointer>()
let gesture: Gesture | null = null
let lastWheel = 0

const pointerOf = (event: PointerEvent): Pointer => {
  const rect = canvasEl.value?.getBoundingClientRect()
  return { x: event.clientX - (rect?.left ?? 0), y: event.clientY - (rect?.top ?? 0), clientX: event.clientX, clientY: event.clientY }
}
const toImage = (pointer: Pointer): Point => ({ x: (pointer.x - view.offsetX) / view.scale, y: (pointer.y - view.offsetY) / view.scale })
const pinchInfo = () => {
  const [a, b] = [...pointers.values()]
  return {
    distance: Math.hypot(b.x - a.x, b.y - a.y),
    angle: Math.atan2(b.y - a.y, b.x - a.x),
    mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
  }
}
const overTrash = (pointer: Pointer) => {
  const rect = trashEl.value?.getBoundingClientRect()
  if (!rect) return false
  return Math.hypot(pointer.clientX - (rect.left + rect.width / 2), pointer.clientY - (rect.top + rect.height / 2)) < 44
}

const onPointerDown = (event: PointerEvent) => {
  if (!assets) return
  canvasEl.value?.setPointerCapture(event.pointerId)
  const pointer = pointerOf(event)
  pointers.set(event.pointerId, pointer)
  const point = toImage(pointer)

  // To fingre: klyp størrelse og vinkel på det valgte objektet.
  if (pointers.size === 2) {
    if (gesture && (gesture.type === 'stroke' || gesture.type === 'shape')) {
      scene.ops.pop()
      dropHistory()
    }
    const object = selected()
    gesture =
      object && ui.tool !== 'crop'
        ? { type: 'pinch', object, ...pinchInfo(), scale: object.scale, rotation: object.rotation, origin: { x: object.x, y: object.y }, pushed: false }
        : { type: 'none' }
    ui.dragging = false
    render()
    return
  }
  if (pointers.size > 2) return

  if (ui.tool === 'crop') {
    const crop = scene.crop
    const corners: Record<string, Point> = {
      nw: { x: crop.x, y: crop.y },
      ne: { x: crop.x + crop.w, y: crop.y },
      sw: { x: crop.x, y: crop.y + crop.h },
      se: { x: crop.x + crop.w, y: crop.y + crop.h },
    }
    let handle: string | null = null
    for (const [key, corner] of Object.entries(corners)) {
      const screenX = corner.x * view.scale + view.offsetX
      const screenY = corner.y * view.scale + view.offsetY
      if (Math.hypot(pointer.x - screenX, pointer.y - screenY) < 30) {
        handle = key
        break
      }
    }
    if (!handle && point.x > crop.x && point.x < crop.x + crop.w && point.y > crop.y && point.y < crop.y + crop.h) handle = 'move'
    gesture = handle ? { type: 'crop', handle, start: point, crop: { ...crop }, pushed: false } : null
    return
  }

  if ((ui.tool === 'pen' && ui.drawKind === 'free') || ui.tool === 'blur') {
    pushHistory()
    const op: Extract<SceneOp, { type: 'pen' | 'blur' }> =
      ui.tool === 'pen'
        ? { type: 'pen', color: ui.color, width: PEN_WIDTHS[ui.size] * unit(), points: [point] }
        : { type: 'blur', width: BLUR_WIDTHS[ui.blurSize] * unit(), points: [point] }
    scene.ops.push(op)
    gesture = { type: 'stroke', op }
    render()
    return
  }

  if (ui.tool === 'pen' && ui.drawKind !== 'free') {
    pushHistory()
    const op = { type: ui.drawKind, color: ui.color, width: PEN_WIDTHS[ui.size] * unit(), from: point, to: { ...point } }
    scene.ops.push(op)
    gesture = { type: 'shape', op }
    return
  }

  const object = measure ? hitObject(measure, scene, point, unit(), assets.fontFamily, 16 / view.scale) : null
  if (object) {
    const wasSelected = ui.selectedId === object.id
    ui.selectedId = object.id
    gesture = { type: 'drag', object, start: point, origin: { x: object.x, y: object.y }, moved: false, wasSelected }
  } else {
    ui.selectedId = null
    gesture = null
  }
  render()
}

const onPointerMove = (event: PointerEvent) => {
  if (!pointers.has(event.pointerId)) return
  const pointer = pointerOf(event)
  pointers.set(event.pointerId, pointer)
  if (!gesture) return
  const point = toImage(pointer)

  if (gesture.type === 'pinch' && pointers.size === 2) {
    if (!gesture.pushed) {
      pushHistory()
      gesture.pushed = true
    }
    const info = pinchInfo()
    const { object } = gesture
    object.scale = Math.max(0.2, Math.min(10, (gesture.scale * info.distance) / Math.max(1, gesture.distance)))
    object.rotation = gesture.rotation + (info.angle - gesture.angle)
    object.x = gesture.origin.x + (info.mid.x - gesture.mid.x) / view.scale
    object.y = gesture.origin.y + (info.mid.y - gesture.mid.y) / view.scale
    render()
  } else if (gesture.type === 'stroke') {
    const last = gesture.op.points[gesture.op.points.length - 1]
    if (Math.hypot(point.x - last.x, point.y - last.y) * view.scale > 1.5) {
      gesture.op.points.push(point)
      render()
    }
  } else if (gesture.type === 'shape') {
    gesture.op.to = point
    render()
  } else if (gesture.type === 'drag') {
    if (!gesture.moved && Math.hypot(point.x - gesture.start.x, point.y - gesture.start.y) * view.scale > 5) {
      pushHistory()
      gesture.moved = true
      ui.dragging = true
    }
    if (gesture.moved) {
      gesture.object.x = gesture.origin.x + point.x - gesture.start.x
      gesture.object.y = gesture.origin.y + point.y - gesture.start.y
      ui.trashHot = overTrash(pointer)
      render()
    }
  } else if (gesture.type === 'crop') {
    if (!gesture.pushed) {
      pushHistory()
      gesture.pushed = true
    }
    scene.crop = resizeCrop(gesture.crop, gesture.handle, point.x - gesture.start.x, point.y - gesture.start.y, width(), height(), 90 * unit())
    render()
  }
}

const onPointerEnd = (event: PointerEvent) => {
  if (!pointers.has(event.pointerId)) return
  pointers.delete(event.pointerId)
  if (gesture?.type === 'pinch') {
    gesture = pointers.size ? { type: 'none' } : null
    return
  }
  if (pointers.size) return

  if (gesture?.type === 'drag') {
    const { object } = gesture
    if (gesture.moved && ui.trashHot) {
      scene.objects = scene.objects.filter((entry) => entry !== object)
      ui.selectedId = null
    } else if (!gesture.moved && gesture.wasSelected && object.kind === 'text') {
      openText(object)
    }
  } else if (gesture?.type === 'shape') {
    const { from, to } = gesture.op
    if (Math.hypot(to.x - from.x, to.y - from.y) * view.scale < 12) {
      scene.ops.pop()
      dropHistory()
    }
  }
  gesture = null
  ui.dragging = false
  ui.trashHot = false
  render()
}

const onWheel = (event: WheelEvent) => {
  const object = selected()
  if (!object || ui.tool === 'crop') return
  event.preventDefault()
  const now = Date.now()
  if (now - lastWheel > 600) pushHistory()
  lastWheel = now
  if (event.shiftKey) object.rotation += (event.deltaY || event.deltaX) > 0 ? 0.08 : -0.08
  else object.scale = Math.max(0.2, Math.min(10, object.scale * (event.deltaY < 0 ? 1.07 : 1 / 1.07)))
  render()
}

/* ---------- verktøy ---------- */

const chooseTool = (id: (typeof TOOLS)[number]['id']) => {
  if (id === 'text') {
    openText(null)
    return
  }
  if (id === 'emoji') {
    openSheet()
    return
  }
  ui.tool = ui.tool === id ? 'select' : id
  ui.selectedId = null
  render()
}

const chooseColor = (color: string) => {
  ui.color = color
  const object = selected()
  if (selectedIsText.value && object) {
    pushHistory()
    object.color = color
  }
  render()
}

const rotate = () => {
  pushHistory()
  scene = rotateScene(scene, height())
  rebuildAssets()
  render()
}

const resetCrop = () => {
  pushHistory()
  scene = uprightScene(scene, width(), height())
  rebuildAssets()
  scene.crop = { x: 0, y: 0, w: width(), h: height() }
  render()
}

const finishCrop = () => {
  ui.tool = 'select'
  render()
}

const removeSelected = () => {
  if (ui.selectedId === null) return
  pushHistory()
  scene.objects = scene.objects.filter((object) => object.id !== ui.selectedId)
  ui.selectedId = null
  render()
}

const addObject = (object: Omit<SceneObject, 'id' | 'x' | 'y' | 'scale' | 'rotation' | 'wrapWidth'>) => {
  pushHistory()
  const { x, y, w, h } = scene.crop
  const scale = Math.max(0.6, w / width())
  // Tekst brytes innenfor det synlige utsnittet og holder seg mellom
  // knappekolonnene på sidene.
  const wrapWidth = object.kind === 'text' ? (w * 0.6) / scale : undefined
  const added: SceneObject = { ...object, id: nextId++, x: x + w / 2, y: y + h * 0.42, scale, rotation: 0, wrapWidth }
  scene.objects.push(added)
  ui.selectedId = added.id
  ui.tool = 'select'
  render()
}

/**
 * Emoji-arket: fokus flyttes inn i arket når det åpner, og tilbake til
 * verktøyknappen når det lukkes (med Lukk, Escape, et valg eller et trykk
 * utenfor arket).
 */
let sheetReturnFocus: HTMLElement | null = null
const sheetCloseButton = ref<{ $el: HTMLElement } | null>(null)

const openSheet = () => {
  sheetReturnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
  ui.sheetOpen = true
  void nextTick(() => sheetCloseButton.value?.$el.focus())
}

const closeSheet = () => {
  if (!ui.sheetOpen) return
  ui.sheetOpen = false
  const target = sheetReturnFocus
  sheetReturnFocus = null
  void nextTick(() => {
    if (target?.isConnected) target.focus({ preventScroll: true })
  })
}

const addLabel = (label: PhotoEditorLabel) => {
  closeSheet()
  addObject({ kind: 'text', text: label.text, color: label.color, style: 'pill' })
}

const addEmoji = (emoji: string) => {
  closeSheet()
  addObject({ kind: 'emoji', text: emoji, color: DEFAULT_INK, style: 'bar' })
}

/* ---------- tekst ---------- */

let lastTextStyle: TextStyle = 'bar'

const openText = (object: SceneObject | null) => {
  if (object) object.hidden = true
  ui.text = {
    objectId: object?.id ?? null,
    style: object?.style ?? lastTextStyle,
    color: object?.color ?? INK_COLORS[0],
    value: object?.text ?? '',
  }
  render()
  void nextTick(() => {
    fitTextInput()
    textInput.value?.focus()
  })
}

/** Tekstfeltet vokser med linjene, så kunden ser hele teksten mens hen skriver. */
const fitTextInput = () => {
  const input = textInput.value
  if (!input) return
  input.style.height = 'auto'
  input.style.height = `${input.scrollHeight}px`
}

const closeText = () => {
  const draft = ui.text
  if (!draft) return
  ui.text = null
  lastTextStyle = draft.style
  const value = draft.value.trim()
  const object = scene.objects.find((entry) => entry.id === draft.objectId) ?? null
  if (object) {
    object.hidden = false
    pushHistory()
    if (!value) {
      scene.objects = scene.objects.filter((entry) => entry !== object)
      ui.selectedId = null
    } else {
      Object.assign(object, { text: value, style: draft.style, color: draft.color })
    }
    render()
  } else if (value) {
    addObject({ kind: 'text', text: value, style: draft.style, color: draft.color })
  } else {
    render()
  }
}

const textPreviewStyle = computed(() => {
  const draft = ui.text
  if (!draft) return {}
  const light = luminanceOf(draft.color) > 0.6
  return {
    '--pe-text-color': draft.color,
    '--pe-text-on': light ? '#111111' : '#ffffff',
    '--pe-text-outline': light ? 'rgba(0, 0, 0, 0.9)' : 'rgba(255, 255, 255, 0.95)',
  }
})

/* ---------- ferdig ---------- */

/** Lukker redigereren, gir fokus tilbake og sier fra etterpå. */
const close = (notify: () => void) => {
  if (!open.value) return
  open.value = false
  const target = returnFocusTo
  void nextTick(() => {
    if (target?.isConnected) target.focus({ preventScroll: true })
    notify()
  })
}

const skip = () => close(() => emit('skip', props.image))

/** Det tegnede bildet som JPEG av det beskårne utsnittet, eller `null`. */
const renderEdited = async (): Promise<File | null> => {
  if (!assets) return null
  const { x, y, w, h } = scene.crop
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(w))
  canvas.height = Math.max(1, Math.round(h))
  const context = canvas.getContext('2d')
  if (!context) return null
  // JPEG har ingen gjennomsiktighet: et gjennomsiktig bilde (PNG) får hvit
  // bakgrunn, ikke svart.
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.translate(-x, -y)
  drawScene(context, { ...scene, objects: scene.objects.map((object) => ({ ...object, hidden: false })) }, assets)
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9))
  if (!blob) return null
  const originalName = props.image instanceof File ? props.image.name.replace(/\.[^.]+$/, '') : ''
  return new File([blob], `${originalName || 'photo'}.jpg`, { type: 'image/jpeg', lastModified: Date.now() })
}

const useImage = async () => {
  if (!assets || !original || !open.value) return
  const edited = isEdited(scene, width(), height()) ? await renderEdited() : null
  const result: PhotoEditorResult = edited
    ? { file: edited, original: props.image, edited: true }
    : { file: props.image, original: props.image, edited: false }
  close(() => emit('use', result))
}

const onKeydown = (event: KeyboardEvent) => {
  if (ui.text) return
  if (ui.sheetOpen && event.key === 'Escape') {
    event.preventDefault()
    closeSheet()
    return
  }
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
    event.preventDefault()
    undo()
  }
}

onMounted(() => {
  returnFocusTo = document.activeElement instanceof HTMLElement ? document.activeElement : null
  void loadImage()
  window.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  resizeObserver?.disconnect()
  unmounted = true
  releaseAssets()
  releaseCanvas(original)
  original = null
  history = []
})

const observeStage = (element: unknown) => {
  stageEl.value = (element as HTMLElement | null) ?? null
  resizeObserver?.disconnect()
  if (!stageEl.value) return
  resizeObserver = new ResizeObserver(() => resize())
  resizeObserver.observe(stageEl.value)
}
</script>

<template>
  <!-- Over kameraet (z-index 2400 i camera.css), som står åpent under
       redigereren: Vuetifys dialoger har samme tall, og da avgjør
       rekkefølgen i siden — som kommer an på hva appen har åpnet før. -->
  <NkDialog
    :model-value="open"
    :aria-label="texts.title"
    fullscreen
    persistent
    no-click-animation
    :scrim="false"
    transition="fade-transition"
    :z-index="2410"
  >
    <div ref="rootEl" class="photo-editor" :lang="locale ?? undefined">
      <p v-if="!ui.ready" class="photo-editor__loading">{{ texts.loading }}</p>

      <div :ref="observeStage" class="photo-editor__stage">
        <canvas
          ref="canvasEl"
          class="photo-editor__canvas"
          role="img"
          :aria-label="texts.canvas"
          @pointerdown="onPointerDown"
          @pointermove="onPointerMove"
          @pointerup="onPointerEnd"
          @pointercancel="onPointerEnd"
          @wheel="onWheel"
        />
        <div
          v-show="ui.dragging"
          ref="trashEl"
          class="photo-editor__trash"
          :class="{ 'photo-editor__trash--hot': ui.trashHot }"
          :aria-label="texts.trash"
          role="img"
        >
          <v-icon icon="mdi-delete-outline" />
        </div>
      </div>

      <!-- Mens kunden skriver tekst, står bare tekstvalgene igjen. -->
      <template v-if="ui.ready && !ui.text">
        <div class="photo-editor__top">
          <v-btn
            icon="mdi-undo"
            class="photo-editor__glass"
            variant="flat"
            :disabled="!ui.canUndo"
            :aria-label="texts.undo"
            @click="undo"
          />
        </div>

        <!-- Tegneverktøyets former står som en rad øverst, så kolonnen til
             venstre bare har farger og tykkelser og alltid får plass. -->
        <div v-if="ui.tool === 'pen'" class="photo-editor__kinds" role="group" :aria-label="texts.tools.pen">
          <v-btn
            v-for="kind in DRAW_KINDS"
            :key="kind.id"
            :icon="kind.icon"
            size="small"
            variant="flat"
            :class="ui.drawKind === kind.id ? 'photo-editor__chip--on' : 'photo-editor__glass'"
            :aria-label="texts.drawKinds[kind.id]"
            :aria-pressed="ui.drawKind === kind.id"
            @click="ui.drawKind = kind.id"
          />
        </div>

        <div v-if="ui.tool !== 'crop'" class="photo-editor__tools" role="toolbar" :aria-label="texts.toolsLabel" aria-orientation="vertical">
          <v-btn
            v-for="tool in TOOLS"
            :key="tool.id"
            :icon="tool.icon"
            variant="flat"
            :color="ui.tool === tool.id ? 'primary' : undefined"
            :class="{ 'photo-editor__glass': ui.tool !== tool.id }"
            :aria-label="texts.tools[tool.id]"
            :aria-pressed="ui.tool === tool.id"
            @click="chooseTool(tool.id)"
          />
        </div>

        <div class="photo-editor__options" :class="{ 'photo-editor__options--crop': ui.tool === 'crop' }">
          <template v-if="ui.tool === 'crop'">
            <v-btn class="photo-editor__glass" variant="flat" rounded="pill" prepend-icon="mdi-crop-rotate" @click="rotate">
              {{ texts.crop.rotate }}
            </v-btn>
            <v-btn class="photo-editor__glass" variant="flat" rounded="pill" prepend-icon="mdi-restore" @click="resetCrop">
              {{ texts.crop.reset }}
            </v-btn>
            <v-btn class="photo-editor__glass" variant="flat" rounded="pill" prepend-icon="mdi-check" @click="finishCrop">
              {{ texts.crop.done }}
            </v-btn>
          </template>
          <template v-else>
            <template v-if="ui.tool === 'pen' || selectedIsText">
              <button
                v-for="(color, index) in INK_COLORS"
                :key="color"
                type="button"
                class="photo-editor__ink"
                :class="{ 'photo-editor__ink--on': (selectedIsText ? selected()?.color : ui.color) === color }"
                :style="{ '--pe-ink': color }"
                :aria-label="texts.colors[INK_NAMES[index]]"
                :aria-pressed="(selectedIsText ? selected()?.color : ui.color) === color"
                @click="chooseColor(color)"
              />
            </template>
            <template v-if="ui.tool === 'pen'">
              <span class="photo-editor__divider" />
              <button
                v-for="(_, index) in PEN_WIDTHS"
                :key="index"
                type="button"
                class="photo-editor__size"
                :class="{ 'photo-editor__size--on': ui.size === index }"
                :aria-label="texts.sizes[PEN_SIZE_NAMES[index]]"
                :aria-pressed="ui.size === index"
                @click="ui.size = index"
              >
                <i :style="{ width: `${5 + index * 5}px`, height: `${5 + index * 5}px` }" />
              </button>
            </template>
            <template v-if="ui.tool === 'blur'">
              <button
                v-for="(_, index) in BLUR_WIDTHS"
                :key="index"
                type="button"
                class="photo-editor__size"
                :class="{ 'photo-editor__size--on': ui.blurSize === index }"
                :aria-label="texts.blurSizes[BLUR_SIZE_NAMES[index]]"
                :aria-pressed="ui.blurSize === index"
                @click="ui.blurSize = index"
              >
                <i :style="{ width: `${10 + index * 10}px`, height: `${10 + index * 10}px` }" />
              </button>
            </template>
            <v-btn
              v-if="ui.tool === 'select' && ui.selectedId !== null"
              class="photo-editor__remove"
              variant="flat"
              color="error"
              rounded="pill"
              size="small"
              prepend-icon="mdi-delete-outline"
              @click="removeSelected"
            >
              {{ texts.remove }}
            </v-btn>
          </template>
        </div>

        <p v-if="hint" class="photo-editor__hint">{{ hint }}</p>

        <div v-if="$slots.photos && ui.tool !== 'crop' && !ui.dragging" class="photo-editor__photos">
          <slot name="photos" />
        </div>

        <div class="photo-editor__footer">
          <v-btn class="photo-editor__glass" variant="flat" rounded="pill" size="large" @click="skip">
            {{ texts.skip }}
          </v-btn>
          <v-btn color="primary" variant="flat" rounded="pill" size="large" append-icon="mdi-arrow-right" @click="useImage">
            {{ texts.use }}
          </v-btn>
        </div>
      </template>

      <div v-if="ui.text" class="photo-editor__text">
        <div class="photo-editor__text-top">
          <v-btn color="primary" variant="flat" rounded="pill" @click="closeText">
            {{ texts.text.done }}
          </v-btn>
        </div>
        <div class="photo-editor__text-middle">
          <textarea
            ref="textInput"
            v-model="ui.text.value"
            class="photo-editor__text-input"
            :class="`photo-editor__text-input--${ui.text.style}`"
            :style="textPreviewStyle"
            rows="1"
            :placeholder="texts.text.placeholder"
            @input="fitTextInput"
            :aria-label="texts.text.input"
          />
        </div>
        <div class="photo-editor__text-bar">
          <div class="photo-editor__text-colors">
            <button
              v-for="(color, index) in INK_COLORS"
              :key="color"
              type="button"
              class="photo-editor__ink"
              :class="{ 'photo-editor__ink--on': ui.text.color === color }"
              :style="{ '--pe-ink': color }"
              :aria-label="texts.colors[INK_NAMES[index]]"
              :aria-pressed="ui.text.color === color"
              @click="ui.text.color = color"
            />
          </div>
          <div class="photo-editor__text-styles" role="group" :aria-label="texts.text.styleLabel">
            <button
              v-for="style in TEXT_STYLES"
              :key="style"
              type="button"
              class="photo-editor__style"
              :class="[`photo-editor__style--${style}`, { 'photo-editor__style--on': ui.text.style === style }]"
              :aria-pressed="ui.text.style === style"
              @click="ui.text.style = style; textInput?.focus()"
            >
              {{ texts.text.styles[style] }}
            </button>
          </div>
        </div>
      </div>

      <div v-if="ui.sheetOpen" class="photo-editor__sheet-wrap">
        <!-- Trykk utenfor arket lukker det. Tastaturet bruker Lukk-knappen eller Escape,
             derfor står denne utenfor tabulatorrekkefølgen. -->
        <button
          type="button"
          class="photo-editor__sheet-scrim"
          tabindex="-1"
          :aria-label="texts.sheet.close"
          @click="closeSheet"
        />
        <div class="photo-editor__sheet" role="group" :aria-label="texts.tools.emoji">
          <div class="photo-editor__sheet-head">
            <h2 class="photo-editor__sheet-title">
              {{ sheetLabels.length ? texts.sheet.labels : texts.sheet.emoji }}
            </h2>
            <v-btn
              icon="mdi-close"
              size="small"
              variant="text"
              ref="sheetCloseButton"
              class="photo-editor__sheet-close"
              :aria-label="texts.sheet.close"
              @click="closeSheet"
            />
          </div>
          <div v-if="sheetLabels.length" class="photo-editor__labels">
            <button
              v-for="(label, index) in sheetLabels"
              :key="index"
              type="button"
              class="photo-editor__label"
              :style="{ '--pe-ink': label.color, '--pe-on-ink': luminanceOf(label.color) > 0.6 ? '#111111' : '#ffffff' }"
              @click="addLabel(label)"
            >
              {{ label.text }}
            </button>
          </div>
          <h2 v-if="sheetLabels.length" class="photo-editor__sheet-title">{{ texts.sheet.emoji }}</h2>
          <div class="photo-editor__emoji">
            <button v-for="emoji in EMOJI" :key="emoji" type="button" :aria-label="emoji" @click="addEmoji(emoji)">{{ emoji }}</button>
          </div>
        </div>
      </div>
    </div>
  </NkDialog>
</template>

<style scoped src="./photoEditor.css"></style>
