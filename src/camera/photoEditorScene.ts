/**
 * Scenen bak bilderedigereren (SIGN-1959, felles siden SIGN-2195): brukeren
 * tegner, setter på pil/ring, skriver tekst, legger på emoji, sladder og
 * beskjærer bildet før det brukes. Alt brukeren har gjort er data her —
 * strøk, former og objekter i bildets koordinater — og tegnes på nytt ved
 * hver endring. Da kan alt angres steg for steg og flyttes til bildet er
 * brukt, og det ferdige bildet tegnes i full oppløsning uansett
 * skjermstørrelse.
 *
 * Modulen er ren canvas-logikk uten Vue, så geometrien kan testes alene.
 */

export interface Point {
  x: number
  y: number
}

export type ShapeKind = 'ring' | 'arrow' | 'rect'

export type SceneOp =
  | { type: 'pen'; color: string; width: number; points: Point[] }
  | { type: 'blur'; width: number; points: Point[] }
  | { type: ShapeKind; color: string; width: number; from: Point; to: Point }

export type TextStyle = 'bar' | 'big' | 'pill'

export interface SceneObject {
  id: number
  kind: 'text' | 'emoji'
  text: string
  /** Kun tekst: tekstfarge, eller fyllfarge for etiketten. */
  color: string
  style: TextStyle
  x: number
  y: number
  scale: number
  rotation: number
  /**
   * Kun tekst: største linjebredde før teksten brytes, i objektets egne
   * (uskalerte) enheter. Settes når teksten legges på, så lange setninger
   * legger seg i flere linjer innenfor bildet.
   */
  wrapWidth?: number
  /** Skjult mens kunden skriver om teksten. */
  hidden?: boolean
}

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export interface SceneState {
  ops: SceneOp[]
  objects: SceneObject[]
  crop: Rect
  /** Kvarte omdreininger med klokka (0–3). */
  rotation: number
}

/**
 * Tegnefargene ligger på kundens bilde, ikke i grensesnittet: de må synes
 * på alle slags fotografier, og er derfor faste, mettede blekkfarger
 * (hvit, svart, rød, gul, grønn, blå) — ikke tema-tokens som bytter med
 * lys og mørk modus.
 */
export const INK_COLORS = ['#ffffff', '#111111', '#e5322d', '#ffcc00', '#2fb344', '#1f7ae0'] as const
export const DEFAULT_INK = '#e5322d'

/** Strektykkelser og størrelser i «enheter»: 1/1200 av bildets lengste side. */
export const PEN_WIDTHS = [7, 14, 26] as const
export const BLUR_WIDTHS = [60, 120] as const
const TEXT_SIZE = 56
const EMOJI_SIZE = 120
const BLUR_BLOCK = 24

const EMOJI_FONT_STACK = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'
const TEXT_WEIGHT: Record<TextStyle, number> = { bar: 600, big: 800, pill: 700 }

/** Én enhet i bildepiksler, så strek og tekst ser like ut på alle bildestørrelser. */
export const sceneUnit = (width: number, height: number): number => Math.max(width, height) / 1200

export const emptyScene = (width: number, height: number): SceneState => ({
  ops: [],
  objects: [],
  crop: { x: 0, y: 0, w: width, h: height },
  rotation: 0,
})

export const cloneScene = (state: SceneState): SceneState => JSON.parse(JSON.stringify(state)) as SceneState

/** Lysstyrke 0–1 for en `#rrggbb`-farge; avgjør kontrastfarge på etiketter og omriss. */
export const luminance = (hex: string): number => {
  const value = Number.parseInt(hex.replace('#', ''), 16)
  if (Number.isNaN(value)) return 0.5
  const r = (value >> 16) & 255
  const g = (value >> 8) & 255
  const b = value & 255
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255
}

const contrastInk = (hex: string): string => (luminance(hex) > 0.6 ? '#111111' : '#ffffff')

/**
 * Snur bildet en kvart omdreining med klokka. Alt kunden har lagt på følger
 * med: et punkt (x, y) i et bilde med høyde H havner på (H − y, x).
 */
