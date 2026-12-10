<script setup lang="ts">
/**
 * Selve app-headeren for webflatene (nettsiden, admin, konto-appen,
 * company-appen …). Menyene (`AccountIdentityMenu`, `TenantSwitcherMenu`,
 * `AppLauncherMenu`, `ThemeToggle`) var delt fra før — denne komponenten
 * deler resten: skallet, merkevaren, navigasjonen og mobilatferden, slik at
 * flatene slutter å sprike i høyde, bredde, z-index og burger-oppførsel.
 *
 * Ren presentasjon: nav-punkter, etiketter og aktiv sti kommer som props;
 * verts-appen komponerer menyene sine i `#menus`-sloten (datakildene er
 * ulike per app) og kan overstyre lenkerendringen per punkt via `#nav-item`
 * (Inertia `Link`, `RouterLink`, …) — default er en vanlig `<a>`.
 *
 * Standardrekkefølgen (dokumentert i design systemet):
 * merkevare (hele logoen via `brand`, SIGN-641, + produktsymbol/`#brand-suffix`
 * for produkter uten egen logo) → tynn skillestrek →
 * firmablokken i `#tenant` (`TenantSwitcherMenu variant="block"`: logo og
 * fullt firmanavn, klikk åpner firmabyttet — SIGN-561) → navigasjon → …
 * → `#actions` → ThemeToggle → NotificationBellMenu → AppLauncherMenu →
 * AccountIdentityMenu → burger. Venstre side sier hvor brukeren er
 * (merkevare, produkt, firma); høyre side er brukerens egne verktøy.
 * Et produkt kan i stedet legge firmablokken i `#menus` rett før
 * kontomenyen (`align="end"`, Sign — SIGN-683): firma og bruker står da
 * sammen ved høyre kant, og `#tenant` står tom.
 *
 * Tema: verts-appens web-designtokens (`--color-*`, `--radius-*`) og
 * aksentkontrakten (SIGN-904): `--nk-chrome-accent` er aksentfargen (fylte
 * flater, 12 %-tinter, ulest-prikk), `--nk-chrome-accent-ink` er aksenten
 * brukt som tekst/ikon på lys tint (menyene — verts-appene setter den lik
 * aksenten), og `--nk-chrome-on-accent` er teksten på en fylt aksentflate
 * (knappen i NkSignedOutDialog). Aldri bruk `-ink` på fylt aksent.
 * z-index styres av `--nk-chrome-z`: pakka setter 50 på `html` (uscopet
 * blokk under), verts-appen overstyrer på `:root`. Ikke stol på fallbacken i
 * `var()` alene — i Chrome 152 ble den til 0, og innhold med `z-index: 0`
 * (kort, knapper) la seg over menypanelene (SIGN-442).
 *
 * Supportøkt (SIGN-1547): med `supportSession` satt står supportbanneret
 * fast over headerraden — hvem det vises som, gjenstående tid, modus,
 * «Gjør endringer» og «Avslutt». Det kan ikke lukkes, og følger med
 * headeren på alle flater. Headeren kaller ikke API: modusbytte og avslutt
 * sendes som `support-session-mode` og `support-session-end`. I en
 * `v-app-bar` med fast høyde legges `useSupportBannerHeight()` til høyden.
 *
 * Menyraden (SIGN-2188): punktene står alltid på én linje, og raden vises
 * bare når den faktisk får plass. Ellers viser headeren menyknappen, også på
 * brede skjermer, for menyen er innhold og kan bli lengre enn skjermen.
 * Raden måles etter at siden er i gang (`headerNavFit.ts`); før det krymper
 * den og klippes, så knappene til høyre aldri skyves ut av bildet. Det som
 * viker fra raden på smale skjermer (nettsidens «Logg inn») legges i
 * `#drawer-actions`, nederst i menyen bak menyknappen.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useSlots, watch, type Component } from 'vue'
import BrandWordmark from './BrandWordmark.vue'
import { measureHeaderRow } from './headerNavFit'
import ProductSymbol from './ProductSymbol.vue'
import SupportSessionBanner from './SupportSessionBanner.vue'
import type {
  AppHeaderSupportSession,
  AppHeaderSupportSessionLabels,
  SupportSessionMode,
} from './SupportSessionBanner.vue'
import type { ProductSymbolKey } from './ProductSymbol.vue'
import type { BrandKey } from './BrandWordmark.vue'

export type AppHeaderNavChild = {
  key: string
  label: string
  href: string
  /** Full sidelast/ekstern lenke — rendres alltid som `<a>`, aldri via `#nav-item`. */
  external?: boolean
  /** Eksplisitt aktiv-overstyring; ellers utledes aktiv av `currentPath`. */
  active?: boolean
}

