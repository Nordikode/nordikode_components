// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  PLAN_IMAGE_HEIGHT,
  PLAN_IMAGE_MAGNIFICATION,
  PLAN_IMAGE_WIDTH,
  printPlanSvgs,
  rasterizeSvg,
  renderPlanPng,
  renderPlanSvg,
  type PlanImageInput,
  type RasterEnvironment,
} from '../../src/floor-plan/planImage'
import { sketchMarks } from '../../src/floor-plan/sketchMarks'
import { buildVuetifyThemes, cssVariables, signTheme, sketchTheme } from '../../src/tokens'
import { sketch, untouchedSketch } from './support/sketchFixture'

// A plan as a picture (SIGN-2048): «Download as picture» and «Print» in
// every app that shows a drawing. The same drawing the page shows, copied
// into one standalone SVG of a fixed size — always in the light scheme of
// the theme the app gives — and drawn on a canvas as PNG, or printed from a
// frame of its own. Moved here from Nordikode Sketch, where it made the
// files «Send to the project» delivered.

const current = sketch()

const after = (overrides: Partial<PlanImageInput> = {}): PlanImageInput => ({
  rooms: current.rooms,
  marks: sketchMarks(current),
  heading: 'Kjøkken og bad – after',
  legend: [
    { tone: 'added', label: 'New', count: 1 },
    { tone: 'moved', label: 'Moved', count: 1 },
    { tone: 'changed', label: 'Changed', count: 0 },
    { tone: 'removed', label: 'Removed', count: 1 },
  ],
  locale: 'en',
  theme: sketchTheme,
  ...overrides,
})

const parse = (svg: string): Document => new DOMParser().parseFromString(svg, 'image/svg+xml')

/** `#rrggbb` as the browser writes a colour: `rgb(r, g, b)`. */
const rgb = (hex: string): string => `rgb(${[1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16)).join(', ')})`

const light = buildVuetifyThemes(sketchTheme)[sketchTheme.vuetifyThemeName]!.colors as Record<string, string>
const dark = buildVuetifyThemes(sketchTheme)[`${sketchTheme.vuetifyThemeName}Dark`]!.colors as Record<string, string>

/** The page in dark mode: the dark tokens on the root, as the app sets them. */
const goDark = (): void => {
  document.documentElement.classList.add('nk-dark')

  for (const [name, value] of Object.entries(cssVariables(sketchTheme.dark))) {
    document.documentElement.style.setProperty(name, value)
  }
}

afterEach(() => {
  document.documentElement.classList.remove('nk-dark')
  document.documentElement.removeAttribute('style')
  vi.restoreAllMocks()
})

