import { createApp, h, nextTick, reactive, type App, type Component } from 'vue'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import type { Contact } from '../../src/contacts/contacts'

/** What happy-dom lacks for Vuetify's components. Call in `beforeAll`. */
export const installBrowserStubs = (): void => {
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
}

export const contact = (id: string, overrides: Partial<Contact> = {}): Contact => ({
  id,
  kind: 'person',
  roles: [],
  name: `Kontakt ${id}`,
  company_name: null,
  org_number: null,
  website: null,
  contact_name: null,
  phone_number: null,
  email: null,
  address: null,
  postal_code: null,
  city: null,
  notes: null,
  tags: [],
  contact_persons: [],
  trades: [],
  rating: null,
  jobs_count: 0,
  source_key: null,
  origin: 'manual',
  country: null,
  created_at: null,
  updated_at: null,
  ...overrides,
})

export interface Mounted {
  host: HTMLElement
  props: Record<string, unknown>
  events: Array<[string, unknown[]]>
  emitted: (name: string) => unknown[][]
  exposed: () => Record<string, unknown>
  unmount: () => void
}

let mounted: Array<{ app: App; host: HTMLElement }> = []

/** Mounts a component with Vuetify, records every event in `listeners`, and gives the exposed instance. */
export const mountComponent = (
  component: Component,
  initial: Record<string, unknown>,
  listeners: string[] = [],
  slots: Record<string, (props: never) => unknown> = {},
): Mounted => {
  const props = reactive<Record<string, unknown>>({ ...initial })
  const events: Array<[string, unknown[]]> = []
  let instance: Record<string, unknown> = {}
  const host = document.createElement('div')
  document.body.appendChild(host)

  const handlers = Object.fromEntries(
    listeners.map((name) => [
      `on${name.charAt(0).toUpperCase()}${name.slice(1)}`,
      (...args: unknown[]) => {
        events.push([name, args])
      },
    ]),
  )

  const app = createApp({
    render: () =>
      h(
        component,
        {
          ...props,
          ...handlers,
          ref: (value: unknown) => {
            instance = (value as Record<string, unknown>) ?? {}
          },
        } as never,
        slots as never,
      ),
  })
  app.use(createVuetify({ components }))
  app.mount(host)
  mounted.push({ app, host })

  return {
    host,
    props,
    events,
    emitted: (name) => events.filter(([event]) => event === name).map(([, args]) => args),
    exposed: () => instance,
    unmount: () => app.unmount(),
  }
}

export const unmountAll = (): void => {
  for (const { app, host } of mounted) {
    app.unmount()
    host.remove()
  }

  mounted = []
  document.body.innerHTML = ''
}

export const settle = async (): Promise<void> => {
  for (let round = 0; round < 4; round += 1) {
    await Promise.resolve()
    await nextTick()
  }
}

/** Types into an input the way a person does. */
export const type = async (input: Element | null | undefined, value: string): Promise<void> => {
  const field = input as HTMLInputElement
  field.value = value
  field.dispatchEvent(new Event('input', { bubbles: true }))
  await nextTick()
}

/** The input (or textarea) of the Vuetify field with this label. */
export const fieldByLabel = (root: ParentNode, label: string): HTMLInputElement | HTMLTextAreaElement | null => {
  for (const candidate of root.querySelectorAll<HTMLElement>('.v-input')) {
    const text = candidate.querySelector('label')?.textContent?.trim()

    if (text === label) {
      return candidate.querySelector('input, textarea')
    }
  }

  return null
}

export const buttonByText = (root: ParentNode, text: string): HTMLElement | null =>
  [...root.querySelectorAll<HTMLElement>('button, .v-chip')].find((button) => button.textContent?.trim() === text) ?? null