// Omit: et snitt med `href?: string` alene gjør ikke `href` valgfri — kravet
// fra AppHeaderNavChild vinner, og punkter med children ble avvist (SIGN-1195).
export type AppHeaderNavItem = Omit<AppHeaderNavChild, 'href'> & {
  href?: string
  /** Ett nedtrekksnivå. Punkter med children ignorerer `href`. */
  children?: AppHeaderNavChild[]
}

export type AppHeaderLabels = {
  /** aria-label på `<nav>`-elementet. */
  navigation: string
  /** aria-label på burger-knappen (tilstanden bæres av aria-expanded). */
  menu: string
}

const props = withDefaults(
  defineProps<{
    labels: AppHeaderLabels
    /** Navigasjonspunktene — rendres både som desktop-nav og i burger-skuffen. */
    nav?: AppHeaderNavItem[]
    /** Dit merkevaren lenker. Kan være ekstern (konto-appen → nettsiden). */
    brandHref?: string
    /**
     * Lenkekomponent for merkevaren ved klient-side ruting (Inertia `Link`,
     * `RouterLink`), som i `SectionNav` (SIGN-1496): logoen bytter side uten
     * å laste hele appen på nytt. Standard: `<a>`.
     */
    linkComponent?: Component | string | null
    /** Prop-navnet lenkekomponenten tar målet i: `href` (Inertia) eller `to` (RouterLink). */
    hrefProp?: string
    /**
     * Logoen i headeren (SIGN-641): hele merkevarelogoen fra `BrandWordmark`.
     * Plattformflatene viser `nordikode`; Sign viser sin egen (`sign`).
     * Produkter uten egen logo (Time, backoffice) beholder `nordikode` og
     * legger produktnavnet i `#brand-suffix`.
     */
    brand?: BrandKey
    /** Tilgjengelig navn på logolenken (alt-tekst). Standard følger merkevaren. */
    brandLabel?: string
    /**
     * Produktsymbolet foran produktnavnet i `#brand-suffix` (SIGN-614) —
     * pakkas `ProductSymbol`, så alle apper viser sitt symbol fra samme kilde.
     */
    productSymbol?: ProductSymbolKey | null
    /** Innholdsbredde: full uten tak (standard på alle flater, SIGN-620/643), standard 64rem, wide 72rem. */
    width?: 'standard' | 'wide' | 'full'
    /** Aktiv sti for aktiv-markering (f.eks. `location.pathname`). */
    currentPath?: string | null
    /**
     * Supportøkten nettleseren er i (SIGN-1547), eller null. Satt ⇒
     * supportbanneret vises over headerraden og kan ikke lukkes.
     */
    supportSession?: AppHeaderSupportSession | null
    /** Bannerets tekster på brukerens språk. Utelatte tekster står på kildespråket. */
    supportSessionLabels?: Partial<AppHeaderSupportSessionLabels>
    /** Brukerens UI-språk, som det er — til tidsformatet i banneret. */
    locale?: string | null
  }>(),
  {
    nav: () => [],
    brandHref: '/',
    linkComponent: null,
    hrefProp: 'href',
    brand: 'nordikode',
    brandLabel: undefined,
    productSymbol: null,
    width: 'full',
    currentPath: null,
    supportSession: null,
    supportSessionLabels: () => ({}),
    locale: null,
  },
)

const emit = defineEmits<{
  /** Brukeren ba om lesemodus eller skrivemodus i supportbanneret. */
  'support-session-mode': [mode: SupportSessionMode]
  /** Brukeren trykket «Avslutt» i supportbanneret. */
  'support-session-end': []
}>()

function isActive(item: AppHeaderNavChild | AppHeaderNavItem): boolean {
  if (item.active !== undefined) return item.active
  const path = props.currentPath
  const href = item.href
  if (!path || !href) return false
  if (href === '/') return path === '/'
  return path === href || path.startsWith(`${href}/`)
}

function itemActive(item: AppHeaderNavItem): boolean {
  if (item.children?.length) return item.children.some((child) => isActive(child)) || isActive(item)
  return isActive(item)
}

const slots = useSlots()

/* Nedtrekk (desktop): ett åpent om gangen, lukkes utenfor/Escape. */
const openDropdown = ref<string | null>(null)
const navRoot = ref<HTMLElement | null>(null)

