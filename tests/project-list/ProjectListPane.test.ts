// @vitest-environment happy-dom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, ref, type App } from 'vue'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'

import ProjectListPane from '../../src/project-list/ProjectListPane.vue'
import type { ProjectListColumn, ProjectListRow, ProjectListView } from '../../src/project-list/projectList'

// The project list (SIGN-2048) is the same in Sign and Sketch: cards with a
// picture or a list, two icons by the search field that switch, and the card
// shows the project's own picture or video, else the street view of the
// address with a pin, else the house. The cases are Sign's own (SIGN-1889,
// SIGN-1630, SIGN-1832), moved here with the components. What Sign adds of
// its own — status, offer validity, follow-up — is tested in Sign.

const mobile = ref(false)

vi.mock('vuetify', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vuetify')>()

  return { ...actual, useDisplay: () => ({ smAndDown: mobile }) }
})

beforeAll(() => {
  const globals = globalThis as Record<string, unknown>
  globals.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  globals.visualViewport ??= { addEventListener() {}, removeEventListener() {}, width: 1280, height: 800 }
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
  })) as never
})

const SIGN_COLUMNS: ProjectListColumn[] = ['customer', 'address', 'status', 'lastActivity', 'assignee', 'value']
const SKETCH_COLUMNS: ProjectListColumn[] = ['customer', 'address', 'lastActivity', 'assignee']

const row = (overrides: Partial<ProjectListRow> = {}): ProjectListRow => ({
  id: 'project-1',
  title: 'Totalrenovering av bad',
  titlePlaceholder: false,
  customer: 'Ingrid Solheim',
  address: 'Fjellveien 12, Bergen',
  chips: [{ label: 'Tilbud sendt', tone: 'inflight' }],
  lastActivity: 'for 2 d. siden',
  assignee: { name: 'Mona Berg', label: 'Mona' },
  value: '+40 000 SEK',
  unread: null,
  cover: null,
  ...overrides,
})

let app: App | null = null
let host: HTMLElement | null = null

const flush = async (): Promise<void> => {
  await new Promise((resolve) => setTimeout(resolve, 0))
  await new Promise((resolve) => setTimeout(resolve, 0))
}

const mount = async (props: Record<string, unknown> = {}, slots: Record<string, (scope: never) => unknown> = {}) => {
  const listeners = {
    onSelect: vi.fn(),
    'onOpen-unread': vi.fn(),
    'onUpdate:view': vi.fn(),
    'onUpdate:sort': vi.fn(),
    'onUpdate:filter': vi.fn(),
    'onUpdate:search': vi.fn(),
    onReset: vi.fn(),
  }

  host = document.createElement('div')
  document.body.appendChild(host)
  app = createApp({
    render: () =>
      h(
        ProjectListPane,
        {
          title: 'Prosjekter',
          locale: 'no',
          rows: [row()],
          columns: SIGN_COLUMNS,
          searchPlaceholder: 'Søk i prosjekter…',
          ...listeners,
          ...props,
        },
        slots,
      ),
  })
  app.use(createVuetify({ components }))
  app.mount(host)
  await flush()

  return { el: host, ...listeners }
}

const cards = (el: HTMLElement): HTMLElement[] => Array.from(el.querySelectorAll('[data-testid="project-card"]'))
const media = (card: HTMLElement): HTMLElement | null => card.querySelector('.nk-project-card-media')
const viewButton = (el: HTMLElement, view: ProjectListView): HTMLButtonElement | null =>
  el.querySelector(`[data-testid="project-list-view-${view}"]`)
const headers = (el: HTMLElement): Array<string | undefined> =>
  Array.from(el.querySelectorAll('[data-testid="project-list-table"] thead th')).map((th) => th.textContent?.trim())
const items = (el: HTMLElement): HTMLElement[] => Array.from(el.querySelectorAll('.nk-project-item'))

beforeEach(() => {
  mobile.value = false
})

afterEach(() => {
  app?.unmount()
  host?.remove()
  app = null
  host = null
})