export const rotateScene = (state: SceneState, height: number): SceneState => {
  const turn = (point: Point): Point => ({ x: height - point.y, y: point.x })
  const next = cloneScene(state)
  next.ops = next.ops.map((op) => {
    if (op.type === 'pen' || op.type === 'blur') return { ...op, points: op.points.map(turn) }
    return { ...op, from: turn(op.from), to: turn(op.to) }
  })
  next.objects = next.objects.map((object) => ({ ...object, ...turn(object), rotation: object.rotation + Math.PI / 2 }))
  const { x, y, w, h } = state.crop
  next.crop = { x: height - (y + h), y: x, w: h, h: w }
  next.rotation = (state.rotation + 1) % 4
  return next
}

/**
 * Snur bildet tilbake til slik det kom inn. Hver kvarte omdreining bytter om
 * bredde og høyde, så høyden det snus rundt, følger med for hver runde.
 */
export const uprightScene = (state: SceneState, width: number, height: number): SceneState => {
  let next = state
  let size = { w: width, h: height }
  while (next.rotation) {
    next = rotateScene(next, size.h)
    size = { w: size.h, h: size.w }
  }
  return next
}

/** Snur et bilde (eller et lerret) en kvart omdreining med klokka. */
export const rotateCanvas = (source: CanvasImageSource & { width: number; height: number }): HTMLCanvasElement => {
  const canvas = document.createElement('canvas')
  canvas.width = source.height
  canvas.height = source.width
  const context = canvas.getContext('2d')
  if (context) {
    context.translate(source.height, 0)
    context.rotate(Math.PI / 2)
    context.drawImage(source, 0, 0)
  }
  return canvas
}

/** Grovpikslet utgave av bildet: sladdingen tegner den inn langs kundens strøk. */
export const pixelate = (source: HTMLCanvasElement): HTMLCanvasElement => {
  const unit = sceneUnit(source.width, source.height)
  const block = Math.max(4, Math.round(BLUR_BLOCK * unit))
  const small = document.createElement('canvas')
  small.width = Math.max(1, Math.ceil(source.width / block))
  small.height = Math.max(1, Math.ceil(source.height / block))
  small.getContext('2d')?.drawImage(source, 0, 0, small.width, small.height)
  const out = document.createElement('canvas')
  out.width = source.width
  out.height = source.height
  const context = out.getContext('2d')
  if (context) {
    context.imageSmoothingEnabled = false
    context.drawImage(small, 0, 0, out.width, out.height)
  }
  return out
}

export interface SceneAssets {
  base: HTMLCanvasElement
  pixelated: HTMLCanvasElement
  mask: HTMLCanvasElement
  fontFamily: string
}

interface ObjectBox {
  w: number
  h: number
  lines: string[]
  fontSize: number
}

interface TextMeasurer {
  measureText: (text: string) => { width: number }
}

/**
 * Bryter én avsnittslinje i ord så ingen linje blir bredere enn `maxWidth`.
 * Et ord som alene er for bredt, brytes mellom tegnene.
 */
export const wrapLine = (measurer: TextMeasurer, line: string, maxWidth?: number): string[] => {
  if (!maxWidth || measurer.measureText(line).width <= maxWidth) return [line]
  const lines: string[] = []
  let current = ''
  const push = (word: string) => {
    const candidate = current ? `${current} ${word}` : word
    if (measurer.measureText(candidate).width <= maxWidth) {
      current = candidate
      return
    }
    if (current) lines.push(current)
    current = ''
    if (measurer.measureText(word).width <= maxWidth) {
      current = word
      return
    }
    let part = ''
    for (const char of Array.from(word)) {
      if (part && measurer.measureText(part + char).width > maxWidth) {
        lines.push(part)
        part = char
      } else {
        part += char
      }
    }
    current = part
  }
  line.split(/\s+/).filter(Boolean).forEach(push)
  if (current) lines.push(current)
  return lines.length ? lines : ['']
}

