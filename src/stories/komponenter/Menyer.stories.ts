import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'

// Menyer og nedtrekkslister (SIGN-2237): menystilen fra Sign gjelder alle
// Vuetify-appene. Den ligger i pakkens `style.css` (`components/menus.css`) og
// henger på Vuetifys egen oppbygning — en vanlig `v-menu` med en `v-list`, og
// listen i `v-select`/`v-autocomplete`/`v-combobox`. Ingen klasse å huske, og
// ingen app har sin egen kopi. Bytt «Produkt» i verktøylinjen for å se
// markeringen i hver apps palett, og «Modus» for mørk.

const meta: Meta = {
  title: 'Komponenter/Menyer',
}

export default meta
type Story = StoryObj

// Handlingsmeny: ikon tett på etiketten, seksjonsnavn som liten versal-etikett,
// strek mellom gruppene.
export const Handlingsmeny: Story = {
  render: () => ({
    setup() {
      const open = ref(true)
      return { open }
    },
    template: `
      <div style="min-height: 320px">
        <v-menu v-model="open" location="bottom start">
          <template #activator="{ props }">
            <v-btn v-bind="props" variant="tonal" append-icon="mdi-menu-down">Legg til</v-btn>
          </template>
          <v-list>
            <v-list-subheader>Fra registeret</v-list-subheader>
            <v-list-item prepend-icon="mdi-package-variant-closed" title="Produkt" />
            <v-list-item prepend-icon="mdi-package-variant" title="Pakke" />
            <v-divider />
            <v-list-subheader>Egen linje</v-list-subheader>
            <v-list-item prepend-icon="mdi-text" title="Tom linje" />
            <v-list-item prepend-icon="mdi-format-title" title="Overskrift" />
          </v-list>
        </v-menu>
      </div>
    `,
  }),
}

// Nedtrekksliste: valgt rad har appens rolige markering, ikke feltets
// handlingsfarge.
export const Nedtrekksliste: Story = {
  render: () => ({
    setup() {
      const value = ref('tiling')
      const items = [
        { value: 'carpentry', title: 'Tømrer' },
        { value: 'tiling', title: 'Flislegger' },
        { value: 'plumbing', title: 'Rørlegger' },
        { value: 'electrical', title: 'Elektriker' },
        { value: 'painting', title: 'Maler' },
      ]
      return { value, items }
    },
    template: `
      <div style="max-width: 320px; min-height: 320px">
        <v-select v-model="value" :items="items" label="Fag" :menu="true" />
      </div>
    `,
  }),
}

// Rader med forklaring: navnet står halvfet i blekk, forklaringen dempet og i
// sin helhet — også på valgt rad.
export const MedForklaring: Story = {
  render: () => ({
    setup() {
      const value = ref('fixed')
      const items = [
        { value: 'fixed', title: 'Fast pris', subtitle: 'Kunden betaler summen i tilbudet, uansett hvor lang tid jobben tar.' },
        { value: 'estimate', title: 'Prisoverslag', subtitle: 'Summen er et anslag. Den endelige prisen kan bli noe høyere eller lavere.' },
        { value: 'hourly', title: 'Regningsarbeid', subtitle: 'Kunden betaler for timene og materialene som faktisk går med.' },
      ]
      return { value, items }
    },
    template: `
      <div style="max-width: 360px; min-height: 360px">
        <v-select v-model="value" :items="items" label="Pristype" :menu="true">
          <template #item="{ props, item }">
            <v-list-item v-bind="props" lines="three" :subtitle="item.subtitle" :title="item.title" />
          </template>
        </v-select>
      </div>
    `,
  }),
}