describe('ProjectListPane — cards with a picture or a list (SIGN-1889)', () => {
  it('shows cards when the owner has no choice', async () => {
    const { el } = await mount()

    expect(cards(el)).toHaveLength(1)
    expect(el.querySelector('[data-testid="project-list-table"]')).toBeNull()
    expect(items(el)).toHaveLength(0)
    expect(viewButton(el, 'cards')?.getAttribute('aria-pressed')).toBe('true')
    expect(viewButton(el, 'list')?.getAttribute('aria-pressed')).toBe('false')
  })

  it('is one page with the title as its heading, and the list hidden but mounted while a project is open', async () => {
    const { el } = await mount({ detailOpen: true })
    const pane = el.querySelector<HTMLElement>('.nk-list-pane')

    expect(pane?.classList.contains('nk-list-pane--list-first')).toBe(true)
    expect(pane?.classList.contains('nk-project-list')).toBe(true)
    expect(el.querySelector('h1')?.textContent).toBe('Prosjekter')
    expect(pane?.style.display).toBe('none')
    expect(cards(el)).toHaveLength(1)
  })

  it('the card shows title, customer, address, chips and last activity', async () => {
    const { el } = await mount()
    const text = cards(el)[0]?.textContent ?? ''

    expect(text).toContain('Totalrenovering av bad')
    expect(text).toContain('Ingrid Solheim')
    expect(text).toContain('Fjellveien 12, Bergen')
    expect(text).toContain('Tilbud sendt')
    expect(text).toMatch(/2 d/)
  })

  it('shows every chip the app gives, with its test id, and none when the app has none', async () => {
    const { el } = await mount({
      rows: [
        row({ chips: [{ label: 'Ny', tone: 'info' }, { label: 'Eksempel', tone: 'info', testId: 'project-example-chip' }] }),
        row({ id: 'project-2', chips: [] }),
      ],
    })

    const first = cards(el)[0].querySelectorAll('.nk-status-chip')

    expect(Array.from(first).map((chip) => chip.textContent?.trim())).toEqual(['Ny', 'Eksempel'])
    expect(first[1].getAttribute('data-testid')).toBe('project-example-chip')
    expect(cards(el)[1].querySelectorAll('.nk-status-chip')).toHaveLength(0)
    // The time keeps its place to the right without chips.
    expect(cards(el)[1].querySelector('.nk-project-card-chips')).not.toBeNull()
  })

  it('a reserve title is marked, and the customer line stands also without a customer', async () => {
    const { el } = await mount({ rows: [row({ title: 'Prosjekt #7', titlePlaceholder: true, customer: '' })] })
    const lines = cards(el)[0].querySelectorAll('.nk-project-card-line')

    expect(cards(el)[0].querySelector('.nk-project-card-title--placeholder')?.textContent).toBe('Prosjekt #7')
    expect(lines).toHaveLength(2)
    expect(lines[0].textContent).toBe(' ')
  })

  it('the project\'s own picture is shown with the signed link, without a pin', async () => {
    const { el } = await mount({ rows: [row({ cover: { url: 'https://media.test/a.jpg?signature=x', kind: 'photo' } })] })
    const card = cards(el)[0]
    const image = card.querySelector('img.nk-project-card-cover')

    expect(media(card)?.dataset.cover).toBe('photo')
    expect(image?.getAttribute('src')).toBe('https://media.test/a.jpg?signature=x')
    expect(image?.getAttribute('loading')).toBe('lazy')
    expect(card.querySelector('[data-testid="project-card-pin"]')).toBeNull()
  })

  it('a video is shown as a still', async () => {
    const { el } = await mount({ rows: [row({ cover: { url: 'https://media.test/a.mp4?signature=x', kind: 'video' } })] })
    const video = cards(el)[0].querySelector('video.nk-project-card-cover')

    expect(video?.getAttribute('src')).toBe('https://media.test/a.mp4?signature=x#t=0.1')
    expect(video?.getAttribute('preload')).toBe('metadata')
  })

  it('the street view gets the pin that says it is the address', async () => {
    const { el } = await mount({ rows: [row({ cover: { url: 'https://media.test/sv.jpg?signature=x', kind: 'street_view' } })] })
    const pin = cards(el)[0].querySelector('[data-testid="project-card-pin"]')

    expect(media(cards(el)[0])?.dataset.cover).toBe('street_view')
    expect(pin?.getAttribute('aria-label')).toBe('Gatebilde fra adressen')
  })

  it('without a picture and without an address the house is shown, and the card is otherwise the same', async () => {
    const { el } = await mount({ rows: [row({ address: '' })] })
    const card = cards(el)[0]

    expect(media(card)?.dataset.cover).toBe('none')
    expect(card.querySelector('.nk-project-card-cover')).toBeNull()
    expect(card.querySelector('.nk-project-card-house')).not.toBeNull()
    expect(card.textContent).toContain('Ingen adresse')
  })

  it('a picture that cannot be loaded is replaced by the house', async () => {
    const { el } = await mount({ rows: [row({ cover: { url: 'https://media.test/gone.jpg', kind: 'photo' } })] })

    cards(el)[0].querySelector('img.nk-project-card-cover')?.dispatchEvent(new Event('error'))
    await flush()

    expect(media(cards(el)[0])?.dataset.cover).toBe('none')
    expect(cards(el)[0].querySelector('.nk-project-card-house')).not.toBeNull()
  })

  it('the count stands as a mark on the picture and says open-unread, not select', async () => {
    const { el, onSelect, ...listeners } = await mount({ rows: [row({ unread: { count: 2, title: '2 uleste meldinger' } })] })
    const badge = cards(el)[0].querySelector<HTMLElement>('[data-testid="project-card-unread"]')

    expect(badge?.textContent?.trim()).toBe('2')
    expect(badge?.getAttribute('aria-label')).toBe('2 uleste meldinger')
    expect(badge?.closest('.nk-project-card-media')).not.toBeNull()

    badge?.click()
    await flush()

    expect(listeners['onOpen-unread']).toHaveBeenCalledWith('project-1')
    expect(onSelect).not.toHaveBeenCalled()

    cards(el)[0].click()
    expect(onSelect).toHaveBeenCalledWith('project-1')
  })

  it('the icons by the search field tell the owner the choice', async () => {
    const { el, ...listeners } = await mount({ view: 'cards' })

    expect(viewButton(el, 'list')?.getAttribute('aria-label')).toBe('Liste')
    expect(viewButton(el, 'cards')?.getAttribute('aria-label')).toBe('Kort')
    expect(viewButton(el, 'list')?.closest('[role="group"]')?.getAttribute('aria-label')).toBe('Visning')

    viewButton(el, 'list')?.click()
    await flush()

    expect(listeners['onUpdate:view']).toHaveBeenCalledWith('list')
  })

  it('the list on a wide screen is a table with project, customer, address, status, last activity, assignee and value', async () => {
    const { el, onSelect } = await mount({ view: 'list' })
    const tableRow = el.querySelector<HTMLElement>('[data-testid="project-table-row"]')

    expect(cards(el)).toHaveLength(0)
    expect(headers(el)).toEqual(['Prosjekt', 'Kunde', 'Adresse', 'Status', 'Sist aktivitet', 'Ansvarlig', 'Verdi'])
    expect(tableRow?.textContent).toContain('Totalrenovering av bad')
    expect(tableRow?.textContent).toContain('Ingrid Solheim')
    expect(tableRow?.textContent).toContain('Fjellveien 12, Bergen')
    expect(tableRow?.textContent).toContain('Tilbud sendt')
    expect(tableRow?.textContent).toContain('Mona')
    expect(tableRow?.textContent).toContain('+40 000 SEK')

    tableRow?.click()
    expect(onSelect).toHaveBeenCalledWith('project-1')
  })

  it('a column the app does not ask for is not shown — nor its content', async () => {
    const { el } = await mount({ view: 'list', columns: SIGN_COLUMNS.filter((column) => column !== 'value') })

    expect(headers(el)).not.toContain('Verdi')
    expect(headers(el)).toHaveLength(6)
    expect(el.querySelector('[data-testid="project-table-row"]')?.textContent).not.toContain('+40 000 SEK')
  })

  it('an app without status and value gets the four columns in the same order, and no chip', async () => {
    // The order the app writes them in does not matter: the table has one order.
    const { el } = await mount({ view: 'list', columns: [...SKETCH_COLUMNS].reverse(), rows: [row({ chips: [] })] })
    const cells = Array.from(el.querySelectorAll('[data-testid="project-table-row"] > *')).map((cell) => cell.textContent?.trim())

    expect(headers(el)).toEqual(['Prosjekt', 'Kunde', 'Adresse', 'Sist aktivitet', 'Ansvarlig'])
    expect(cells).toEqual(['Totalrenovering av bad', 'Ingrid Solheim', 'Fjellveien 12, Bergen', 'for 2 d. siden', 'Mona'])
    expect(el.querySelector('.nk-status-chip')).toBeNull()
  })

  it('every column keeps its own width whichever columns are shown', async () => {
    const { el } = await mount({ view: 'list', columns: SKETCH_COLUMNS })
    const classes = Array.from(el.querySelectorAll('[data-testid="project-list-table"] thead th')).map((th) => th.className)

    expect(classes).toEqual([
      '',
      'nk-project-table-col--customer',
      'nk-project-table-col--address',
      'nk-project-table-col--lastActivity',
      'nk-project-table-col--assignee',
    ])
  })

  it('the count in the table says open-unread, and the title opens the project', async () => {
    const { el, onSelect, ...listeners } = await mount({ view: 'list', rows: [row({ unread: { count: 3, title: '3 uleste meldinger' } })] })

    el.querySelector<HTMLElement>('[data-testid="project-table-unread"]')?.click()

    expect(listeners['onOpen-unread']).toHaveBeenCalledWith('project-1')
    expect(onSelect).not.toHaveBeenCalled()

    el.querySelector<HTMLElement>('.nk-project-table-title')?.click()

    expect(onSelect).toHaveBeenCalledTimes(1)
    expect(onSelect).toHaveBeenCalledWith('project-1')
  })
})