function toggleDropdown(key: string) {
  openDropdown.value = openDropdown.value === key ? null : key
}

/* Burger-skuffen (mobil). */
const drawerOpen = ref(false)
const drawerId = 'nk-header-drawer'

function closeAll() {
  openDropdown.value = null
  drawerOpen.value = false
}

function onDocumentPointerDown(event: PointerEvent) {
  if (openDropdown.value && navRoot.value && !navRoot.value.contains(event.target as Node)) {
    openDropdown.value = null
  }
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && (openDropdown.value || drawerOpen.value)) closeAll()
}

/*
 * Hva får plass i raden (SIGN-2188)? `null` til det er målt: serveren kan
 * ikke måle, under mobilbrytepunktet er menyraden uansett lagt bort, og en
 * egen merkevare i `#brand` har ingen logo å bytte.
 */
const innerRoot = ref<HTMLElement | null>(null)
const endRoot = ref<HTMLElement | null>(null)
const burgerRoot = ref<HTMLElement | null>(null)
const navFits = ref<boolean | null>(null)
const fullBrandFits = ref<boolean | null>(null)
/** Har headeren målt seg selv? Ikke på serveren og ikke før skriptene kjører. */
const measured = ref(false)
/** Hele logoens bredde delt på høyden, målt sist den var synlig. */
let fullLogoRatio: number | null = null

function measureNav() {
  const inner = innerRoot.value
  if (!inner) return
  observeRow(inner)

  const brand = inner.querySelector<HTMLElement>(':scope > .nk-header__brand')
  const fullLogo = brand?.querySelector<HTMLElement>('.nk-header__brand-logo--full') ?? null
  const compactLogo = brand?.querySelector<HTMLElement>('.nk-header__brand-logo--compact') ?? null

  if (fullLogo) {
    const box = fullLogo.getBoundingClientRect()
    if (box.width > 0 && box.height > 0) fullLogoRatio = box.width / box.height
  }

  const fit = measureHeaderRow(
    { inner, nav: navRoot.value, end: endRoot.value, burger: burgerRoot.value, brand, fullLogo, compactLogo },
    fullLogoRatio,
  )

  if (fit.brand !== null) fullBrandFits.value = fit.brand
  if (fit.nav !== null && fit.nav !== navFits.value) {
    navFits.value = fit.nav
    // Får raden plass igjen, er skuffen borte; lukk den så den ikke dukker
    // opp av seg selv neste gang raden legges bort.
    if (fit.nav) drawerOpen.value = false
  }
}

let measureFrame = 0
let resizeObserver: ResizeObserver | null = null
const observed = new Set<Element>()

/*
 * Bredden på skjermen, logoen (et bilde som lastes etter siden), menyene til
 * høyre (lastes etter hvert), punktene (språk, marked) og skriften som lastes
 * sent kan alle endre svaret. Headeren følger derfor raden og hver del i den,
 * også deler som kommer og går med slottene.
 */
function observeRow(inner: HTMLElement) {
  if (!resizeObserver) return
  const current = new Set<Element>([inner, ...Array.from(inner.children)])
  for (const element of observed) {
    if (current.has(element)) continue
    resizeObserver.unobserve(element)
    observed.delete(element)
  }
  for (const element of current) {
    if (observed.has(element)) continue
    resizeObserver.observe(element)
    observed.add(element)
  }
}

function scheduleMeasure() {
  if (measureFrame !== 0) return
  measureFrame = requestAnimationFrame(() => {
    measureFrame = 0
    measureNav()
  })
}

watch([innerRoot, navRoot, endRoot], () => {
  if (resizeObserver) scheduleMeasure()
})

onMounted(() => {
  document.addEventListener('pointerdown', onDocumentPointerDown)
  document.addEventListener('keydown', onKeydown)

  if (typeof ResizeObserver !== 'undefined') resizeObserver = new ResizeObserver(scheduleMeasure)
  // Med en gang, så første bilde etter oppstart er riktig.
  measureNav()
  measured.value = true
  void document.fonts?.ready.then(scheduleMeasure)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocumentPointerDown)
  document.removeEventListener('keydown', onKeydown)
  resizeObserver?.disconnect()
  resizeObserver = null
  observed.clear()
  if (measureFrame !== 0) cancelAnimationFrame(measureFrame)
})

