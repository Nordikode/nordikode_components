// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import { createApp, h, nextTick, type App, type VNode } from 'vue'
import { createVuetify } from 'vuetify'
import { VCard } from 'vuetify/components'
import NkWidgetCard from '../src/widgets/NkWidgetCard.vue'

// Widgetkortet (SIGN-2186): det samme kortet på dashbordet i Sign og på
// Oversikt i Proof. Tittelen er en overskrift på det nivået siden ber om,
// det lille kortet er lavere og tettere, og hodet med antall og knapp lages
// bare når det trengs.

let app: App | null = null

afterEach(() => {
  app?.unmount()
  app = null
  document.body.innerHTML = ''
})

const mount = async (render: () => VNode): Promise<HTMLElement> => {
  const el = document.createElement('div')
  document.body.appendChild(el)
  app = createApp({ render })
  app.use(createVuetify({ components: { VCard } }))
  app.mount(el)
  await nextTick()

  return el
}

describe('NkWidgetCard', () => {
  it('names the card with its title as a heading, and has no head of its own without a count or a button', async () => {
    const el = await mount(() => h(NkWidgetCard, { title: 'Avvik' }, () => h('p', 'innhold')))
    const card = el.querySelector('.nk-widget-card')!

    expect(card.querySelector('h3.nk-widget-card__title')?.textContent?.trim()).toBe('Avvik')
    expect(card.querySelector('.nk-widget-card__head')).toBeNull()
    expect(card.classList.contains('nk-widget-card--small')).toBe(false)
    expect(card.textContent).toContain('innhold')
  })

  it('is the low, tight card when small, and takes the heading level the page asks for', async () => {
    const el = await mount(() => h(NkWidgetCard, { title: 'Prosedyrer', size: 'small', titleTag: 'h2' }))
    const card = el.querySelector('.nk-widget-card')!

    expect(card.classList.contains('nk-widget-card--small')).toBe(true)
    expect(card.querySelector('h2.nk-widget-card__title')?.textContent?.trim()).toBe('Prosedyrer')
  })

  it('puts the title, the count and the button in one head, the button to the right', async () => {
    const el = await mount(() =>
      h(NkWidgetCard, null, {
        title: () => h('a', { href: '/projects' }, 'Prosjekter'),
        badge: () => h('span', { class: 'nk-widget-count' }, '3'),
        actions: () => h('button', { type: 'button' }, 'Nytt prosjekt'),
      }),
    )
    const head = el.querySelector('.nk-widget-card__head')!

    expect(head.querySelector('.nk-widget-card__title a')?.getAttribute('href')).toBe('/projects')
    expect(head.querySelector('.nk-widget-count')?.textContent).toBe('3')
    expect(head.querySelector('.nk-widget-card__actions button')?.textContent).toBe('Nytt prosjekt')
  })
})
