/**
 * Hva får plass i headerraden (SIGN-2188)?
 *
 * Menypunktene er innhold (nettsidens Navigasjon i admin), og knappene til
 * høyre har tekster som er lengre på noen språk enn andre. En fast
 * skjermbredde kan derfor ikke avgjøre hva som får plass; det gjør målingen
 * her. Rekkefølgen når det blir trangt:
 *
 * 1. Menyraden viker for menyknappen, også på brede skjermer.
 * 2. Ordet i logoen viker for symbolet (som med firmablokken, SIGN-537/561).
 *
 * Alle bredder er naturlige bredder, regnet med hele logoen og uavhengige av
 * hva som vises akkurat nå. Ellers ville svaret vippe fram og tilbake: skjult
 * rad gir plass, og plass gir rad.
 */
export type HeaderRowMeasure = {
  /** Plassen i headerraden: innerbredden uten polstring. */
  row: number
  /** Menyradens naturlige bredde, alle punkter på én linje. */
  nav: number
  /** Alt annet i raden (merkevare med hele logoen, firmablokk, menyene til høyre), uten menyknappen. */
  others: number
  /** Menyknappen med mellomrommet foran, slik den står når raden er lagt bort. */
  burger: number
  /** Mellomrommet mellom elementene i raden. */
  gap: number
  /** Antall elementer i raden uten menyraden, mellomrommet medregnet. */
  items: number
}

export type HeaderRowFit = {
  /** Menyraden får plass; ellers viser headeren menyknappen. */
  nav: boolean
  /** Hele logoen får plass; ellers viser headeren bare symbolet. */
  brand: boolean
}

/** Bredder kommer som desimaltall; en halv piksel er avrunding, ikke overflyt. */
const TOLERANCE = 0.5

export function headerNavFits({ row, nav, others, gap, items }: Omit<HeaderRowMeasure, 'burger'>): boolean {
  const needed = others + nav + gap * items
  return needed <= row + TOLERANCE
}

export function headerRowFit(measure: HeaderRowMeasure): HeaderRowFit {
  if (measure.nav > 0 && headerNavFits(measure)) return { nav: true, brand: true }

  const needed = measure.others + measure.burger + measure.gap * Math.max(0, measure.items - 1)
  return { nav: false, brand: needed <= measure.row + TOLERANCE }
}

export type HeaderElements = {
  inner: HTMLElement
  /** Menyraden, eller null når flaten ikke har menypunkter. */
  nav: HTMLElement | null
  end: HTMLElement | null
  burger: HTMLElement | null
  /** Logoen i sin helhet og som symbol, når headeren viser sin egen merkevare. */
  brand: HTMLElement | null
  fullLogo: HTMLElement | null
  compactLogo: HTMLElement | null
}

const width = (element: HTMLElement) => element.getBoundingClientRect().width

/**
 * Måler headerraden i nettleseren. `nav` er null når menyraden ikke er lagt
 * ut (under mobilbrytepunktet gjelder skjermbredden), `brand` er null når
 * hele logoens bredde ikke er kjent (egen merkevare i `#brand`).
 * `fullLogoRatio` er hele logoens bredde delt på høyden, målt sist den var
 * synlig.
 */
export function measureHeaderRow(
  elements: HeaderElements,
  fullLogoRatio: number | null,
): { nav: boolean | null; brand: boolean | null } {
  const { inner, nav, end, burger, brand, fullLogo, compactLogo } = elements
  const view = inner.ownerDocument.defaultView
  if (!view) return { nav: null, brand: null }

  const style = view.getComputedStyle(inner)
  const row = inner.clientWidth - (parseFloat(style.paddingLeft) || 0) - (parseFloat(style.paddingRight) || 0)
  const gap = parseFloat(style.columnGap) || 0

  // Hele logoens bredde i dag: den synlige logoen byttes ut med hele.
  let brandExtra: number | null = 0
  if (brand && fullLogo && compactLogo) {
    const visible = width(fullLogo) > 0 ? fullLogo : compactLogo
    const height = visible.getBoundingClientRect().height
    brandExtra = fullLogoRatio !== null && height > 0 ? fullLogoRatio * height - width(visible) : null
  }

  let others = 0
  let burgerWidth = 0
  let items = 0

  for (const child of Array.from(inner.children) as HTMLElement[]) {
    if (child === nav) continue

    const childStyle = view.getComputedStyle(child)
    if (childStyle.display === 'none' || childStyle.position === 'absolute') continue

    items += 1

    // Mellomrommet tar det som er til overs og har ingen egen bredde.
    if (child.classList.contains('nk-header__spacer')) continue

    // Naturlig bredde: det som er krympet eller klippet telles med hele
    // innholdet sitt, så svaret ikke avhenger av hva som vises akkurat nå.
    let childWidth = Math.max(width(child), child.scrollWidth)

    if (child === brand && brandExtra !== null) childWidth += brandExtra

    // Firmablokken ved merkevaren krymper før menyraden (SIGN-561): navnet
    // trunkeres, logoen står. Den telles derfor bare med logoen, som er
    // kvadratisk og like høy som blokken.
    if (child.classList.contains('nk-header__tenant')) {
      childWidth = Math.min(childWidth, child.getBoundingClientRect().height)
    }

    // Menyknappen står bare der når raden er lagt bort; den telles for seg.
    if (child === end && burger) {
      const shown = width(burger)
      if (shown > 0) {
        burgerWidth = shown + (parseFloat(childStyle.columnGap) || 0)
        childWidth -= burgerWidth
      }
    }

    others += childWidth
  }

  // Når raden vises, er menyknappen borte og bredden ukjent. Får raden ikke
  // plass lenger, legges den bort, knappen kommer fram, og neste måling
  // (headeren følger størrelsen sin) avgjør logoen med knappen medregnet.
  const navShown = nav !== null && view.getComputedStyle(nav).display !== 'none'

  const fit = headerRowFit({ row, nav: navShown ? nav.scrollWidth : 0, others, burger: burgerWidth, gap, items })

  return { nav: navShown ? fit.nav : null, brand: brandExtra === null ? null : fit.brand }
}