// Navigasjon lukker skuff og nedtrekk (SPA-konsumenter navigerer uten sidelast).
watch(
  () => props.currentPath,
  () => void nextTick(closeAll),
)

const rootClass = computed(() => [
  'nk-header',
  measured.value ? null : 'nk-header--unmeasured',
  slots.tenant ? 'nk-header--tenant' : null,
  navFits.value === true ? 'nk-header--nav-fits' : null,
  navFits.value === false ? 'nk-header--nav-collapsed' : null,
  fullBrandFits.value === false ? 'nk-header--brand-compact' : null,
])

const innerClass = computed(() => [
  'nk-header__inner',
  props.width === 'wide' ? 'nk-header__inner--wide' : null,
  props.width === 'full' ? 'nk-header__inner--full' : null,
])

/** Skuffens flate liste: toppunkter + children (children innrykket). */
const drawerItems = computed(() =>
  props.nav.flatMap((item) => {
    const rows: Array<{ item: AppHeaderNavChild; child: boolean }> = []
    if (item.href && !item.children?.length) rows.push({ item: item as AppHeaderNavChild, child: false })
    for (const child of item.children ?? []) rows.push({ item: child, child: true })
    return rows
  }),
)
</script>

<template>
  <header :class="rootClass">
    <SupportSessionBanner
      v-if="supportSession"
      :session="supportSession"
      :labels="supportSessionLabels"
      :locale="locale"
      @mode="emit('support-session-mode', $event)"
      @end="emit('support-session-end')"
    />
    <div ref="innerRoot" :class="innerClass">
      <slot name="brand" :close="closeAll">
        <component :is="linkComponent ?? 'a'" v-bind="{ [hrefProp]: brandHref }" class="nk-header__brand">
          <!-- Hele logoen (SIGN-641); med firmablokk på smale mobiler vises kun
               symbolet så firmanavnet får plass (SIGN-561). -->
          <BrandWordmark
            :brand="brand"
            variant="lockup"
            :alt="brandLabel"
            class="nk-header__brand-logo nk-header__brand-logo--full"
          />
          <BrandWordmark
            :brand="brand"
            variant="mark"
            :alt="brandLabel"
            class="nk-header__brand-logo nk-header__brand-logo--compact"
          />
          <span v-if="$slots['brand-suffix'] || productSymbol" class="nk-header__brand-suffix">
            <ProductSymbol v-if="productSymbol" :product="productSymbol" class="nk-header__brand-symbol" />
            <slot name="brand-suffix" />
          </span>
        </component>
      </slot>

      <!-- Firmablokken (SIGN-561): hvilket firma brukeren opptrer for, rett
           etter merkevaren og skilt med en tynn strek. Verts-appen legger sin
           TenantSwitcherMenu-adapter her med variant="block". -->
      <template v-if="$slots.tenant">
        <span class="nk-header__divider" aria-hidden="true" />
        <div class="nk-header__tenant">
          <slot name="tenant" />
        </div>
      </template>

      <nav v-if="nav.length > 0" ref="navRoot" class="nk-header__nav" :aria-label="labels.navigation">
        <template v-for="item in nav" :key="item.key">
          <div v-if="item.children?.length" class="nk-header__dropdown">
            <button
              type="button"
              class="nk-header__link nk-header__link--button"
              :class="{ 'nk-header__link--active': itemActive(item) }"
              :aria-expanded="openDropdown === item.key"
              aria-haspopup="true"
              @click="toggleDropdown(item.key)"
            >
              {{ item.label }}
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                class="nk-header__chevron"
                :class="{ 'nk-header__chevron--open': openDropdown === item.key }"
                aria-hidden="true"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </button>
            <Transition name="nk-pop">
              <div v-if="openDropdown === item.key" class="nk-header__dropdown-panel">
                <template v-for="child in item.children" :key="child.key">
                  <slot
                    v-if="!child.external"
                    name="nav-item"
                    :item="child"
                    :active="isActive(child)"
                    :close="closeAll"
                  >
                    <a
                      :href="child.href"
                      class="nk-header__dropdown-link"
                      :class="{ 'nk-header__dropdown-link--active': isActive(child) }"
                      @click="closeAll"
                    >
                      {{ child.label }}
                    </a>
                  </slot>
                  <a v-else :href="child.href" class="nk-header__dropdown-link" @click="closeAll">
                    {{ child.label }}
                  </a>
                </template>
              </div>
            </Transition>
          </div>

          <template v-else-if="item.href">
            <slot v-if="!item.external" name="nav-item" :item="item" :active="itemActive(item)" :close="closeAll">
              <a
                :href="item.href"
                class="nk-header__link"
                :class="{ 'nk-header__link--active': itemActive(item) }"
              >
                {{ item.label }}
              </a>
            </slot>
            <a v-else :href="item.href" class="nk-header__link">{{ item.label }}</a>
          </template>
        </template>
      </nav>

      <span class="nk-header__spacer" />

      <div ref="endRoot" class="nk-header__end">
        <slot name="actions" />
        <slot name="menus" />
        <button
          v-if="nav.length > 0"
          ref="burgerRoot"
          type="button"
          class="nk-header__burger"
          :aria-label="labels.menu"
          :aria-expanded="drawerOpen"
          :aria-controls="drawerId"
          @click="drawerOpen = !drawerOpen"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
            stroke-linecap="round"
            class="nk-header__burger-icon"
            aria-hidden="true"
          >
            <path v-if="drawerOpen" d="M6 6l12 12M18 6L6 18" />
            <path v-else d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        </button>
      </div>
    </div>

    <div v-if="drawerOpen && nav.length > 0" :id="drawerId" class="nk-header__drawer">
      <template v-for="row in drawerItems" :key="row.item.key">
        <slot
          v-if="!row.item.external"
          name="nav-item"
          :item="row.item"
          :active="isActive(row.item)"
          :close="closeAll"
          :drawer="true"
        >
          <a
            :href="row.item.href"
            class="nk-header__drawer-link"
            :class="{
              'nk-header__drawer-link--child': row.child,
              'nk-header__drawer-link--active': isActive(row.item),
            }"
            @click="closeAll"
          >
            {{ row.item.label }}
          </a>
        </slot>
        <a
          v-else
          :href="row.item.href"
          class="nk-header__drawer-link"
          :class="{ 'nk-header__drawer-link--child': row.child }"
          @click="closeAll"
        >
          {{ row.item.label }}
        </a>
      </template>
      <!-- Det som viker fra headerraden på smale skjermer (SIGN-2188),
           f.eks. nettsidens «Logg inn». Verts-appen bestemmer selv når. -->
      <slot name="drawer-actions" :close="closeAll" />
    </div>
  </header>
