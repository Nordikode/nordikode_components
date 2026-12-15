// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { createApp, h, nextTick, reactive, type App } from 'vue'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import NkSortMenu from '../src/components/NkSortMenu.vue'

// Sorteringsknappen i listene (SIGN-2233): én knapp for prosjektlisten og
// appenes egne lister. Det som voktes: knappen bærer navnet appen gir, menyen
// viser valgene med hake ved det valgte, og et valg meldes til eieren.

beforeAll(() => {
  const globals = globalThis as Record<string, unknown>
  globals.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  globals.visualViewport ??= { addEventListener() {}, removeEventListener() {}, width: 1024, height: 768, offsetLeft: 0, offsetTop: 0, scale: 1 }
})

const options = [
  { value: 'desc', title: 'Nyeste først' },
  { value: 'asc', title: 'Eldste først', subtitle: 'Fra starten' },
]

let app: App | null = null
let host: HTMLElement | null = null

function mount(initial: Record<string, unknown> = {}) {
  const state = reactive<Record<string, unknown>>({ modelValue: 'desc', options, label: 'Sorter · Nyeste først', menuLabel: 'Rekkefølge', ...initial })
  const chosen: string[] = []
  host = document.createElement('div')
  document.body.appendChild(host)
  app = createApp({ render: () => h(NkSortMenu, { ...state, 'onUpdate:modelValue': (value: string) => chosen.push(value) } as never) })
  app.use(createVuetify({ components }))
  app.mount(host)

  return { state, chosen }
}

afterEach(() => {
  app?.unmount()
  host?.remove()
  document.body.innerHTML = ''
})

const flush = async (): Promise<void> => {
  await nextTick()
  await new Promise((resolve) => setTimeout(resolve, 0))
  await nextTick()
}

describe('NkSortMenu', () => {
  it('knappen har navnet fra appen, og menyen viser valgene med hake ved det valgte', async () => {
    mount()
    await flush()

    const button = host?.querySelector('[data-testid="nk-sort-menu"]') as HTMLButtonElement
    expect(button.getAttribute('aria-label')).toBe('Sorter · Nyeste først')

    button.click()
    await flush()

    expect(document.querySelector('[role="listbox"], .v-list')?.getAttribute('aria-label')).toBe('Rekkefølge')
    expect(document.querySelector('[data-testid="nk-sort-menu-desc"] .v-list-item__append .v-icon')).not.toBeNull()
    expect(document.querySelector('[data-testid="nk-sort-menu-asc"] .v-list-item__append .v-icon')).toBeNull()
    expect(document.querySelector('[data-testid="nk-sort-menu-asc"]')?.textContent).toContain('Fra starten')
  })

  it('et valg meldes til eieren, og eget test-navn følger knappen og valgene', async () => {
    const { chosen } = mount({ testId: 'project-list-sort' })
    await flush()

    ;(host?.querySelector('[data-testid="project-list-sort"]') as HTMLButtonElement).click()
    await flush()
    ;(document.querySelector('[data-testid="project-list-sort-asc"]') as HTMLElement).click()

    expect(chosen).toEqual(['asc'])
  })

  it('uten et gyldig valg gjelder det første', async () => {
    mount({ modelValue: 'ukjent' })
    await flush()

    ;(host?.querySelector('[data-testid="nk-sort-menu"]') as HTMLButtonElement).click()
    await flush()

    expect(document.querySelector('[data-testid="nk-sort-menu-desc"] .v-list-item__append .v-icon')).not.toBeNull()
  })
})
