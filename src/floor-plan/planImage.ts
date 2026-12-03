import { createApp, h, nextTick } from 'vue'
import { cssVariables } from '../tokens/css'
import type { NkProductTheme } from '../tokens/types'
import { buildVuetifyThemes } from '../tokens/vuetify'
import FloorPlanDrawing from './FloorPlanDrawing.vue'
import { layerTone, layersUsed } from './floorPlanLayers'
import type { FloorPlanRoom } from './model'
import type { FloorPlanMarks, SketchChangeTone } from './sketchMarks'

/**
 * A plan as a picture (PNG) or on paper (SIGN-2048): «Download as picture»
 * and «Print» for a drawing, in every app that shows one. The picture is
 * drawn from the SAME drawing component the page shows — so what the person
 * sees is what the file holds.
 *
 * Two steps, so the first can be tested without a canvas:
 *
 *  1. `renderPlanSvg`: the drawing (`FloorPlanDrawing`, with the marks of
 *     what is changed) is drawn off screen in the LIGHT scheme of the app's
 *     theme whatever the person's own theme is — the file is a document, not
 *     a screen — and copied into one standalone SVG of a fixed size, with a
 *     heading and a small legend. Every colour is written into the copy, so
 *     the picture needs no stylesheet.
 *     With `plain` it is a map without words (SIGN-2054): the rooms alone,
 *     filling the picture — no heading, legend, room names or measurements.
 *  2. `rasterizeSvg`: the SVG is drawn on a canvas of that size and read as PNG.
 *
 * `printPlanSvgs` puts the same standalone SVGs on paper, one per page.
 *
 * The app owns its theme and its words: it gives the product theme (the
 * picture has that product's colours), the heading and the legend's words in
 * the person's UI language, and `locale` — the drawing writes measurements
 * the way that language does.
 */

/** The size of every plan picture, in pixels. Fixed, so the pictures of a project line up. */
export const PLAN_IMAGE_WIDTH = 1600
export const PLAN_IMAGE_HEIGHT = 1200

/**
 * The picture is wider than a screen: by default the drawing's texts, line
 * widths and the air around it are drawn this many times their size on a
 * screen, so the measurements can be read in the picture.
 */
export const PLAN_IMAGE_MAGNIFICATION = 2

const MARGIN = 64
const HEADING_HEIGHT = 88
const LEGEND_HEIGHT = 72
/** The room one legend entry gets: swatch, word and number. */
const LEGEND_SLOT = 300

const SVG_NS = 'http://www.w3.org/2000/svg'

export interface PlanImageLegendEntry {
  tone: SketchChangeTone
  /** The word for the mark («New», «Removed»), in the person's language. */
  label: string
  count: number
}

export interface PlanImageInput {
  rooms: readonly FloorPlanRoom[]
  /** What the sketch has changed, drawn on the plan. Without it nothing is marked (the «before»). */
  marks?: FloorPlanMarks | null
  /** The line above the drawing: the drawing's title and whether it is before or after. */
  heading: string
  /** The legend under the drawing; left out (or empty) for a plan without marks. */
  legend?: readonly PlanImageLegendEntry[]
  /** The person's UI language, as it is. */
  locale: string
  /** The app's product theme (`signTheme`, `sketchTheme`): the picture is drawn in its light scheme. */
  theme: NkProductTheme
  /** How many times their size on a screen the drawing's texts and lines are drawn. Default `PLAN_IMAGE_MAGNIFICATION`. */
  magnification?: number
  /** The trades' layers that are not shown (SIGN-2034): the picture shows what the person sees. */
  hiddenLayers?: readonly string[]
  /**
   * Trade key → the trade's name in the person's language, for the legend of the layers the picture shows. The app
   * has them from the platform's trade list. A layer without a name is shown by its key.
   */
  layerNames?: Readonly<Record<string, string>>
  /**
   * A map for a reader that should see the rooms and nothing else (SIGN-2054): the walls, the openings and the
   * objects from straight above, filling the picture — no heading, no legend, no room names and no measurements.
   * The plan's x goes to the right and its y downwards, as in the room document. `heading` is then only the
   * drawing's name and is not drawn. Off by default.
   */
  plain?: boolean
}

/** The room one layer gets in the legend: a dot and the trade's name. */
const LAYER_LEGEND_SLOT = 245
const LAYER_LEGEND_PER_ROW = 6
const LAYER_LEGEND_ROW = 52

/** The properties that decide how a piece of the drawing looks. Read from the screen, written into the copy. */
const PAINT_PROPERTIES = [
  'fill',
  'fill-opacity',
  'fill-rule',
  'stroke',
  'stroke-opacity',
  'stroke-width',
  'stroke-dasharray',
  'stroke-linecap',
  'stroke-linejoin',
  'opacity',
  'color',
  'font-family',
  'font-size',
  'font-weight',
  'font-style',
  'letter-spacing',
  'text-anchor',
  'dominant-baseline',
  'paint-order',
] as const

