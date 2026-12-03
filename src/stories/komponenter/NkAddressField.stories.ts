import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import NkAddressField from '../../components/NkAddressField.vue'
import type { NkAddressDetails, NkAddressLookup } from '../../types/NkAddressLookup'

// Eksempeldata: tenkte adresser. Oppslaget her svarer fra en fast liste —
// i appene kommer det fra `createAddressLookup()` i `@nordikode/app-core`.
const places: Array<NkAddressDetails & { placeId: string }> = [
  { placeId: 'p1', address: 'Storgata 12', postalCode: '0155', city: 'Oslo', countryCode: 'NO', singleLine: 'Storgata 12, 0155 Oslo' },
  { placeId: 'p2', address: 'Storgata 12B', postalCode: '5003', city: 'Bergen', countryCode: 'NO', singleLine: 'Storgata 12B, 5003 Bergen' },
  { placeId: 'p3', address: 'Kirkeveien 3', postalCode: '7011', city: 'Trondheim', countryCode: 'NO', singleLine: 'Kirkeveien 3, 7011 Trondheim' },
]

const lookup: NkAddressLookup = {
  suggest: async (query) => ({
    available: true,
    attribution: 'Kartleverandøren',
    suggestions: places
      .filter((place) => (place.singleLine ?? '').toLowerCase().includes(query.toLowerCase()))
      .map((place) => ({ placeId: place.placeId, primary: place.address ?? '', secondary: `${place.postalCode} ${place.city}` })),
  }),
  resolve: async (placeId) => places.find((place) => place.placeId === placeId) ?? null,
}

const unavailable: NkAddressLookup = {
  suggest: async () => ({ available: false, attribution: null, suggestions: [] }),
  resolve: async () => null,
}

const meta: Meta<typeof NkAddressField> = {
  title: 'Komponenter/NkAddressField',
  component: NkAddressField,
}

export default meta

type Story = StoryObj<typeof NkAddressField>

/** Prosjektets adresse: hele adressen på én linje. Skriv «stor» for forslag. */
export const HeleAdressen: Story = {
  render: () => ({
    components: { NkAddressField },
    setup: () => ({ address: ref<string | null>(''), lookup }),
    template: `
      <div style="max-width: 420px">
        <NkAddressField v-model="address" :labels="{ suggestions: 'Adresseforslag', noMatches: 'Fant ingen adresser' }" :lookup="lookup" label="Adresse" name="project-address" density="comfortable" variant="outlined" />
        <p style="margin-top: 12px">Verdi: «{{ address }}»</p>
      </div>
    `,
  }),
}

/** Kontaktskjemaet: feltet får gatelinjen, og skjemaet fyller postnummer og sted fra `pick`. */
export const BareGatelinjen: Story = {
  render: () => ({
    components: { NkAddressField },
    setup: () => {
      const address = ref<string | null>('')
      const postalCode = ref('')
      const city = ref('')
      const onPick = (details: NkAddressDetails): void => {
        postalCode.value = details.postalCode ?? ''
        city.value = details.city ?? ''
      }

      return { address, postalCode, city, lookup, onPick }
    },
    template: `
      <div style="display: flex; flex-direction: column; gap: 10px; max-width: 420px">
        <NkAddressField v-model="address" fill="street" :lookup="lookup" label="Adresse" name="contact-address" density="comfortable" variant="outlined" @pick="onPick" />
        <div style="display: flex; gap: 12px">
          <v-text-field v-model="postalCode" density="comfortable" label="Postnummer" style="max-width: 140px" variant="outlined" />
          <v-text-field v-model="city" density="comfortable" label="Sted" variant="outlined" />
        </div>
      </div>
    `,
  }),
}

/** Oppslaget kan ikke brukes: feltet er et vanlig tekstfelt, uten liste og uten melding. */
export const UtenOppslag: Story = {
  render: () => ({
    components: { NkAddressField },
    setup: () => ({ address: ref<string | null>('Storgata 12, 0155 Oslo'), lookup: unavailable }),
    template: `<div style="max-width: 420px"><NkAddressField v-model="address" :lookup="lookup" label="Adresse" name="project-address" density="comfortable" variant="outlined" /></div>`,
  }),
}
