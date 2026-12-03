// @vitest-environment happy-dom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, reactive, type App } from 'vue'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'

import NkAddressField from '../src/components/NkAddressField.vue'
import type { NkAddressDetails, NkAddressLookup, NkAddressSuggestions } from '../src/types/NkAddressLookup'

// The address field (SIGN-2048) is the one place an address gets suggestions
// in every app. What is guarded: free text always stands, the lookup is asked
// once per pause in the typing, an answer to an older text never shows, a
// lookup that cannot be used leaves a plain text field, and a typing session
// has one token that ends with the pick.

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

const answer = (primaries: string[], overrides: Partial<NkAddressSuggestions> = {}): NkAddressSuggestions => ({
  available: true,
  attribution: 'Maps Provider',
  suggestions: primaries.map((primary, index) => ({ placeId: `place-${index}-${primary}`, primary, secondary: '0155 Oslo' })),
  ...overrides,
})

const details: NkAddressDetails = {
  address: 'Storgata 12',
  postalCode: '0155',
  city: 'Oslo',
  countryCode: 'NO',
  singleLine: 'Storgata 12, 0155 Oslo',
}

let app: App | null = null
let host: HTMLElement | null = null
let events: Array<[string, unknown]> = []

interface Mounted {
  state: Record<string, unknown>
  input: HTMLInputElement
  type: (text: string) => Promise<void>
  /** The suggestions on screen (the menu is teleported to the body). */
  options: () => HTMLElement[]
}

function mount(lookup: NkAddressLookup | null, initial: Record<string, unknown> = {}): Mounted {
  const state = reactive<Record<string, unknown>>({ modelValue: '', name: 'project-address', label: 'Adresse', lookup, ...initial })
  host = document.createElement('div')
  document.body.appendChild(host)
  app = createApp({
    render: () =>
      h(NkAddressField, {
        ...state,
        'onUpdate:modelValue': (value: string | null) => {
          events.push(['update:modelValue', value])
          state.modelValue = value
        },
        onPick: (value: NkAddressDetails) => events.push(['pick', value]),
      } as never),
  })
  app.use(createVuetify({ components }))
  app.mount(host)

  const input = host.querySelector('input') as HTMLInputElement

  return {
    state,
    input,
    type: async (text: string) => {
      input.focus()
      input.dispatchEvent(new Event('focus'))
      input.value = text
      input.dispatchEvent(new Event('input', { bubbles: true }))
      await nextTick()
    },
    options: () => [...document.body.querySelectorAll<HTMLElement>('.nk-address-field__item')],
  }
}

const settle = async (): Promise<void> => {
  for (let round = 0; round < 6; round += 1) {
    await Promise.resolve()
    await nextTick()
  }
}

beforeEach(() => {
  vi.useFakeTimers()
  events = []
})

afterEach(() => {
  app?.unmount()
  host?.remove()
  document.body.innerHTML = ''
  app = null
  host = null
  vi.useRealTimers()
})