/** A theme colour (`#rrggbb` or `#rgb`) as the three numbers Vuetify's `--v-theme-*` variables hold. Null for anything else. */
const colourChannels = (colour: unknown): string | null => {
  const hex = typeof colour === 'string' ? /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(colour.trim())?.[1] : undefined

  if (hex === undefined) {
    return null
  }

  const full = hex.length === 3 ? [...hex].map((digit) => digit + digit).join('') : hex

  return [0, 2, 4].map((start) => Number.parseInt(full.slice(start, start + 2), 16)).join(',')
}

/**
 * Where the drawing is drawn before it is copied: off screen, as wide as the
 * drawing gets in the picture, and in the LIGHT scheme whatever the page is
 * in. The colours the drawing reads are set on the element itself, from the
 * theme: the light `--v-theme-*` colours (the same values Vuetify gives the
 * theme class) and the light `--nk-*` tokens — the app sets the dark ones on
 * the root, so nothing here may be inherited.
 */
const createLightHost = (width: number, theme: NkProductTheme): HTMLElement => {
  const host = document.createElement('div')
  const light = buildVuetifyThemes(theme)[theme.vuetifyThemeName]

  host.className = `v-theme--${theme.vuetifyThemeName}`
  host.setAttribute('aria-hidden', 'true')
  host.setAttribute('data-plan-image-host', '')
  host.style.cssText = `position: fixed; left: -100000px; top: 0; width: ${width}px; pointer-events: none;`

  for (const [name, colour] of Object.entries(light?.colors ?? {})) {
    const channels = colourChannels(colour)

    if (channels !== null) {
      host.style.setProperty(`--v-theme-${name}`, channels)
    }
  }

  for (const [name, value] of Object.entries(cssVariables(theme.light))) {
    host.style.setProperty(name, value)
  }

  return host
}

/** A CSS value as the light host resolves it — a colour or a font, never a variable. */
const resolved = (host: HTMLElement, property: 'color' | 'font-family', expression: string): string => {
  const probe = document.createElement('span')

  probe.style.setProperty(property, expression)
  host.appendChild(probe)

  const value = window.getComputedStyle(probe).getPropertyValue(property).trim()

  probe.remove()

  return value !== '' ? value : expression
}

/** Writes what the screen shows into the copy, element by element, and drops what only the page needs. */
const inlinePaint = (source: Element, copy: Element): void => {
  const computed = window.getComputedStyle(source)
  const declarations = PAINT_PROPERTIES.flatMap((property) => {
    const value = computed.getPropertyValue(property).trim()

    return value === '' ? [] : [`${property}: ${value}`]
  })

  if (computed.getPropertyValue('display').trim() === 'none') {
    declarations.push('display: none')
  }

  // Colours a person chose for a floor or a wall stand as inline styles already; they are in the computed values too.
  if (declarations.length > 0) {
    copy.setAttribute('style', declarations.join('; '))
  } else {
    copy.removeAttribute('style')
  }

  for (const attribute of [...copy.attributes]) {
    if (attribute.name === 'class' || attribute.name === 'tabindex' || attribute.name === 'role' || attribute.name.startsWith('data-') || attribute.name.startsWith('aria-')) {
      copy.removeAttribute(attribute.name)
    }
  }

  const sourceChildren = [...source.children]
  const copyChildren = [...copy.children]

  sourceChildren.forEach((child, index) => {
    const twin = copyChildren[index]

    if (twin !== undefined) {
      inlinePaint(child, twin)
    }
  })
}

const svgElement = <K extends keyof SVGElementTagNameMap>(tag: K, attributes: Record<string, string | number>): SVGElementTagNameMap[K] => {
  const element = document.createElementNS(SVG_NS, tag)

  for (const [name, value] of Object.entries(attributes)) {
    element.setAttribute(name, String(value))
  }

  return element
}

/** The line patterns of the marks — the same as in the legend beside the drawing on a page, twice the size. */
const legendLine = (tone: SketchChangeTone, colours: Record<'success' | 'primary' | 'error', string>): Record<string, string | number> => {
  switch (tone) {
    case 'added':
      return { stroke: colours.success }
    case 'moved':
      return { stroke: colours.primary, 'stroke-dasharray': '10 5' }
    case 'changed':
      return { stroke: colours.primary, 'stroke-dasharray': '3 5', 'stroke-linecap': 'round' }
    case 'removed':
      return { stroke: colours.error, 'stroke-dasharray': '8 8', 'stroke-opacity': 0.7 }
  }
}