</template>

<style scoped>
.nk-header {
  position: sticky;
  top: 0;
  z-index: var(--nk-chrome-z, 50);
  border-bottom: 1px solid color-mix(in srgb, var(--color-line) 60%, transparent);
  background: color-mix(in srgb, var(--color-surface) 80%, transparent);
  /* Kun standard-egenskapen: LightningCSS slår sammen prefikset+uprefikset
     og lar siste vinne — en manuell -webkit-linje ville strippet denne. */
  backdrop-filter: saturate(180%) blur(20px);
  /* Ingen overflow-klipping her (SIGN-754): menypanelene er absolutt-
     posisjonerte etterkommere, og WebKit klipper også y-aksen ved
     `overflow-x: clip` (Apple-forum 745729) — på iPhone forsvant alle
     menyene. Horisontal-vernet fra SIGN-537 er flex-reglene under
     (merkevaren krymper, menyraden ikke), ikke overflow. */
}

.nk-header__inner {
  display: flex;
  align-items: center;
  gap: 1.25rem;
  height: 3.25rem;
  max-width: 64rem;
  margin-inline: auto;
  padding-inline: 1.25rem;
}

.nk-header__inner--wide {
  max-width: 72rem;
}

.nk-header__inner--full {
  max-width: none;
}

.nk-header__brand {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  /* Logoen kan ikke krympe uten å forvrenges — merkevaren holder bredden sin;
     på smale skjermer krympes logoen i høyde, suffikset skjules og med
     firmablokk vises kun symbolet (SIGN-537/561-prinsippet: menyene og
     burgeren skal alltid få plass, og det er firmanavnet som trunkeres). */
  flex-shrink: 0;
  color: var(--color-ink);
  text-decoration: none;
}

/* Hele logoen (symbol + ordmerke) i en 3.25rem-header: 2.25rem gir ordmerket
   lesbar høyde. */
.nk-header__brand-logo {
  height: 2.25rem;
  flex-shrink: 0;
}

/* Før headeren har målt seg selv (serverrendering, før skriptene) kan ikke
   ordet vike for symbolet. Da krymper og klippes logoen heller enn at
   knappene til høyre skyves ut av skjermen (SIGN-2188); målingen rett etter
   oppstart gir den hele bredden tilbake eller bytter til symbolet. */