describe('ProjectListPane — the list on a narrow screen is rows', () => {
  beforeEach(() => {
    mobile.value = true
  })

  it('shows rows instead of the table', async () => {
    const { el } = await mount({ view: 'list' })

    expect(el.querySelector('[data-testid="project-list-table"]')).toBeNull()
    expect(cards(el)).toHaveLength(0)
    expect(items(el)).toHaveLength(1)
    expect(el.querySelector('.nk-project-items--wide')).toBeNull()
  })

  it('the row shows title, value, customer, chips, tags and who is responsible', async () => {
    const { el } = await mount({ view: 'list', rows: [row({ tags: ['Bad', 'Haster'] })] })
    const item = items(el)[0]

    expect(item.querySelector('.nk-project-item-title')?.textContent?.trim()).toBe('Totalrenovering av bad')
    expect(item.querySelector('.nk-project-item-value')?.textContent).toBe('+40 000 SEK')
    expect(item.querySelector('.nk-project-item-customer')?.textContent?.trim()).toBe('Ingrid Solheim')
    expect(item.querySelector('.nk-status-chip')?.textContent?.trim()).toBe('Tilbud sendt')
    expect(Array.from(item.querySelectorAll('.nk-project-item-tag')).map((tag) => tag.textContent?.trim())).toEqual(['Bad', 'Haster'])
    expect(item.querySelector('.nk-project-item-assignee')?.textContent?.trim()).toBe('Mona')
    expect(item.querySelector('.nk-project-item-assignee')?.getAttribute('title')).toBe('Mona Berg')
  })

  it('marks the chosen row and the row that needs someone\'s eye, with the reason for screen readers', async () => {
    const { el } = await mount({
      view: 'list',
      selectedId: 'project-2',
      rows: [row({ attention: true, attentionLabel: 'Nytt prosjekt' }), row({ id: 'project-2' })],
    })

    expect(items(el)[0].classList.contains('nk-project-item--attention')).toBe(true)
    expect(items(el)[0].querySelector('.d-sr-only')?.textContent?.trim()).toBe('Nytt prosjekt')
    expect(items(el)[0].classList.contains('nk-project-item--selected')).toBe(false)
    expect(items(el)[1].classList.contains('nk-project-item--selected')).toBe(true)
    expect(items(el)[1].querySelector('.d-sr-only')).toBeNull()
  })

  it('the count bubble says open-unread — by click and by Enter — and the rest of the row opens the project', async () => {
    const { el, onSelect, ...listeners } = await mount({ view: 'list', rows: [row({ unread: { count: 3, title: '3 uleste meldinger' } })] })
    const bubble = el.querySelector<HTMLElement>('[data-testid="project-item-unread"]')

    expect(bubble?.textContent).toContain('3')
    expect(bubble?.getAttribute('role')).toBe('button')
    expect(bubble?.getAttribute('tabindex')).toBe('0')
    expect(bubble?.getAttribute('aria-label')).toBe('3 uleste meldinger')

    bubble?.click()
    bubble?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))

    expect(listeners['onOpen-unread']).toHaveBeenCalledTimes(2)
    expect(onSelect).not.toHaveBeenCalled()

    el.querySelector<HTMLElement>('.nk-project-item-title')?.click()

    expect(onSelect).toHaveBeenCalledWith('project-1')
  })

  it('shows no bubble without a count', async () => {
    const { el } = await mount({ view: 'list' })

    expect(el.querySelector('[data-testid="project-item-unread"]')).toBeNull()
  })

  it('the product\'s own content comes in through the row slots', async () => {
    const { el } = await mount(
      { view: 'list' },
      {
        'row-badges': ({ row: shown }: { row: ProjectListRow }) => h('span', { class: 'own-badge' }, `badge ${shown.id}`),
        'row-lines': ({ row: shown }: { row: ProjectListRow }) => h('div', { class: 'own-line' }, `line ${shown.id}`),
        'row-footer': ({ row: shown }: { row: ProjectListRow }) => h('div', { class: 'own-footer' }, `footer ${shown.id}`),
      } as never,
    )
    const item = items(el)[0]

    expect(item.querySelector('.nk-project-item-tags .own-badge')?.textContent).toBe('badge project-1')
    expect(item.querySelector('.own-line')?.textContent).toBe('line project-1')
    expect(item.querySelector('.nk-project-item-footer .own-footer')?.textContent).toBe('footer project-1')
    // The app's own lines replace the shared ones.
    expect(item.textContent).not.toContain('Fjellveien 12, Bergen')
    expect(item.textContent).not.toContain('for 2 d. siden')
  })

  it('a row whose footer slot shows nothing, and that has no one responsible, gets no bottom line', async () => {
    const { el } = await mount(
      { view: 'list', rows: [row({ assignee: null }), row({ id: 'project-2', assignee: null })] },
      {
        'row-footer': ({ row: shown }: { row: ProjectListRow }) => (shown.id === 'project-2' ? h('div', { class: 'own-footer' }, 'footer') : null),
      } as never,
    )

    expect(items(el)[0].querySelector('.nk-project-item-footer')).toBeNull()
    expect(items(el)[1].querySelector('.nk-project-item-footer .own-footer')).not.toBeNull()
  })

  it('an app that gives the row slots owns those places, also where its slot shows nothing', async () => {
    // Sign's rows: the validity line and the latest event are Sign's own, and a project without them must not
    // get the address or the last activity in their place.
    const { el } = await mount(
      { view: 'list' },
      {
        'row-lines': () => null,
        'row-footer': () => null,
      } as never,
    )
    const item = items(el)[0]

    expect(item.textContent).not.toContain('Fjellveien 12, Bergen')
    expect(item.textContent).not.toContain('for 2 d. siden')
    expect(item.querySelectorAll('.nk-project-item-customer')).toHaveLength(1)
    expect(item.querySelector('.nk-project-item-meta')).toBeNull()
    // The one responsible still stands in the bottom line.
    expect(item.querySelector('.nk-project-item-footer .nk-project-item-assignee')?.textContent?.trim()).toBe('Mona')
  })

  it('without row slots the address and the last activity are shown — when their columns are asked for', async () => {
    const { el } = await mount({ view: 'list', columns: SKETCH_COLUMNS, rows: [row({ chips: [] }), row({ id: 'project-2', chips: [], assignee: null, lastActivity: '', address: '' })] })
    const [first, second] = items(el)

    expect(first.querySelector('.nk-project-item-value')).toBeNull()
    expect(first.querySelector('.nk-project-item-tags')).toBeNull()
    expect(first.textContent).toContain('Fjellveien 12, Bergen')
    expect(first.querySelector('.nk-project-item-footer .nk-project-item-meta')?.textContent).toBe('for 2 d. siden')
    expect(first.querySelector('.nk-project-item-assignee')?.textContent?.trim()).toBe('Mona')
    expect(second.querySelector('.nk-project-item-footer')).toBeNull()
    expect(second.querySelectorAll('.nk-project-item-customer')).toHaveLength(1)
  })

  it('the row has no address and no last activity when the app does not show those columns', async () => {
    const { el } = await mount({ view: 'list', columns: ['customer'], rows: [row({ assignee: null })] })

    expect(items(el)[0].textContent).not.toContain('Fjellveien 12, Bergen')
    expect(items(el)[0].querySelector('.nk-project-item-footer')).toBeNull()
  })
})

