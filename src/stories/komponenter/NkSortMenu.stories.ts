import { h, ref } from 'vue'
import type { Meta, StoryObj } from '@storybook/vue3-vite'
import NkSortMenu from '../../components/NkSortMenu.vue'

// Sorteringsknappen i listene (SIGN-2233): et lite ikon i dempet farge med
// valgt rekkefølge i verktøytipset, og en meny med hake ved det som er valgt.
// Appen eier valgene og tekstene.

const meta: Meta<typeof NkSortMenu> = {
  title: 'Komponenter/NkSortMenu',
  component: NkSortMenu,
}

export default meta
type Story = StoryObj<typeof NkSortMenu>

const story = (options: { value: string; title: string; subtitle?: string }[], name: string): Story => ({
  render: () => ({
    setup() {
      const sort = ref(options[0].value)
      const label = () => `${name} · ${options.find((option) => option.value === sort.value)?.title ?? ''}`

      return () =>
        h(NkSortMenu, {
          modelValue: sort.value,
          options,
          label: label(),
          menuLabel: 'Rekkefølge',
          'onUpdate:modelValue': (value: string) => (sort.value = value),
        })
    },
  }),
})

// Aktivitetslisten i Sign: to rekkefølger.
export const Aktivitet: Story = story(
  [
    { value: 'desc', title: 'Nyeste først' },
    { value: 'asc', title: 'Eldste først' },
  ],
  'Sorter aktiviteten',
)

// Prosjektlisten: valg med forklaring under.
export const MedForklaring: Story = story(
  [
    { value: 'attention', title: 'Trenger tilsyn øverst', subtitle: 'Prosjekter som venter på deg' },
    { value: 'activity', title: 'Sist aktivitet øverst', subtitle: 'Det som nettopp har skjedd' },
  ],
  'Sorter prosjekter',
)