export const objectBox = (context: CanvasRenderingContext2D, object: SceneObject, unit: number, fontFamily: string): ObjectBox => {
  if (object.kind === 'emoji') {
    const fontSize = EMOJI_SIZE * unit
    context.font = `${fontSize}px ${EMOJI_FONT_STACK}`
    return { w: context.measureText(object.text).width + 16 * unit, h: fontSize * 1.16, lines: [object.text], fontSize }
  }
  const fontSize = TEXT_SIZE * unit
  context.font = `${TEXT_WEIGHT[object.style]} ${fontSize}px ${fontFamily}`
  const lines = object.text.split('\n').flatMap((line) => wrapLine(context, line, object.wrapWidth))
  const widest = Math.max(...lines.map((line) => context.measureText(line).width))
  const pad = (object.style === 'big' ? 10 : 24) * unit
  return { w: widest + pad * 2, h: lines.length * fontSize * 1.22 + pad * 1.2, lines, fontSize }
}

const roundedRect = (context: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, radius: number) => {
  const r = Math.min(radius, w / 2, h / 2)
  context.beginPath()
  context.moveTo(x + r, y)
  context.arcTo(x + w, y, x + w, y + h, r)
  context.arcTo(x + w, y + h, x, y + h, r)
  context.arcTo(x, y + h, x, y, r)
  context.arcTo(x, y, x + w, y, r)
  context.closePath()
}

const strokePath = (context: CanvasRenderingContext2D, points: Point[]) => {
  context.beginPath()
  context.moveTo(points[0].x, points[0].y)
  if (points.length === 1) {
    context.lineTo(points[0].x + 0.01, points[0].y)
    return
  }
  for (let i = 1; i < points.length - 1; i += 1) {
    const mid = { x: (points[i].x + points[i + 1].x) / 2, y: (points[i].y + points[i + 1].y) / 2 }
    context.quadraticCurveTo(points[i].x, points[i].y, mid.x, mid.y)
  }
  const last = points[points.length - 1]
  context.lineTo(last.x, last.y)
}

export const drawObject = (context: CanvasRenderingContext2D, object: SceneObject, unit: number, fontFamily: string) => {
  const box = objectBox(context, object, unit, fontFamily)
  context.save()
  context.translate(object.x, object.y)
  context.rotate(object.rotation)
  context.scale(object.scale, object.scale)
  context.textAlign = 'center'
  context.textBaseline = 'middle'

  if (object.kind === 'emoji') {
    context.font = `${box.fontSize}px ${EMOJI_FONT_STACK}`
    context.fillText(object.text, 0, box.fontSize * 0.05)
    context.restore()
    return
  }

  context.font = `${TEXT_WEIGHT[object.style]} ${box.fontSize}px ${fontFamily}`
  if (object.style === 'bar') {
    context.fillStyle = 'rgba(0, 0, 0, 0.62)'
    roundedRect(context, -box.w / 2, -box.h / 2, box.w, box.h, 18 * unit)
    context.fill()
  } else if (object.style === 'pill') {
    context.fillStyle = object.color
    roundedRect(context, -box.w / 2, -box.h / 2, box.w, box.h, 44 * unit)
    context.fill()
  }

  const lineHeight = box.fontSize * 1.22
  const top = (-(box.lines.length - 1) * lineHeight) / 2
  box.lines.forEach((line, index) => {
    const y = top + index * lineHeight + 2 * unit
    if (object.style === 'big') {
      context.lineJoin = 'round'
      context.lineWidth = box.fontSize * 0.17
      context.strokeStyle = luminance(object.color) > 0.6 ? 'rgba(0, 0, 0, 0.85)' : 'rgba(255, 255, 255, 0.92)'
      context.strokeText(line, 0, y)
    }
    context.fillStyle = object.style === 'pill' ? contrastInk(object.color) : object.color
    context.fillText(line, 0, y)
  })
  context.restore()
}