describe('ProjectListPane — the order (SIGN-1832)', () => {
  const sorts = [
    { value: 'attention', title: 'Trenger tilsyn øverst', subtitle: 'Prosjekter som venter på noen ligger først' },
    { value: 'activity', title: 'Sist aktivitet øverst', subtitle: 'Prosjektet du jobbet med sist ligger først' },
  ]
  const sortButton = (el: HTMLElement): HTMLButtonElement | null => el.querySelector('[data-testid="project-list-sort"]')
  const menuItem = (sort: string): HTMLElement | null => document.body.querySelector(`[data-testid="project-list-sort-${sort}"]`)

  it('the button carries the owner\'s name for it, and the menu marks the choice', async () => {
    const { el } = await mount({ sorts, sort: 'attention', sortLabel: 'Sorter prosjekter · Trenger tilsyn øverst' })
    const button = sortButton(el)

    expect(button?.getAttribute('aria-label')).toBe('Sorter prosjekter · Trenger tilsyn øverst')

    button?.click()
    await flush()

    expect(menuItem('attention')?.getAttribute('aria-selected')).toBe('true')
    expect(menuItem('activity')?.getAttribute('aria-selected')).toBe('false')
    expect(menuItem('activity')?.textContent).toContain('Sist aktivitet øverst')
    expect(menuItem('activity')?.textContent).toContain('Prosjektet du jobbet med sist ligger først')
    expect(menuItem('activity')?.closest('[role="listbox"], .v-list')?.getAttribute('aria-label')).toBe('Rekkefølge')
  })

  it('choosing another order tells the owner', async () => {
    const { el, ...listeners } = await mount({ sorts, sort: 'attention', sortLabel: 'Sorter' })

    sortButton(el)?.click()
    await flush()
    menuItem('activity')?.click()
    await flush()

    expect(listeners['onUpdate:sort']).toHaveBeenCalledWith('activity')
  })

  it('there is no sort menu with fewer than two choices', async () => {
    const { el } = await mount({ sorts: [sorts[1]], sort: 'activity' })

    expect(sortButton(el)).toBeNull()
    expect(viewButton(el, 'cards')).not.toBeNull()
  })
})

