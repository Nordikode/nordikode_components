import { h } from 'vue'
import type { Meta, StoryObj } from '@storybook/vue3-vite'
import NkWidgetCard from '../../widgets/NkWidgetCard.vue'

// Widgetkortet (SIGN-2186): kortet rundt hver widget, det samme på dashbordet i
// Sign og på Oversikt i Proof. Kortet har tittel, et antall rett etter tittelen
// (`#badge`) og en knapp til høyre i hodet (`#actions`). Det lille kortet viser
// ett nøkkeltall. Innholdet bygges med klassene i `widgetCards.css`: nøkkeltall,
// tallfliser, rader, faner og lenkene nederst. Eksempeldataene er norske.

const meta: Meta<typeof NkWidgetCard> = {
  title: 'Komponenter/Widgetkort',
  component: NkWidgetCard,
  parameters: { layout: 'padded' },
}

export default meta
type Story = StoryObj<typeof NkWidgetCard>

const arrow = (): ReturnType<typeof h> =>
  h('svg', { class: 'nk-widget-row__arrow', width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'aria-hidden': 'true' }, [h('path', { d: 'M9 6l6 6-6 6' })])

const row = (title: string, reason: string, trailing?: string): ReturnType<typeof h> =>
  h('a', { class: 'nk-widget-row', href: '#' }, [
    h('span', { class: 'nk-widget-row__body' }, [h('span', { class: 'nk-widget-row__title' }, title), h('span', { class: 'nk-widget-row__reason' }, reason)]),
    trailing ? h('span', { class: 'nk-widget-row__reason' }, trailing) : null,
    arrow(),
  ])

const page = (children: ReturnType<typeof h>[]): ReturnType<typeof h> =>
  h('div', { style: 'background: var(--nk-page); padding: 24px; display: grid; gap: 24px; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); align-items: start' }, children)

/** Det lille kortet: tittel, ett nøkkeltall og én linje. */
export const LitenMedNokkeltall: Story = {
  name: 'Lite kort med nøkkeltall',
  render: () => ({
    setup: () => () =>
      page([
        h(NkWidgetCard, { title: 'Avvik', size: 'small', style: 'min-height: 152px' }, () =>
          h('div', { class: 'nk-widget-figure' }, [h('span', { class: 'nk-widget-figure__value' }, '9'), h('span', { class: 'nk-widget-figure__hint' }, 'åpne · 1 forfalt')]),
        ),
        h(NkWidgetCard, { title: 'Prosedyrer', size: 'small', style: 'min-height: 152px' }, () =>
          h('div', { class: 'nk-widget-figure' }, [h('span', { class: 'nk-widget-figure__value nk-widget-figure__value--urgent' }, '2'), h('span', { class: 'nk-widget-figure__hint' }, 'til deg å lese')]),
        ),
      ]),
  }),
}

/** Et kort med antall i hodet, rader og lenke nederst. */
export const MedRader: Story = {
  name: 'Kort med antall og rader',
  render: () => ({
    setup: () => () =>
      page([
        h(
          NkWidgetCard,
          { title: 'Nye prosjekter' },
          {
            badge: () => h('span', { class: 'nk-widget-count nk-widget-count--urgent' }, '3'),
            actions: () => h('button', { type: 'button', class: 'nk-widget-overflow', style: 'padding: 0' }, 'Ny'),
            default: () => [
              row('Totalrenovering av bad', 'Solheimsveien 12 · venter i 2 dager'),
              row('Nytt tak og etterisolering', 'Fjellveien 8 · venter i 1 dag'),
              row('Tilbygg med garasje', 'Kleppestøveien 21 · kom i dag'),
              h('a', { class: 'nk-widget-more', href: '#' }, 'Åpne alle'),
            ],
          },
        ),
      ]),
  }),
}

/** Faner med antall i pille; den aktive har det dempede blå. */
export const MedFaner: Story = {
  name: 'Kort med faner',
  render: () => ({
    setup: () => () =>
      page([
        h(NkWidgetCard, { title: 'Venter på deg' }, () => [
          h('div', { class: 'nk-widget-tabs', role: 'tablist' }, [
            h('button', { class: 'nk-widget-tab nk-widget-tab--active', role: 'tab', 'aria-selected': 'true', type: 'button' }, ['Mine ', h('span', { class: 'nk-widget-count' }, '6')]),
            h('button', { class: 'nk-widget-tab', role: 'tab', 'aria-selected': 'false', type: 'button' }, ['Forfalt ', h('span', { class: 'nk-widget-count' }, '1')]),
          ]),
          row('Oppstart byggeplass', 'Sjekkliste · Rehabilitering av leilighet', 'Forfalt'),
          row('Vernerunde byggeplass', 'Vernerunde · Totalrenovering av bad', '18. des.'),
        ]),
      ]),
  }),
}

/** Tallfliser: etikett i versaler, tallet og en forklaring. */
export const MedTallfliser: Story = {
  name: 'Kort med tallfliser',
  render: () => ({
    setup: () => () =>
      page([
        h(NkWidgetCard, { title: 'Avvik' }, () =>
          h('div', { style: 'display: grid; gap: 12px; grid-template-columns: repeat(3, minmax(0, 1fr))' }, [
            h('a', { class: 'nk-widget-metric nk-widget-metric--linked', href: '#' }, [h('span', { class: 'nk-widget-metric__label' }, 'Åpne'), h('span', { class: 'nk-widget-metric__value' }, '9'), h('span', { class: 'nk-widget-metric__hint' }, 'ikke lukket ennå')]),
            h('a', { class: 'nk-widget-metric nk-widget-metric--linked nk-widget-metric--negative', href: '#' }, [h('span', { class: 'nk-widget-metric__label' }, 'Forfalt'), h('span', { class: 'nk-widget-metric__value' }, '1'), h('span', { class: 'nk-widget-metric__hint' }, 'fristen er passert')]),
            h('a', { class: 'nk-widget-metric nk-widget-metric--linked', href: '#' }, [h('span', { class: 'nk-widget-metric__label' }, 'Må vurderes'), h('span', { class: 'nk-widget-metric__value' }, '1'), h('span', { class: 'nk-widget-metric__hint' }, 'svar utenfra')]),
          ]),
        ),
      ]),
  }),
}