/**
 * The plan as one standalone SVG of `PLAN_IMAGE_WIDTH` × `PLAN_IMAGE_HEIGHT`:
 * a light surface, the heading, the drawing fitted into what is left, and
 * the legend. Empty rooms give a picture with the heading alone.
 */
export const renderPlanSvg = async (input: PlanImageInput): Promise<string> => {
  const plain = input.plain === true
  const legend = plain ? [] : (input.legend ?? []).filter((entry) => entry.count > 0)
  const areaWidth = PLAN_IMAGE_WIDTH - MARGIN * 2
  const areaTop = MARGIN + (plain ? 0 : HEADING_HEIGHT)
  const used = layersUsed({ rooms: [...input.rooms] })
  // A plain map shows the rooms and nothing else: no trade's layer is drawn, and so none is named.
  const hiddenLayers = new Set(plain ? used : (input.hiddenLayers ?? []))
  const layers = used.filter((layer) => !hiddenLayers.has(layer))
  const layerRows = Math.ceil(layers.length / LAYER_LEGEND_PER_ROW)
  const areaHeight = PLAN_IMAGE_HEIGHT - areaTop - MARGIN - (legend.length > 0 ? LEGEND_HEIGHT : 0) - layerRows * LAYER_LEGEND_ROW

  const host = createLightHost(areaWidth, input.theme)

  document.body.appendChild(host)

  const app = createApp({
    render: () =>
      h(FloorPlanDrawing, {
        plan: { rooms: [...input.rooms] },
        label: input.heading,
        locale: input.locale,
        marks: input.marks ?? null,
        hiddenLayers: [...hiddenLayers],
        maxHeight: areaHeight,
        magnification: input.magnification ?? PLAN_IMAGE_MAGNIFICATION,
        withoutTexts: plain,
      }),
  })

  try {
    app.mount(host)
    // The drawing measures its own width when it is mounted, and draws from that on the next tick.
    await nextTick()
    await nextTick()

    const colours = {
      surface: resolved(host, 'color', 'rgb(var(--v-theme-surface))'),
      ink: resolved(host, 'color', 'rgb(var(--v-theme-on-surface))'),
      secondary: resolved(host, 'color', 'var(--nk-text-secondary)'),
      success: resolved(host, 'color', 'rgb(var(--v-theme-success))'),
      primary: resolved(host, 'color', 'rgb(var(--v-theme-primary))'),
      error: resolved(host, 'color', 'rgb(var(--v-theme-error))'),
    }
    const fontFamily = resolved(host, 'font-family', 'var(--nk-font-family, sans-serif)')

    const root = svgElement('svg', {
      xmlns: SVG_NS,
      width: PLAN_IMAGE_WIDTH,
      height: PLAN_IMAGE_HEIGHT,
      viewBox: `0 0 ${PLAN_IMAGE_WIDTH} ${PLAN_IMAGE_HEIGHT}`,
    })

    root.appendChild(svgElement('rect', { x: 0, y: 0, width: PLAN_IMAGE_WIDTH, height: PLAN_IMAGE_HEIGHT, style: `fill: ${colours.surface}` }))

    if (!plain) {
      const heading = svgElement('text', {
        x: MARGIN,
        y: MARGIN + 40,
        style: `fill: ${colours.ink}; font-family: ${fontFamily}; font-size: 40px; font-weight: 700`,
      })

      heading.textContent = input.heading
      root.appendChild(heading)
    }

    const drawing = host.querySelector('svg')

    if (drawing !== null) {
      const copy = drawing.cloneNode(true) as SVGSVGElement

      inlinePaint(drawing, copy)
      // The drawing keeps its own numbers (`viewBox`) and is fitted, centred, into the area it has.
      copy.setAttribute('x', String(MARGIN))
      copy.setAttribute('y', String(areaTop))
      copy.setAttribute('width', String(areaWidth))
      copy.setAttribute('height', String(areaHeight))
      copy.setAttribute('preserveAspectRatio', 'xMidYMid meet')
      copy.removeAttribute('style')
      root.appendChild(copy)
    }

    legend.forEach((entry, index) => {
      const x = MARGIN + index * LEGEND_SLOT
      const y = PLAN_IMAGE_HEIGHT - MARGIN - 12
      const line = svgElement('line', { x1: x, x2: x + 44, y1: y - 10, y2: y - 10, 'stroke-width': 5, fill: 'none', ...legendLine(entry.tone, colours) })
      const label = svgElement('text', { x: x + 60, y, style: `fill: ${colours.secondary}; font-family: ${fontFamily}; font-size: 28px` })

      label.textContent = `${entry.label} ${entry.count}`
      root.appendChild(line)
      root.appendChild(label)
    })

    // The layers the picture shows, above the legend of what is changed: a dot in the layer's colour and the trade's name.
    layers.forEach((layer, index) => {
      const x = MARGIN + (index % LAYER_LEGEND_PER_ROW) * LAYER_LEGEND_SLOT
      const y = PLAN_IMAGE_HEIGHT - MARGIN - 12 - (legend.length > 0 ? LEGEND_HEIGHT : 0) - (layerRows - 1 - Math.floor(index / LAYER_LEGEND_PER_ROW)) * LAYER_LEGEND_ROW
      const dot = svgElement('circle', { cx: x + 12, cy: y - 10, r: 11, style: `fill: ${layerTone(layer)}` })
      const label = svgElement('text', { x: x + 34, y, style: `fill: ${colours.secondary}; font-family: ${fontFamily}; font-size: 26px` })

      label.textContent = input.layerNames?.[layer] ?? layer
      root.appendChild(dot)
      root.appendChild(label)
    })

    return new XMLSerializer().serializeToString(root)
  } finally {
    app.unmount()
    host.remove()
  }
}