describe('ProjectListPane — search, filters and the states of the list', () => {
  const filters = [
    { value: 'all', label: 'Alle' },
    { value: 'mine', label: 'Mine' },
    { value: 'archived', label: 'Arkivert' },
  ]
  const chip = (el: HTMLElement, value: string): HTMLElement | null => el.querySelector(`[data-testid="project-list-filter-${value}"]`)

  it('has the search field with the owner\'s placeholder, and passes on what is typed', async () => {
    const { el, ...listeners } = await mount({ search: 'bad' })
    const input = el.querySelector<HTMLInputElement>('.nk-list-pane__search input')

    expect(input?.getAttribute('placeholder')).toBe('Søk i prosjekter…')
    expect(input?.value).toBe('bad')
    expect(input?.getAttribute('type')).toBe('search')

    input!.value = 'kjøkken'
    input!.dispatchEvent(new Event('input'))
    await flush()

    expect(listeners['onUpdate:search']).toHaveBeenCalledWith('kjøkken')
  })

  it('shows the owner\'s filters as chips, marks the chosen one and tells the owner a new choice', async () => {
    const { el, ...listeners } = await mount({ filters, filter: 'all' })

    expect(Array.from(el.querySelectorAll('.nk-list-pane__toolbar .v-chip')).map((entry) => entry.textContent?.trim())).toEqual(['Alle', 'Mine', 'Arkivert'])
    expect(chip(el, 'all')?.getAttribute('aria-pressed')).toBe('true')
    expect(chip(el, 'all')?.classList.contains('nk-project-filter--active')).toBe(true)
    expect(chip(el, 'mine')?.getAttribute('aria-pressed')).toBe('false')
    expect(chip(el, 'mine')?.classList.contains('nk-project-filter--active')).toBe(false)

    chip(el, 'mine')?.click()
    await flush()

    expect(listeners['onUpdate:filter']).toHaveBeenCalledWith('mine')
  })

  it('has no toolbar row without filters, and the owner\'s own toolbar replaces the chips', async () => {
    const without = await mount()

    expect(without.el.querySelector('.nk-list-pane__toolbar')).toBeNull()

    app?.unmount()
    host?.remove()

    const { el } = await mount({ filters, filter: 'all' }, { toolbar: () => h('span', { class: 'own-toolbar' }, 'Vunnet (3)') })

    expect(el.querySelector('.nk-list-pane__toolbar .own-toolbar')?.textContent).toBe('Vunnet (3)')
    expect(chip(el, 'all')).toBeNull()
  })

  it('nothing after search or filter: the shared empty state, and reset tells the owner', async () => {
    const { el, onReset } = await mount({ rows: [], search: 'finnes ikke' })

    expect(el.querySelector('.nk-empty-state__title')?.textContent).toBe('Ingen prosjekter matcher')
    expect(el.querySelector('.nk-empty-state__description')?.textContent).toBe('Prøv et annet søk eller nullstill filteret.')
    expect(cards(el)).toHaveLength(0)

    const reset = el.querySelector<HTMLElement>('[data-testid="project-list-reset"]')

    expect(reset?.textContent?.trim()).toBe('Nullstill filter')

    reset?.click()

    expect(onReset).toHaveBeenCalledTimes(1)
  })

  it('a company without projects gets the owner\'s own empty state, not «no matches»', async () => {
    const { el } = await mount({ rows: [], empty: true }, { empty: () => h('p', { class: 'own-empty' }, 'Lag det første prosjektet') })

    expect(el.querySelector('.nk-project-items .own-empty')?.textContent).toBe('Lag det første prosjektet')
    expect(el.querySelector('.nk-empty-state')).toBeNull()
    expect(el.querySelector('.nk-project-items--wide')).toBeNull()
  })

  it('the owner\'s body replaces the whole list: loading, an error, no access', async () => {
    const { el } = await mount({}, { body: () => h('p', { class: 'own-body' }, 'Laster prosjekter…') })

    expect(el.querySelector('.nk-project-items .own-body')?.textContent).toBe('Laster prosjekter…')
    expect(cards(el)).toHaveLength(0)
    expect(el.querySelector('.nk-project-items--wide')).toBeNull()
  })

  it('has the owner\'s actions in the title row and footer under the list', async () => {
    const { el } = await mount(
      {},
      { actions: () => h('button', { class: 'own-action' }, 'Nytt prosjekt'), footer: () => h('p', { class: 'own-foot' }, 'Viser de 200 siste') },
    )

    expect(el.querySelector('.nk-list-pane__actions .own-action')?.textContent).toBe('Nytt prosjekt')
    expect(el.querySelector('.nk-list-pane__footer .own-foot')?.textContent).toBe('Viser de 200 siste')
  })

  it('the cards and the table have their own air; the rows lie on the soft surface', async () => {
    const wide = await mount({ view: 'list' })

    expect(wide.el.querySelector('.nk-project-items')?.classList.contains('nk-project-items--wide')).toBe(true)
  })
})

describe('ProjectListPane — the texts follow the user\'s language', () => {
  it('writes the shared texts in the language asked for', async () => {
    const { el } = await mount({ locale: 'en', view: 'list', rows: [row({ address: '' })] })

    expect(headers(el)).toEqual(['Project', 'Customer', 'Address', 'Status', 'Last activity', 'Assignee', 'Value'])
    expect(viewButton(el, 'list')?.getAttribute('aria-label')).toBe('List')
  })

  it('uses the app\'s own wording where it gives one', async () => {
    const { el } = await mount({ rows: [row({ address: '' })], texts: { noAddress: 'Adresse mangler' } })

    expect(cards(el)[0].textContent).toContain('Adresse mangler')
    expect(viewButton(el, 'list')?.getAttribute('aria-label')).toBe('Liste')
  })
})