describe('NkAddressField', () => {
  it('lets the person type any address: the text is the value, with or without a lookup', async () => {
    const field = mount(null)

    await field.type('Ukjent vei 99')

    expect(field.state.modelValue).toBe('Ukjent vei 99')
    expect(field.options()).toEqual([])
  })

  it('an empty string is an empty value: the label rests in the field, as with null', async () => {
    const floated = (): boolean => {
      const field = host?.querySelector('.v-field')

      return Boolean(field?.classList.contains('v-field--dirty') || field?.classList.contains('v-field--active'))
    }

    // The owners that keep the address as text hand in an empty string for «no address».
    const field = mount(null, { modelValue: '' })
    await settle()
    expect(field.input.value).toBe('')
    expect(floated()).toBe(false)

    field.state.modelValue = null
    await settle()
    expect(floated()).toBe(false)

    // A real address floats the label, and an owner that empties it again gets the label back in the field.
    field.state.modelValue = 'Storgata 12, 0155 Oslo'
    await settle()
    expect(field.input.value).toBe('Storgata 12, 0155 Oslo')
    expect(floated()).toBe(true)

    field.state.modelValue = ''
    await settle()
    expect(field.input.value).toBe('')
    expect(floated()).toBe(false)
    expect(events).toEqual([])
  })

  it('carries a name and never the browser\'s own address suggestions (SIGN-1907)', () => {
    const field = mount(null)

    expect(field.input.getAttribute('autocomplete')).toBe('off')
    // Vuetify makes the name unique per field, so the browser has nothing to remember it by.
    expect(field.input.getAttribute('name')).toMatch(/^project-address-/)
  })

  it('asks once, 300 ms after the typing stops, and not under three characters', async () => {
    const suggest = vi.fn(async () => answer(['Storgata 12']))
    const field = mount({ suggest, resolve: vi.fn(async () => null) })

    await field.type('St')
    vi.advanceTimersByTime(400)
    expect(suggest).not.toHaveBeenCalled()

    await field.type('Sto')
    vi.advanceTimersByTime(200)
    await field.type('Stor')
    vi.advanceTimersByTime(299)
    expect(suggest).not.toHaveBeenCalled()

    vi.advanceTimersByTime(1)
    await settle()

    expect(suggest).toHaveBeenCalledTimes(1)
    expect(suggest.mock.calls[0]?.[0]).toBe('Stor')
    expect(field.options().map((option) => option.textContent)).toEqual(['Storgata 120155 Oslo'])
  })

  it('shows the provider\'s attribution under the suggestions, untranslated', async () => {
    const field = mount({ suggest: async () => answer(['Storgata 12']), resolve: async () => null })

    await field.type('Storgata')
    vi.advanceTimersByTime(300)
    await settle()

    const attribution = document.body.querySelector('.nk-address-field__attribution')

    expect(attribution?.textContent).toBe('Maps Provider')
    expect(attribution?.getAttribute('translate')).toBe('no')
  })

  it('drops an answer to a text the person has typed past', async () => {
    const pending: Array<(value: NkAddressSuggestions) => void> = []
    const suggest = vi.fn(() => new Promise<NkAddressSuggestions>((resolve) => pending.push(resolve)))
    const field = mount({ suggest, resolve: async () => null })

    await field.type('Storg')
    vi.advanceTimersByTime(300)
    await field.type('Kirkeveien')
    vi.advanceTimersByTime(300)
    expect(suggest).toHaveBeenCalledTimes(2)

    // The newer text is answered first, then the older one arrives late.
    pending[1]?.(answer(['Kirkeveien 3']))
    await settle()
    pending[0]?.(answer(['Storgata 12']))
    await settle()

    expect(field.options().map((option) => option.textContent)).toEqual(['Kirkeveien 30155 Oslo'])
  })

  it('is a plain text field when the lookup cannot be used: no list, and the lookup is left alone for a while', async () => {
    const suggest = vi.fn(async () => answer([], { available: false, attribution: null }))
    const field = mount({ suggest, resolve: async () => null }, { labels: { noMatches: 'Ingen adresser' } })

    await field.type('Storgata')
    vi.advanceTimersByTime(300)
    await settle()

    expect(field.options()).toEqual([])
    expect(document.body.textContent).not.toContain('Ingen adresser')

    await field.type('Storgata 1')
    vi.advanceTimersByTime(300)
    await settle()
    expect(suggest).toHaveBeenCalledTimes(1)

    vi.advanceTimersByTime(60_000)
    await field.type('Storgata 12')
    vi.advanceTimersByTime(300)
    await settle()
    expect(suggest).toHaveBeenCalledTimes(2)
    expect(field.state.modelValue).toBe('Storgata 12')
  })

  it('stays a plain text field when the lookup fails', async () => {
    const field = mount({
      suggest: async () => {
        throw new Error('network')
      },
      resolve: async () => null,
    })

    await field.type('Storgata')
    vi.advanceTimersByTime(300)
    await settle()

    expect(field.options()).toEqual([])
    expect(field.state.modelValue).toBe('Storgata')
  })

  it('says «no addresses» only when the app gave the text and the lookup answered with nothing', async () => {
    const field = mount({ suggest: async () => answer([]), resolve: async () => null }, { labels: { noMatches: 'Ingen adresser' } })

    await field.type('Zzzzz')
    vi.advanceTimersByTime(300)
    await settle()

    expect(document.body.textContent).toContain('Ingen adresser')
  })

  it('writes the whole address on a pick, tells the owner the parts, and starts a new typing session', async () => {
    const suggest = vi.fn(async () => answer(['Storgata 12']))
    const resolve = vi.fn(async () => details)
    const field = mount({ suggest, resolve })

    await field.type('Storg')
    vi.advanceTimersByTime(300)
    await settle()
    await field.type('Storga')
    vi.advanceTimersByTime(300)
    await settle()

    const firstToken = suggest.mock.calls[0]?.[1]

    // One token for the whole typing session, in the shape the platform accepts.
    expect(firstToken).toMatch(/^[A-Za-z0-9_-]{1,36}$/)
    expect(suggest.mock.calls[1]?.[1]).toBe(firstToken)

    field.options()[0]?.click()
    await settle()

    expect(resolve).toHaveBeenCalledWith('place-0-Storgata 12', firstToken)
    expect(field.state.modelValue).toBe('Storgata 12, 0155 Oslo')
    expect(events.filter(([name]) => name === 'pick')).toEqual([['pick', details]])

    // The text the field wrote itself is not looked up again.
    vi.advanceTimersByTime(1000)
    await settle()
    expect(suggest).toHaveBeenCalledTimes(2)

    await field.type('Kirkeveien')
    vi.advanceTimersByTime(300)
    await settle()

    expect(suggest).toHaveBeenCalledTimes(3)
    expect(suggest.mock.calls[2]?.[1]).not.toBe(firstToken)
  })

  it('writes only the street line with fill="street"', async () => {
    const field = mount({ suggest: async () => answer(['Storgata 12']), resolve: async () => ({ ...details, address: 'Storgata 12 B' }) }, { fill: 'street' })

    await field.type('Storg')
    vi.advanceTimersByTime(300)
    await settle()
    field.options()[0]?.click()
    await settle()

    expect(field.state.modelValue).toBe('Storgata 12 B')
    expect(events.some(([name]) => name === 'pick')).toBe(true)
  })

  it('keeps the suggestion\'s own text when the lookup does not know the place', async () => {
    const field = mount({ suggest: async () => answer(['Storgata 12']), resolve: async () => null })

    await field.type('Storg')
    vi.advanceTimersByTime(300)
    await settle()
    field.options()[0]?.click()
    await settle()

    expect(field.state.modelValue).toBe('Storgata 12, 0155 Oslo')
    expect(events.some(([name]) => name === 'pick')).toBe(false)
  })

  it('sends the country only when the person chose one', async () => {
    const suggest = vi.fn(async () => answer(['Storgata 12']))
    const field = mount({ suggest, resolve: async () => null })

    await field.type('Storg')
    vi.advanceTimersByTime(300)
    await settle()
    expect(suggest.mock.calls[0]?.[2]).toBeUndefined()

    field.state.countryCode = 'SE'
    await field.type('Storgatan')
    vi.advanceTimersByTime(300)
    await settle()
    expect(suggest.mock.calls[1]?.[2]).toBe('SE')
  })

  it('can be picked with the keyboard: arrow down to the suggestion and Enter', async () => {
    const field = mount({ suggest: async () => answer(['Storgata 12']), resolve: async () => details })

    await field.type('Storg')
    vi.advanceTimersByTime(300)
    await settle()

    const option = field.options()[0]

    expect(option).toBeDefined()
    option?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    await settle()

    expect(field.state.modelValue).toBe('Storgata 12, 0155 Oslo')
  })
})