/** What the picture is drawn with. The browser's own by default; a test gives its own. */
export interface RasterEnvironment {
  createImage: () => HTMLImageElement
  createCanvas: () => HTMLCanvasElement
}

const browserEnvironment: RasterEnvironment = {
  createImage: () => new Image(),
  createCanvas: () => document.createElement('canvas'),
}

/** The SVG as a PNG of `PLAN_IMAGE_WIDTH` × `PLAN_IMAGE_HEIGHT`. Fails when the browser cannot draw it. */
export const rasterizeSvg = (svg: string, environment: RasterEnvironment = browserEnvironment): Promise<Blob> =>
  new Promise((resolve, reject) => {
    const image = environment.createImage()
    const failed = (): void => reject(new Error('The plan could not be drawn as a picture.'))

    image.onload = (): void => {
      const canvas = environment.createCanvas()

      canvas.width = PLAN_IMAGE_WIDTH
      canvas.height = PLAN_IMAGE_HEIGHT

      const context = canvas.getContext('2d')

      if (context === null) {
        failed()

        return
      }

      context.drawImage(image, 0, 0, PLAN_IMAGE_WIDTH, PLAN_IMAGE_HEIGHT)
      canvas.toBlob((blob) => (blob === null || blob.size === 0 ? failed() : resolve(blob)), 'image/png')
    }
    image.onerror = failed
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  })

/** The plan as a PNG, drawn in the light scheme at the fixed size. */
export const renderPlanPng = async (input: PlanImageInput, environment?: RasterEnvironment): Promise<Blob> =>
  rasterizeSvg(await renderPlanSvg(input), environment)

/** How long the frame a print was started from is kept when the browser never says the print is over. */
const PRINT_FRAME_LIFETIME_MS = 60_000

/**
 * Standalone plan SVGs (`renderPlanSvg`) on paper: one per page, landscape,
 * as large as the page allows. They are printed from a frame of their own,
 * so nothing of the app around the drawing — menus, buttons, the dark theme —
 * reaches the paper. `title` is what the browser writes in the page's
 * header and suggests as the file name of a PDF.
 *
 * Returns false when there is nothing to print or the browser gives no frame
 * to print from; the caller then says so.
 */
export const printPlanSvgs = (svgs: readonly string[], title = ''): boolean => {
  const pages = svgs.flatMap((svg) => {
    const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement

    return root.tagName.toLowerCase() === 'svg' ? [root] : []
  })

  if (pages.length === 0) {
    return false
  }

  const frame = document.createElement('iframe')

  frame.setAttribute('aria-hidden', 'true')
  frame.setAttribute('tabindex', '-1')
  frame.setAttribute('data-plan-print-frame', '')
  frame.style.cssText = 'position: fixed; left: -100000px; top: 0; width: 0; height: 0; border: 0;'
  document.body.appendChild(frame)

  const target = frame.contentWindow
  const page = frame.contentDocument

  if (target === null || page === null) {
    frame.remove()

    return false
  }

  page.title = title

  const style = page.createElement('style')

  style.textContent = [
    '@page { size: landscape; margin: 10mm; }',
    'html, body { margin: 0; padding: 0; background: #fff; }',
    'svg { display: block; width: 100%; height: auto; max-height: 100vh; break-after: page; }',
    'svg:last-child { break-after: auto; }',
  ].join('\n')
  page.head.appendChild(style)

  for (const root of pages) {
    // The picture keeps its own numbers (`viewBox`) and fills the page it is on.
    root.removeAttribute('width')
    root.removeAttribute('height')
    page.body.appendChild(page.importNode(root, true))
  }

  let removed = false
  const remove = (): void => {
    if (!removed) {
      removed = true
      frame.remove()
    }
  }

  target.addEventListener('afterprint', remove, { once: true })
  window.setTimeout(remove, PRINT_FRAME_LIFETIME_MS)

  target.focus()
  target.print()

  return true
}