/** Tegner bildet med alt kunden har lagt på, i bildets koordinater. */
export const drawScene = (context: CanvasRenderingContext2D, state: SceneState, assets: SceneAssets) => {
  const { base, pixelated, mask, fontFamily } = assets
  const unit = sceneUnit(base.width, base.height)
  context.drawImage(base, 0, 0)

  const blurs = state.ops.filter((op): op is Extract<SceneOp, { type: 'blur' }> => op.type === 'blur')
  if (blurs.length) {
    const maskContext = mask.getContext('2d')
    if (maskContext) {
      maskContext.globalCompositeOperation = 'source-over'
      maskContext.clearRect(0, 0, mask.width, mask.height)
      maskContext.lineCap = 'round'
      maskContext.lineJoin = 'round'
      maskContext.strokeStyle = '#000000'
      blurs.forEach((op) => {
        maskContext.lineWidth = op.width
        strokePath(maskContext, op.points)
        maskContext.stroke()
      })
      maskContext.globalCompositeOperation = 'source-in'
      maskContext.drawImage(pixelated, 0, 0)
      maskContext.globalCompositeOperation = 'source-over'
      context.drawImage(mask, 0, 0)
    }
  }

  context.lineCap = 'round'
  context.lineJoin = 'round'
  state.ops.forEach((op) => {
    if (op.type === 'blur') return
    context.strokeStyle = op.color
    context.lineWidth = op.width
    if (op.type === 'pen') {
      strokePath(context, op.points)
      context.stroke()
      return
    }
    const { from, to } = op
    context.beginPath()
    if (op.type === 'arrow') {
      const angle = Math.atan2(to.y - from.y, to.x - from.x)
      const head = Math.max(34 * unit, op.width * 3.4)
      context.moveTo(from.x, from.y)
      context.lineTo(to.x, to.y)
      context.moveTo(to.x - head * Math.cos(angle - 0.5), to.y - head * Math.sin(angle - 0.5))
      context.lineTo(to.x, to.y)
      context.lineTo(to.x - head * Math.cos(angle + 0.5), to.y - head * Math.sin(angle + 0.5))
    } else if (op.type === 'ring') {
      context.ellipse(
        (from.x + to.x) / 2,
        (from.y + to.y) / 2,
        Math.abs(to.x - from.x) / 2 + 0.1,
        Math.abs(to.y - from.y) / 2 + 0.1,
        0,
        0,
        Math.PI * 2,
      )
    } else {
      context.rect(Math.min(from.x, to.x), Math.min(from.y, to.y), Math.abs(to.x - from.x), Math.abs(to.y - from.y))
    }
    context.stroke()
  })

  state.objects.forEach((object) => {
    if (!object.hidden) drawObject(context, object, unit, fontFamily)
  })
}

/**
 * Øverste synlige objekt under punktet, med `slack` ekstra treffmargin
 * (i bildepiksler) så små emoji er lette å treffe med en finger.
 */
export const hitObject = (
  context: CanvasRenderingContext2D,
  state: SceneState,
  point: Point,
  unit: number,
  fontFamily: string,
  slack: number,
): SceneObject | null => {
  for (let i = state.objects.length - 1; i >= 0; i -= 1) {
    const object = state.objects[i]
    if (object.hidden) continue
    const box = objectBox(context, object, unit, fontFamily)
    const dx = point.x - object.x
    const dy = point.y - object.y
    const cos = Math.cos(-object.rotation)
    const sin = Math.sin(-object.rotation)
    const localX = (dx * cos - dy * sin) / object.scale
    const localY = (dx * sin + dy * cos) / object.scale
    const margin = slack / object.scale
    if (Math.abs(localX) <= box.w / 2 + margin && Math.abs(localY) <= box.h / 2 + margin) return object
  }
  return null
}

/** Begrenser beskjæringen til bildet og en minstestørrelse. */
export const resizeCrop = (start: Rect, handle: string, dx: number, dy: number, width: number, height: number, min: number): Rect => {
  const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value))
  if (handle === 'move') {
    return { ...start, x: clamp(start.x + dx, 0, width - start.w), y: clamp(start.y + dy, 0, height - start.h) }
  }
  let x1 = start.x
  let y1 = start.y
  let x2 = start.x + start.w
  let y2 = start.y + start.h
  if (handle.includes('w')) x1 = clamp(x1 + dx, 0, x2 - min)
  if (handle.includes('e')) x2 = clamp(x2 + dx, x1 + min, width)
  if (handle.includes('n')) y1 = clamp(y1 + dy, 0, y2 - min)
  if (handle.includes('s')) y2 = clamp(y2 + dy, y1 + min, height)
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 }
}

/** Er bildet endret? «Bruk bildet» uten endringer sender originalen urørt. */
export const isEdited = (state: SceneState, width: number, height: number): boolean =>
  state.ops.length > 0 ||
  state.objects.length > 0 ||
  state.rotation !== 0 ||
  state.crop.x !== 0 ||
  state.crop.y !== 0 ||
  state.crop.w !== width ||
  state.crop.h !== height