.nk-header--unmeasured .nk-header__brand {
  flex-shrink: 1;
  min-width: 0;
  overflow: hidden;
}

.nk-header__brand-logo--compact {
  display: none;
}

/* Får ikke knappene til høyre plass med hele logoen, viker ordet for
   symbolet (SIGN-2188, samme grep som med firmablokken i SIGN-561). */
.nk-header--brand-compact .nk-header__brand-logo--full {
  display: none;
}

.nk-header--brand-compact .nk-header__brand-logo--compact {
  display: inline-flex;
}

.nk-header__divider {
  width: 1px;
  height: 1.25rem;
  flex-shrink: 0;
  margin-inline: -0.25rem;
  background: var(--color-line);
}

/* Blokken tar plassen som er ledig etter menyene og krymper først av alt. */
.nk-header__tenant {
  display: flex;
  align-items: center;
  min-width: 0;
  flex: 0 1 auto;
}

/* Produktnavnet bak logoen for produkter uten egen logo (Time, backoffice):
   dempet, så logoen forblir merkevaren og navnet blir konteksten. */
.nk-header__brand-suffix {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  min-width: 0;
  overflow: hidden;
  font-size: 0.875rem;
  font-weight: 500;
  white-space: nowrap;
  text-overflow: ellipsis;
  color: var(--color-ink-secondary);
}

/* Produktsymbolet (SIGN-614): litt høyere enn versalhøyden slik at det leses
   som et merke foran navnet, ikke som et tegn i det. Tar-delen følger
   blekkfargen (ikke suffiksets dempede tone), merkefargen er fast. */
.nk-header__brand-symbol {
  height: 1.25rem;
  color: var(--color-ink);
}

.nk-header__nav {
  display: none;
  align-items: center;
  gap: 1.25rem;
  /* Punktene står alltid på én linje (SIGN-2188). Til raden er målt
     (serverrendering, første bilde) krymper den og klippes, så knappene til
     høyre aldri skyves ut av bildet. Nedtrekkene kan ikke åpnes før siden
     er i gang, og da er raden målt og klippingen borte. */
  white-space: nowrap;
  min-width: 0;
  overflow: hidden;
}

/* Raden får plass: naturlig bredde, ingenting klippes (nedtrekkene henger
   under raden). */
.nk-header--nav-fits .nk-header__nav {
  flex-shrink: 0;
  overflow: visible;
}

/* Raden får ikke plass: den legges utenfor flyten og skjules (også for
   skjermlesere), men beholder bredden sin så den kan måles igjen. */
.nk-header--nav-collapsed .nk-header__nav {
  position: absolute;
  inset-inline-start: 0;
  top: 0;
  visibility: hidden;
  pointer-events: none;
  overflow: visible;
}

.nk-header__link {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  border: 0;
  background: transparent;
  padding: 0;
  font-family: inherit;
  font-size: 0.875rem;
  color: var(--color-ink-secondary);
  text-decoration: none;
  cursor: pointer;
  transition: color 0.15s;
}

.nk-header__link:hover,
.nk-header__link:focus-visible {
  color: var(--color-ink);
}

.nk-header__link--active {
  color: var(--color-ink);
  font-weight: 500;
}

.nk-header__chevron {
  width: 0.75rem;
  height: 0.75rem;
  color: var(--color-ink-tertiary);
  transition: transform 0.15s;
}

.nk-header__chevron--open {
  transform: rotate(180deg);
}

.nk-header__dropdown {
  position: relative;
}

.nk-header__dropdown-panel {
  position: absolute;
  inset-inline-start: 0;
  top: 100%;
  z-index: 50;
  margin-top: 0.625rem;
  min-width: 11rem;
  transform-origin: top left;
  border: 1px solid var(--color-line);
  border-radius: var(--radius-standard);
  background: var(--color-surface-raised);
  padding: 0.375rem;
  box-shadow:
    0 10px 15px -3px rgb(0 0 0 / 0.1),
    0 4px 6px -4px rgb(0 0 0 / 0.1);
}

.nk-header__dropdown-link {
  display: block;
  border-radius: var(--radius-compact);
  padding: 0.5rem 0.75rem;
  font-size: 0.875rem;
  color: var(--color-ink-secondary);
  text-decoration: none;
  white-space: nowrap;
  transition: background-color 0.15s, color 0.15s;
}

.nk-header__dropdown-link:hover,
.nk-header__dropdown-link:focus-visible {
  background: var(--color-surface-alt);
  color: var(--color-ink);
}

