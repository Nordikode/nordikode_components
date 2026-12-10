// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, createSSRApp, h, nextTick, type App } from 'vue'
import { renderToString } from 'vue/server-renderer'

// Menyraden i headeren vises bare når den får plass (SIGN-2188): menyen er
// innhold, så et nytt punkt i admin skal gi menyknappen, ikke en header som
// flyter utenfor skjermen. happy-dom har ingen layout, så avgjørelsen er en
// ren funksjon, og komponenttesten styrer målingen selv.

const measured = vi.hoisted(() => ({ value: null as boolean | null, brand: null as boolean | null }))

vi.mock('../src/web/headerNavFit', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/web/headerNavFit')>()
  return { ...actual, measureHeaderRow: () => ({ nav: measured.value, brand: measured.brand }) }
})

const { headerNavFits, headerRowFit } = await import('../src/web/headerNavFit')
const { default: AppHeader } = await import('../src/web/AppHeader.vue')

describe('får menyraden plass', () => {
  // Nettsiden på 720 px: logo 113, «Logg inn» og «Prøv Sign gratis» med
  // temaknapp 292, fem punkter 330, tre mellomrom à 20 (logo, meny,
  // mellomrommet, knappene). 113 + 330 + 292 + 3 × 20 = 795 > 680.
  it('sier nei når punktene og knappene er bredere enn raden', () => {
    expect(headerNavFits({ row: 680, nav: 330, others: 405, gap: 20, items: 3 })).toBe(false)
  })

  it('sier ja når alt får plass, også helt på kanten', () => {
    expect(headerNavFits({ row: 1000, nav: 330, others: 405, gap: 20, items: 3 })).toBe(true)
    expect(headerNavFits({ row: 795, nav: 330, others: 405, gap: 20, items: 3 })).toBe(true)
    // Desimalbredder: en halv piksel er avrunding, ikke overflyt.
    expect(headerNavFits({ row: 794.6, nav: 330, others: 405, gap: 20, items: 3 })).toBe(true)
    expect(headerNavFits({ row: 794, nav: 330, others: 405, gap: 20, items: 3 })).toBe(false)
  })

  it('teller ett mellomrom per element ved siden av menyraden', () => {
    expect(headerNavFits({ row: 100, nav: 100, others: 0, gap: 20, items: 0 })).toBe(true)
    expect(headerNavFits({ row: 100, nav: 80, others: 0, gap: 20, items: 1 })).toBe(true)
    expect(headerNavFits({ row: 100, nav: 81, others: 0, gap: 20, items: 1 })).toBe(false)
  })
})

describe('hva som viker når det blir trangt', () => {
  // Fransk telefon, 360 px: hele logoen 88, temaknapp og «Essayez Sign
  // gratuitement» 213, menyknappen 38, to mellomrom à 12 (logo,
  // mellomrommet, knappene). 88 + 213 + 38 + 2 × 12 = 363 > 336.
  const phone = { row: 336, nav: 0, others: 88 + 213, burger: 38, gap: 12, items: 3 }

  it('lar menyraden vike først, og beholder hele logoen når knappene får plass', () => {
    expect(headerRowFit({ row: 680, nav: 330, others: 405, burger: 38, gap: 20, items: 3 })).toEqual({ nav: false, brand: true })
  })

  it('lar ordet i logoen vike når ikke engang knappene får plass', () => {
    expect(headerRowFit(phone)).toEqual({ nav: false, brand: false })
    expect(headerRowFit({ ...phone, row: 363 })).toEqual({ nav: false, brand: true })
  })

  it('viser alt når menyraden får plass', () => {
    expect(headerRowFit({ row: 1200, nav: 330, others: 405, burger: 0, gap: 20, items: 3 })).toEqual({ nav: true, brand: true })
  })
})

const labels = { navigation: 'Hovedmeny', menu: 'Åpne menyen' }
const nav = [
  { key: 'home', label: 'Hjem', href: '/' },
  { key: 'careers', label: 'Karriere', href: '/careers' },
]

let app: App | null = null
let host: HTMLElement | null = null