describe('the plan as a standalone SVG', () => {
  it('has the fixed size, whatever the rooms are', async () => {
    for (const input of [after(), after({ rooms: untouchedSketch().rooms.slice(0, 1), marks: null, legend: [] })]) {
      const root = parse(await renderPlanSvg(input)).documentElement

      expect(root.tagName).toBe('svg')
      expect(root.getAttribute('width')).toBe(String(PLAN_IMAGE_WIDTH))
      expect(root.getAttribute('height')).toBe(String(PLAN_IMAGE_HEIGHT))
      expect(root.getAttribute('viewBox')).toBe(`0 0 ${PLAN_IMAGE_WIDTH} ${PLAN_IMAGE_HEIGHT}`)
    }

    expect(PLAN_IMAGE_WIDTH).toBe(1600)
    expect(PLAN_IMAGE_HEIGHT).toBe(1200)
  })

  it('is not empty: the heading, the drawing with every room, and the marks of what is changed', async () => {
    const svg = await renderPlanSvg(after())
    const root = parse(svg).documentElement
    const drawing = root.querySelector('svg')

    expect(root.querySelector('text')?.textContent).toBe('Kjøkken og bad – after')
    expect(drawing).not.toBeNull()
    // The three floors of the fixture.
    expect(drawing!.querySelectorAll('polygon').length).toBeGreaterThanOrEqual(3)
    // The room names and the measurements, written the way the language does.
    expect(svg).toContain('Kjøkken')
    expect(svg).toContain('m²')
    // The wall that was removed is drawn where it stood — the plan without marks has fewer pieces.
    const plain = await renderPlanSvg(after({ marks: null, legend: [] }))

    expect(svg.length).toBeGreaterThan(plain.length)
  })

  it('fits the drawing into the area between the heading and the legend, keeping its own numbers', async () => {
    const drawing = parse(await renderPlanSvg(after())).documentElement.querySelector('svg')!

    expect(drawing.getAttribute('viewBox')).toMatch(/^0 0 \d+(\.\d+)? \d+(\.\d+)?$/)
    expect(drawing.getAttribute('preserveAspectRatio')).toBe('xMidYMid meet')
    expect(Number(drawing.getAttribute('x'))).toBeGreaterThan(0)
    expect(Number(drawing.getAttribute('x')) + Number(drawing.getAttribute('width'))).toBeLessThan(PLAN_IMAGE_WIDTH)
    expect(Number(drawing.getAttribute('y')) + Number(drawing.getAttribute('height'))).toBeLessThan(PLAN_IMAGE_HEIGHT)
  })

  it('names in the legend only the marks there are any of, with how many', async () => {
    const svg = await renderPlanSvg(after())

    expect(svg).toContain('>New 1<')
    expect(svg).toContain('>Moved 1<')
    expect(svg).toContain('>Removed 1<')
    expect(svg).not.toContain('Changed')

    // A plan without marks — the «before» — has no legend.
    const before = parse(await renderPlanSvg(after({ marks: null, legend: [] }))).documentElement

    expect([...before.children].filter((child) => child.tagName === 'line')).toHaveLength(0)
  })

  it('needs no stylesheet: no class and no variable is left in it', async () => {
    const svg = await renderPlanSvg(after())

    expect(svg).not.toMatch(/\sclass="/)
    expect(svg).not.toContain('var(--')
    expect(svg).not.toMatch(/\sdata-[a-z-]+="/)
  })

  it('is the same every time', async () => {
    expect(await renderPlanSvg(after())).toBe(await renderPlanSvg(after()))
  })

  it('is light whatever the theme of the page is: both themes give the light picture', async () => {
    const inLight = await renderPlanSvg(after())

    goDark()

    const inDark = await renderPlanSvg(after())

    expect(inDark).toBe(inLight)
    // The surface and the ink are the light theme's own — never the dark one's.
    expect(inDark).toContain(`fill: ${rgb(light.surface!)}`)
    expect(inDark).toContain(`fill: ${rgb(light['on-surface']!)}`)
    expect(inDark).not.toContain(rgb(dark.surface!))
    expect(inDark).toContain(cssVariables(sketchTheme.light)['--nk-text-secondary']!)
    expect(cssVariables(sketchTheme.dark)['--nk-text-secondary']).not.toBe(cssVariables(sketchTheme.light)['--nk-text-secondary'])
  })

  it('draws off screen in the light theme, and leaves nothing behind on the page', async () => {
    const hosts: HTMLElement[] = []
    const append = document.body.appendChild.bind(document.body)

    vi.spyOn(document.body, 'appendChild').mockImplementation(<T extends Node>(node: T): T => {
      if (node instanceof HTMLElement && node.hasAttribute('data-plan-image-host')) {
        hosts.push(node)
      }

      return append(node)
    })

    goDark()
    await renderPlanSvg(after())

    expect(hosts).toHaveLength(1)
    expect(hosts[0]!.classList.contains(`v-theme--${sketchTheme.vuetifyThemeName}`)).toBe(true)
    expect(hosts[0]!.getAttribute('aria-hidden')).toBe('true')
    expect(hosts[0]!.style.getPropertyValue('--nk-text-secondary')).toBe(cssVariables(sketchTheme.light)['--nk-text-secondary'])
    expect(document.querySelector('[data-plan-image-host]')).toBeNull()
  })

  it('a sketch without rooms gives the heading alone', async () => {
    const root = parse(await renderPlanSvg(after({ rooms: [], marks: null, legend: [] }))).documentElement

    expect(root.getAttribute('width')).toBe(String(PLAN_IMAGE_WIDTH))
    expect(root.querySelector('text')?.textContent).toBe('Kjøkken og bad – after')
    expect(root.querySelector('svg')).toBeNull()
  })
})

// SIGN-2054: the map that goes along with a snapshot of the 3D view. The one
// who reads it should see where the walls, the openings and the objects are —
// and nothing to read: a name or a measurement in the map would be drawn into
// the picture.
describe('a map without words (plain)', () => {
  const map = (overrides: Partial<PlanImageInput> = {}): PlanImageInput => after({ marks: null, legend: [], plain: true, ...overrides })

  it('has the rooms — floors, walls, openings and objects — and not one text', async () => {
    const svg = await renderPlanSvg(map())
    const root = parse(svg).documentElement
    const drawing = root.querySelector('svg')

    expect(root.getAttribute('width')).toBe(String(PLAN_IMAGE_WIDTH))
    expect(root.getAttribute('height')).toBe(String(PLAN_IMAGE_HEIGHT))
    expect(drawing).not.toBeNull()
    expect(drawing!.querySelectorAll('polygon').length).toBeGreaterThanOrEqual(3)
    expect(root.querySelectorAll('text')).toHaveLength(0)
    expect(root.querySelectorAll('tspan')).toHaveLength(0)
    expect(root.querySelectorAll('title')).toHaveLength(0)
    // Neither the heading, a room's name nor a measurement.
    expect(svg).not.toContain('Kjøkken')
    expect(svg).not.toContain('m²')
    expect(root.textContent?.trim()).toBe('')
  })

  it('has the same walls, openings and objects as the picture with words — only the words are gone', async () => {
    const shapes = (svg: string): Record<string, number> => {
      const drawing = parse(svg).documentElement.querySelector('svg')!

      return Object.fromEntries(['polygon', 'line', 'path', 'rect', 'circle'].map((tag) => [tag, drawing.querySelectorAll(tag).length]))
    }

    expect(shapes(await renderPlanSvg(map()))).toEqual(shapes(await renderPlanSvg(after({ marks: null, legend: [] }))))
  })

  it('fills the picture: the room the heading and the legend had goes to the drawing', async () => {
    const withWords = parse(await renderPlanSvg(after())).documentElement.querySelector('svg')!
    const plain = parse(await renderPlanSvg(map({ legend: after().legend }))).documentElement
    const drawing = plain.querySelector('svg')!

    expect(Number(drawing.getAttribute('y'))).toBeLessThan(Number(withWords.getAttribute('y')))
    expect(Number(drawing.getAttribute('height'))).toBeGreaterThan(Number(withWords.getAttribute('height')))
    // A legend that is given is not drawn either.
    expect([...plain.children].filter((child) => child.tagName === 'line')).toHaveLength(0)
  })

  it('is off by default: the picture for downloads is as before', async () => {
    expect(await renderPlanSvg(after({ plain: false }))).toBe(await renderPlanSvg(after()))
    expect(await renderPlanSvg(after())).toContain('Kjøkken')
  })

  it('goes all the way to a PNG', async () => {
    const { environment, image } = fakeEnvironment()
    const blob = await renderPlanPng(map(), environment)

    expect(blob.type).toBe('image/png')
    expect(decodeURIComponent(image._src.split(',')[1]!)).toBe(await renderPlanSvg(map()))
  })
})

/** A canvas and an image that do what the browser's do, as far as the helper asks. */
const fakeEnvironment = (options: { loads?: boolean; context?: boolean; blob?: Blob | null } = {}) => {
  const drawImage = vi.fn()
  const canvas = {
    width: 0,
    height: 0,
    getContext: vi.fn(() => (options.context === false ? null : { drawImage })),
    toBlob: vi.fn((done: (blob: Blob | null) => void, _type?: string) => done(options.blob === undefined ? new Blob(['png-bytes'], { type: 'image/png' }) : options.blob)),
  }
  const image = { onload: null as null | (() => void), onerror: null as null | (() => void), _src: '' }

  Object.defineProperty(image, 'src', {
    get: () => image._src,
    set: (value: string) => {
      image._src = value
      queueMicrotask(() => (options.loads === false ? image.onerror?.() : image.onload?.()))
    },
  })

  const environment: RasterEnvironment = { createImage: () => image as never, createCanvas: () => canvas as never }

  return { environment, canvas, image, drawImage }
}

describe('the SVG as a PNG', () => {
  it('is drawn on a canvas of the fixed size and read as PNG', async () => {
    const { environment, canvas, image, drawImage } = fakeEnvironment()

    const blob = await rasterizeSvg('<svg xmlns="http://www.w3.org/2000/svg"/>', environment)

    expect(canvas.width).toBe(PLAN_IMAGE_WIDTH)
    expect(canvas.height).toBe(PLAN_IMAGE_HEIGHT)
    expect(drawImage).toHaveBeenCalledWith(image, 0, 0, PLAN_IMAGE_WIDTH, PLAN_IMAGE_HEIGHT)
    expect(canvas.toBlob.mock.calls[0]![1]).toBe('image/png')
    expect(blob.type).toBe('image/png')
    expect(blob.size).toBeGreaterThan(0)
    // The SVG is given to the image as it is — nothing is fetched.
    expect(image._src.startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true)
    expect(decodeURIComponent(image._src.split(',')[1]!)).toBe('<svg xmlns="http://www.w3.org/2000/svg"/>')
  })

  it('fails when the browser cannot draw it — never an empty file', async () => {
    await expect(rasterizeSvg('<svg/>', fakeEnvironment({ loads: false }).environment)).rejects.toThrow()
    await expect(rasterizeSvg('<svg/>', fakeEnvironment({ context: false }).environment)).rejects.toThrow()
    await expect(rasterizeSvg('<svg/>', fakeEnvironment({ blob: null }).environment)).rejects.toThrow()
    await expect(rasterizeSvg('<svg/>', fakeEnvironment({ blob: new Blob([]) }).environment)).rejects.toThrow()
  })

  it('the plan goes all the way: the light SVG of the fixed size, then the PNG', async () => {
    const { environment, image, canvas } = fakeEnvironment()

    goDark()

    const blob = await renderPlanPng(after(), environment)
    const svg = decodeURIComponent(image._src.split(',')[1]!)

    expect(blob.size).toBeGreaterThan(0)
    expect(canvas.width).toBe(PLAN_IMAGE_WIDTH)
    expect(svg).toBe(await renderPlanSvg(after()))
    expect(svg).toContain(`fill: ${rgb(light.surface!)}`)
  })
})

describe('the app gives the theme and the size of the texts', () => {
  const signLight = buildVuetifyThemes(signTheme)[signTheme.vuetifyThemeName]!.colors as Record<string, string>

  it('the picture has the colours of the theme it is given — Sign in Sign, Sketch in Sketch', async () => {
    const inSign = await renderPlanSvg(after({ theme: signTheme }))
    const inSketch = await renderPlanSvg(after({ theme: sketchTheme }))

    // The «moved» mark of the legend is drawn in the product's own action colour.
    expect(signLight.primary).not.toBe(light.primary)
    expect(inSign).toContain(rgb(signLight.primary!))
    expect(inSign).not.toContain(rgb(light.primary!))
    expect(inSketch).toContain(rgb(light.primary!))
    expect(inSketch).not.toContain(rgb(signLight.primary!))
  })

  it('draws off screen under the given theme’s own class and light tokens', async () => {
    const hosts: HTMLElement[] = []
    const append = document.body.appendChild.bind(document.body)

    vi.spyOn(document.body, 'appendChild').mockImplementation(<T extends Node>(node: T): T => {
      if (node instanceof HTMLElement && node.hasAttribute('data-plan-image-host')) {
        hosts.push(node)
      }

      return append(node)
    })

    goDark()
    await renderPlanSvg(after({ theme: signTheme }))

    expect(hosts).toHaveLength(1)
    expect(hosts[0]!.classList.contains(`v-theme--${signTheme.vuetifyThemeName}`)).toBe(true)
    expect(hosts[0]!.style.getPropertyValue('--nk-text-secondary')).toBe(cssVariables(signTheme.light)['--nk-text-secondary'])
  })

  it('draws texts and lines twice their size on a screen unless the app says otherwise', async () => {
    const standard = await renderPlanSvg(after())
    const screenSize = await renderPlanSvg(after({ magnification: 1 }))

    expect(PLAN_IMAGE_MAGNIFICATION).toBe(2)
    expect(standard).toBe(await renderPlanSvg(after({ magnification: PLAN_IMAGE_MAGNIFICATION })))
    // The drawing leaves more air around the plan and draws wider lines when it is magnified: another picture.
    expect(screenSize).not.toBe(standard)
    expect(await renderPlanSvg(after({ magnification: 3 }))).not.toBe(standard)
  })
})

describe('the plan on paper', () => {
  const frames = (): HTMLIFrameElement[] => [...document.querySelectorAll<HTMLIFrameElement>('iframe[data-plan-print-frame]')]

  /** happy-dom's frame has no printer: the call is counted instead. */
  const watchPrint = () => {
    const print = vi.fn()
    const append = document.body.appendChild.bind(document.body)

    vi.spyOn(document.body, 'appendChild').mockImplementation(<T extends Node>(node: T): T => {
      const appended = append(node)

      if (node instanceof HTMLIFrameElement && node.contentWindow !== null) {
        Object.defineProperty(node.contentWindow, 'print', { configurable: true, value: print })
      }

      return appended
    })

    return print
  }

  afterEach(() => {
    vi.useRealTimers()
    frames().forEach((frame) => frame.remove())
  })

  it('prints every picture from a frame of its own, one per page, under the title', async () => {
    const print = watchPrint()
    const before = await renderPlanSvg(after({ marks: null, legend: [], heading: 'Bad – before' }))
    const now = await renderPlanSvg(after({ heading: 'Bad – after' }))

    expect(printPlanSvgs([before, now], 'Bad')).toBe(true)

    const [frame] = frames()
    const page = frame!.contentDocument!

    expect(frames()).toHaveLength(1)
    expect(frame!.getAttribute('aria-hidden')).toBe('true')
    expect(page.title).toBe('Bad')
    expect(page.body.querySelectorAll(':scope > svg')).toHaveLength(2)
    expect(page.body.textContent).toContain('Bad – before')
    expect(page.body.textContent).toContain('Bad – after')
    // The pictures keep their numbers and fill the page they are on.
    expect(page.body.querySelector('svg')!.getAttribute('viewBox')).toBe(`0 0 ${PLAN_IMAGE_WIDTH} ${PLAN_IMAGE_HEIGHT}`)
    expect(page.body.querySelector('svg')!.hasAttribute('width')).toBe(false)
    expect(page.head.querySelector('style')!.textContent).toContain('break-after: page')
    expect(print).toHaveBeenCalledTimes(1)
  })

  it('takes the frame away when the print is over — or after a while when the browser never says so', async () => {
    watchPrint()

    const svg = await renderPlanSvg(after())

    printPlanSvgs([svg])
    frames()[0]!.contentWindow!.dispatchEvent(new Event('afterprint'))
    expect(frames()).toHaveLength(0)

    vi.useFakeTimers()
    printPlanSvgs([svg])
    expect(frames()).toHaveLength(1)
    vi.advanceTimersByTime(60_000)
    expect(frames()).toHaveLength(0)
  })

  it('prints nothing when there is nothing to print', () => {
    const print = watchPrint()

    expect(printPlanSvgs([])).toBe(false)
    expect(printPlanSvgs(['not a picture'])).toBe(false)
    expect(frames()).toHaveLength(0)
    expect(print).not.toHaveBeenCalled()
  })
})
