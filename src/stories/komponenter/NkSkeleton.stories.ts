import { h } from 'vue'
import type { Meta, StoryObj } from '@storybook/vue3-vite'
import NkSkeleton from '../../components/NkSkeleton.vue'

// Skeleton (SIGN-2085): formen på innholdet mens det hentes.
// Regelen: «ukjent er aldri det samme som tom». En flate viser aldri tom-tekst,
// «opprett»-knapp, lås eller standardverdi før svaret er kommet — den viser formen.
// `type` gir Vuetifys bein (lister, tabeller, kort); uten `type` er det én strek
// i tekstlinjen (et tall, en etikett, en knapp). `label` leses opp og kommer fra appen.

const meta: Meta<typeof NkSkeleton> = {
  title: 'Komponenter/NkSkeleton',
  component: NkSkeleton,
  argTypes: {
    type: { control: 'text' },
    width: { control: 'text' },
    height: { control: 'text' },
  },
}

export default meta
type Story = StoryObj<typeof NkSkeleton>

// Tilbudslinjene i Sign mens tilbudet hentes.
export const Tabellrader: Story = {
  args: { type: 'table-row-divider@4', label: 'Henter tilbudet…' },
}

// Prosjektlisten ved første lasting.
export const Listerader: Story = {
  args: { type: 'list-item-two-line@5', label: 'Laster prosjekter…' },
}

// Ett tall i en setning: «Sum eks. mva» mens beløpet regnes.
export const StrekITekst: Story = {
  render: () =>
    h('p', { style: 'display:flex;gap:12px;align-items:center;margin:0' }, [
      'Sum eks. mva',
      h(NkSkeleton, { width: '96px', label: 'Henter summen…' }),
    ]),
}

// En knapp som kommer: plassen holdes av, så raden ikke flytter seg.
export const KnappSomKommer: Story = {
  args: { width: '112px', height: '36px' },
}