async function mountHeader() {
  host = document.createElement('div')
  document.body.appendChild(host)
  app = createApp({
    render: () =>
      h(AppHeader, { labels, nav }, {
        'drawer-actions': () => h('a', { href: '/login', class: 'drawer-login' }, 'Logg inn'),
      }),
  })
  app.mount(host)
  await nextTick()
  return host.querySelector<HTMLElement>('.nk-header')!
}

afterEach(() => {
  app?.unmount()
  host?.remove()
  app = null
  host = null
  measured.value = null
  measured.brand = null
})

describe('headeren etter målingen', () => {
  it('legger bort raden og viser menyknappen når den ikke får plass', async () => {
    measured.value = false
    const header = await mountHeader()

    expect(header.classList.contains('nk-header--nav-collapsed')).toBe(true)
    expect(header.classList.contains('nk-header--nav-fits')).toBe(false)
  })

  it('viser raden når den får plass', async () => {
    measured.value = true
    const header = await mountHeader()

    expect(header.classList.contains('nk-header--nav-fits')).toBe(true)
    expect(header.classList.contains('nk-header--nav-collapsed')).toBe(false)
  })

  it('viser bare symbolet i logoen når hele logoen ikke får plass', async () => {
    measured.value = false
    measured.brand = false
    const header = await mountHeader()

    expect(header.classList.contains('nk-header--brand-compact')).toBe(true)
  })

  it('lar skjermbredden avgjøre så lenge raden ikke er målt', async () => {
    const header = await mountHeader()

    expect(header.classList.contains('nk-header--nav-fits')).toBe(false)
    expect(header.classList.contains('nk-header--nav-collapsed')).toBe(false)
    expect(header.classList.contains('nk-header--brand-compact')).toBe(false)
  })

  it('slipper logoen fri til å krympe bare til headeren har målt seg selv', async () => {
    // Serveren kan ikke måle: første bilde lar logoen krympe og har ingen
    // avgjørelse om raden, så knappene til høyre aldri skyves ut.
    const html = await renderToString(createSSRApp({ render: () => h(AppHeader, { labels, nav }) }))
    expect(html).toContain('nk-header--unmeasured')
    expect(html).not.toContain('nk-header--nav-collapsed')

    // Montert betyr målt: klassen for første bilde er borte.
    const header = await mountHeader()
    expect(header.classList.contains('nk-header--unmeasured')).toBe(false)
  })

  it('måler på nytt når en del av raden endrer størrelse, også logoen som lastes sent', async () => {
    const observers: { callback: ResizeObserverCallback; elements: Set<Element> }[] = []
    vi.stubGlobal(
      'ResizeObserver',
      class {
        elements = new Set<Element>()
        constructor(public callback: ResizeObserverCallback) {
          observers.push(this)
        }
        observe(element: Element) {
          this.elements.add(element)
        }
        unobserve(element: Element) {
          this.elements.delete(element)
        }
        disconnect() {
          this.elements.clear()
        }
      },
    )
    try {
      measured.value = true
      const header = await mountHeader()
      expect(header.classList.contains('nk-header--nav-fits')).toBe(true)

      const observer = observers[0]!
      expect(observer.elements.has(header.querySelector('.nk-header__brand')!)).toBe(true)

      // Logoen er lastet og raden får ikke lenger plass.
      measured.value = false
      observer.callback([], observer as unknown as ResizeObserver)
      await new Promise((resolve) => requestAnimationFrame(resolve))
      await nextTick()

      expect(header.classList.contains('nk-header--nav-collapsed')).toBe(true)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('viser det som viker fra raden nederst i menyen bak menyknappen', async () => {
    measured.value = false
    const header = await mountHeader()

    expect(header.querySelector('.drawer-login')).toBeNull()

    header.querySelector<HTMLButtonElement>('.nk-header__burger')!.click()
    await nextTick()

    const drawer = header.querySelector('.nk-header__drawer')!
    const rows = Array.from(drawer.querySelectorAll('a')).map((link) => link.textContent?.trim())
    expect(rows).toEqual(['Hjem', 'Karriere', 'Logg inn'])
  })
})