.nk-header__dropdown-link--active {
  color: var(--color-ink);
  font-weight: 500;
}

.nk-header__spacer {
  flex: 1;
}

.nk-header__end {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  flex-shrink: 0;
}

.nk-header__burger {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 2.25rem;
  height: 2.25rem;
  flex-shrink: 0;
  border: 0;
  border-radius: 9999px;
  background: transparent;
  color: var(--color-ink-secondary);
  cursor: pointer;
  transition: background-color 0.15s, color 0.15s;
}

.nk-header__burger:hover,
.nk-header__burger:focus-visible {
  background: var(--color-surface-alt);
  color: var(--color-ink);
}

.nk-header__burger-icon {
  width: 1.25rem;
  height: 1.25rem;
}

.nk-header__drawer {
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
  border-top: 1px solid color-mix(in srgb, var(--color-line) 60%, transparent);
  padding: 0.5rem 1.25rem 0.75rem;
  max-height: calc(100dvh - 3.25rem);
  overflow-y: auto;
}

.nk-header__drawer-link {
  display: block;
  border-radius: var(--radius-compact);
  padding: 0.5rem 0.625rem;
  font-size: 0.875rem;
  color: var(--color-ink-secondary);
  text-decoration: none;
  transition: background-color 0.15s, color 0.15s;
}

.nk-header__drawer-link:hover,
.nk-header__drawer-link:focus-visible {
  background: var(--color-surface-alt);
  color: var(--color-ink);
}

.nk-header__drawer-link--child {
  padding-inline-start: 1.5rem;
}

.nk-header__drawer-link--active {
  color: var(--color-ink);
  font-weight: 500;
}

/* Smale mobiler (SIGN-537): tettere rad, suffikset bort, tenant-chipen
   som ikon — så tema, app-velger, firma, konto og burger får plass på 360 px.
   Med firmablokk (SIGN-561) viker også ordet «Nordikode» — merket står, og
   plassen går til firmanavnet, som trunkeres med logoen intakt. */
@media (max-width: 479px) {
  .nk-header__inner {
    gap: 0.75rem;
    padding-inline: 0.75rem;
  }

  .nk-header__brand-logo {
    height: 1.75rem;
  }

  .nk-header__brand-suffix {
    display: none;
  }

  /* Med firmablokk viker ordmerket for firmanavnet — symbolet står. Gjelder
     også blokken ved høyre kant i #menus (`align="end"`, SIGN-683): en bred
     ordmerke-logo trenger plassen, og headeren ser blokken via :has(). */
  .nk-header--tenant .nk-header__brand-logo--full,
  .nk-header:has(.nk-tenant--end) .nk-header__brand-logo--full {
    display: none;
  }

  .nk-header--tenant .nk-header__brand-logo--compact,
  .nk-header:has(.nk-tenant--end) .nk-header__brand-logo--compact {
    display: inline-flex;
  }

  .nk-header--tenant .nk-header__inner,
  .nk-header:has(.nk-tenant--end) .nk-header__inner {
    gap: 0.5rem;
  }

  .nk-header__divider {
    margin-inline: 0;
  }

  .nk-header__end {
    gap: 0.125rem;
  }
}

@media (min-width: 640px) {
  .nk-header__nav {
    display: flex;
  }

  .nk-header__burger,
  .nk-header__drawer {
    display: none;
  }

  /* Får ikke raden plass, er menyknappen menyen også her (SIGN-2188). */
  .nk-header--nav-collapsed .nk-header__burger,
  .nk-header--nav-collapsed .nk-header__drawer {
    display: flex;
  }
}

.nk-pop-enter-active {
  transition: transform 0.1s ease-out, opacity 0.1s ease-out;
}

.nk-pop-leave-active {
  transition: transform 75ms ease-in, opacity 75ms ease-in;
}

.nk-pop-enter-from,
.nk-pop-leave-to {
  transform: scale(0.95);
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .nk-header__link,
  .nk-header__chevron,
  .nk-header__dropdown-link,
  .nk-header__burger,
  .nk-header__drawer-link,
  .nk-pop-enter-active,
  .nk-pop-leave-active {
    transition: none;
  }
}
</style>

<!-- Uscopet med vilje: `:global()` i scoped CSS knekker i pakkas
     LightningCSS-minifisering. Klassenavnene er nk-namespacet. -->
<style>
/* Standardlaget for chromen. `html` (0,0,1) taper for verts-appens `:root`
   (0,1,0) uansett lastrekkefølge, så appene kan overstyre. */
html {
  --nk-chrome-z: 50;
}

.dark .nk-header__burger:hover,
.dark .nk-header__burger:focus-visible {
  background: var(--color-surface-raised);
}

/* Tenant-chipen i #menus viser bare avataren på smale mobiler (SIGN-537);
   navnet står fortsatt øverst i panelet. Firmablokken i #tenant beholder
   navnet trunkert (SIGN-561); firmablokken ved høyre kant (`align="end"`,
   SIGN-683) viker navnet som chipen, så kontomenyen får plass.
   Uscopet fordi triggeren er slot-innhold. */
@media (max-width: 479px) {
  .nk-header .nk-tenant__trigger--chip .nk-tenant__trigger-name,
  .nk-header .nk-tenant--end .nk-tenant__trigger--block .nk-tenant__trigger-name {
    display: none;
  }

  .nk-header .nk-tenant__trigger--block .nk-tenant__trigger-name {
    max-width: 9rem;
  }
}

.dark .nk-header .nk-tenant__trigger--block:hover {
  background: var(--color-surface-raised);
}

/* Firmablokken ved høyre kant (`align="end"`, SIGN-683) ligger i menygruppen,
   og den holder ellers bredden sin (`flex-shrink: 0`). Et langt firmanavn
   dyttet da kontomenyen ut av bildet på nettbrett i stående format
   (SIGN-1271: 80–131 px for bredt ved 768 px med et navn på 39 tegn).
   Med blokken i gruppen får gruppen krympe, og bare blokken i den:
   verktøyene holder bredden sin, firmanavnet får «…» — samme prinsipp som
   blokken i #tenant (SIGN-537/561). Uscopet fordi menyene er slot-innhold. */
.nk-header__end:has(> .nk-tenant--end) {
  flex-shrink: 1;
  min-width: 0;
}

.nk-header__end:has(> .nk-tenant--end) > * {
  flex-shrink: 0;
}

.nk-header__end:has(> .nk-tenant--end) > .nk-tenant--end {
  flex-shrink: 1;
  min-width: 0;
}

/* Mobil (SIGN-756): menypanelene forankres til headeren, ikke til sin egen
   knapp. Panelene er 16–22 rem brede og høyrejustert mot knappen; bjellen
   og app-velgeren står et stykke inn fra høyre kant, så på 360–414 px
   startet panelet utenfor skjermen til venstre. Under burger-bruddpunktet
   gjøres menyrøttene uposisjonerte — nærmeste posisjonerte forelder er da
   `.nk-header` (sticky), og panelene legger seg inntil skjermkanten under
   headeren: høyrejusterte til høyre, firmapanelet til venstre. Uscopet
   fordi menyene er slot-innhold. Dobbelklassen gir høyere spesifisitet enn
   menyenes egne scopede regler (`.nk-tenant--block .nk-tenant__panel`). */
@media (max-width: 639px) {
  .nk-header .nk-account.nk-account,
  .nk-header .nk-launcher.nk-launcher,
  .nk-header .nk-bell.nk-bell,
  .nk-header .nk-tenant.nk-tenant {
    position: static;
  }

  .nk-header .nk-account.nk-account .nk-account__panel,
  .nk-header .nk-launcher.nk-launcher .nk-launcher__panel,
  .nk-header .nk-bell.nk-bell .nk-bell__panel {
    inset-inline-end: 0.5rem;
    inset-inline-start: auto;
    max-width: calc(100% - 1rem);
  }

  /* Firmapanelet følger knappens side (SIGN-757): høyre for standardvarianten
     i #menus (nettsiden) og for blokken med align="end" (Sign); venstre kun
     for blokken i #tenant-sloten (align="start": Time, company). */
  .nk-header .nk-tenant.nk-tenant .nk-tenant__panel {
    inset-inline-end: 0.5rem;
    inset-inline-start: auto;
    max-width: calc(100% - 1rem);
  }

  .nk-header .nk-tenant.nk-tenant--block:not(.nk-tenant--end) .nk-tenant__panel {
    inset-inline-start: 0.5rem;
    inset-inline-end: auto;
  }
}

.dark .nk-header__dropdown-link:hover,
.dark .nk-header__dropdown-link:focus-visible,
.dark .nk-header__drawer-link:hover,
.dark .nk-header__drawer-link:focus-visible {
  background: color-mix(in srgb, var(--color-surface-alt) 20%, transparent);
}
</style>
