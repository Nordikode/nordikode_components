import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'

// Avkrysningsbokser og radioknapper (SIGN-2238): luften ved boksen, boksen ved
// tittelen og avstanden mellom radiovalg er lik i alle Vuetify-appene. Reglene
// ligger i pakkens `style.css` (`components/selectionControls.css`) og henger
// på Vuetifys egen oppbygning — en vanlig `v-checkbox` eller `v-radio-group`.
// Ingen klasse å huske, og ingen app har sin egen kopi.

const meta: Meta = {
  title: 'Komponenter/Avkrysning og radioknapper',
}

export default meta
type Story = StoryObj

const titleStyle = 'display: block; font-weight: 600'
const subStyle = 'color: var(--nk-text-secondary); display: block; font-size: 0.875rem'

// Ved boksen: den kompakte boksen har én enhet luft til teksten. Større bokser
// har luften innebygd, og brytere er urørt.
export const VedBoksen: Story = {
  render: () => ({
    setup() {
      const checked = ref(true)
      const choice = ref('email')
      return { checked, choice }
    },
    template: `
      <div data-story="ved-boksen" style="max-width: 420px">
        <v-checkbox v-model="checked" density="compact" hide-details label="Vis priser per linje" />
        <v-checkbox density="compact" hide-details label="Vis mengder" />
        <v-radio-group v-model="choice" density="compact" hide-details>
          <v-radio label="E-post" value="email" />
          <v-radio label="SMS" value="sms" />
        </v-radio-group>
        <v-checkbox hide-details label="Standard størrelse" />
        <v-switch color="primary" hide-details label="Bryter" />
      </div>
    `,
  }),
}

// Radiovalg: halvannen enhet fra en tekst til den neste, likt enten valget har
// en beskrivelse eller ikke. Knappen står ved tittelen.
export const RadiovalgMedBeskrivelse: Story = {
  render: () => ({
    setup() {
      const kind = ref('packages')
      const items = [
        { value: 'packages', title: 'Pakker', sub: 'Varepakkene firmaet har satt sammen, med produkter og arbeid.' },
        { value: 'templates', title: 'Dokumentmaler', sub: 'Malene firmaet bruker når et tilbud blir til et dokument.' },
        { value: 'none', title: 'Ingenting', sub: '' },
        { value: 'later', title: 'Bestem senere', sub: '' },
      ]
      return { kind, items, titleStyle, subStyle }
    },
    template: `
      <div data-story="radiovalg" style="max-width: 420px">
        <v-radio-group v-model="kind" density="compact" hide-details>
          <v-radio v-for="item in items" :key="item.value" :value="item.value">
            <template #label>
              <span>
                <span :style="titleStyle">{{ item.title }}</span>
                <span v-if="item.sub" :style="subStyle">{{ item.sub }}</span>
              </span>
            </template>
          </v-radio>
        </v-radio-group>
      </div>
    `,
  }),
}

// Samme gruppe i standard størrelse: knappen er høyere, så luften mellom valgene
// er minst 16 px.
export const RadiovalgStandardStorrelse: Story = {
  render: () => ({
    setup() {
      const visibility = ref('company')
      return { visibility, titleStyle, subStyle }
    },
    template: `
      <div data-story="radiovalg-standard" style="max-width: 420px">
        <v-radio-group v-model="visibility" hide-details>
          <v-radio value="private">
            <template #label>
              <span>
                <span :style="titleStyle">Bare meg</span>
                <span :style="subStyle">Malen vises bare for deg.</span>
              </span>
            </template>
          </v-radio>
          <v-radio value="company">
            <template #label>
              <span>
                <span :style="titleStyle">Hele firmaet</span>
                <span :style="subStyle">Alle i Fjord AS kan bruke malen.</span>
              </span>
            </template>
          </v-radio>
          <v-radio label="Ingen" value="none" />
        </v-radio-group>
      </div>
    `,
  }),
}

// Avkrysning med beskrivelse: boksen står ved tittelen. En boks med én linje
// står midt i feltet sitt, som før.
export const AvkrysningMedBeskrivelse: Story = {
  render: () => ({
    setup() {
      const selected = ref(['bathroom'])
      const items = [
        { value: 'bathroom', title: 'Baderom, komplett', sub: '14 produkter · 32 timer' },
        { value: 'kitchen', title: 'Kjøkken, standard', sub: '9 produkter · 18 timer' },
        { value: 'deck', title: 'Terrasse 20 m²', sub: '' },
      ]
      return { selected, items, titleStyle, subStyle }
    },
    template: `
      <div data-story="avkrysning" style="max-width: 420px">
        <v-checkbox v-for="item in items" :key="item.value" v-model="selected" density="compact" hide-details :value="item.value">
          <template #label>
            <span>
              <span :style="titleStyle">{{ item.title }}</span>
              <span v-if="item.sub" :style="subStyle">{{ item.sub }}</span>
            </span>
          </template>
        </v-checkbox>
        <v-checkbox density="compact" hide-details label="Jeg har lest og godtar vilkårene for bruk av tjenesten, og bekrefter at jeg kan godta dem på vegne av firmaet." />
      </div>
    `,
  }),
}

// I en rad eller et kort som har sin egen luft: gruppen er kompakt, så raden
// ikke blir høyere enn teksten, og knappen står ved tittelen.
export const IRadEllerKort: Story = {
  render: () => ({
    setup() {
      const kind = ref('message')
      const cardStyle =
        'border: 1px solid var(--nk-surface-border); border-radius: var(--nk-radius-md); margin-block: 0 var(--nk-space-unit); padding: var(--nk-space-unit) calc(var(--nk-space-unit) * 1.5)'
      return { kind, cardStyle, titleStyle, subStyle }
    },
    template: `
      <div data-story="rad-eller-kort" style="max-width: 420px">
        <v-radio-group v-model="kind" density="compact" hide-details>
          <v-radio :style="cardStyle" value="message">
            <template #label>
              <span>
                <span :style="titleStyle">Spørsmål eller kommentar</span>
                <span :style="subStyle">Bedriften svarer deg her.</span>
              </span>
            </template>
          </v-radio>
          <v-radio :style="cardStyle" value="change">
            <template #label>
              <span>
                <span :style="titleStyle">Jeg vil endre noe</span>
                <span :style="subStyle">Bedriften ser på ønsket ditt og sender et oppdatert tilbud hvis det trengs.</span>
              </span>
            </template>
          </v-radio>
        </v-radio-group>
      </div>
    `,
  }),
}

// Ved siden av et felt: en boks med én linje står midt på feltets høyde, i
// begge størrelser.
export const VedSidenAvEtFelt: Story = {
  render: () => ({
    setup() {
      const checked = ref(true)
      return { checked }
    },
    template: `
      <div data-story="ved-felt" style="display: grid; gap: 16px; max-width: 520px">
        <div style="align-items: start; display: grid; gap: 16px; grid-template-columns: 1fr auto">
          <v-text-field hide-details label="Navn" model-value="Fjord AS" variant="outlined" />
          <v-checkbox v-model="checked" hide-details label="Aktiv" />
        </div>
        <div style="align-items: start; display: grid; gap: 16px; grid-template-columns: 1fr auto">
          <v-text-field density="compact" hide-details label="Navn" model-value="Fjord AS" variant="outlined" />
          <v-checkbox v-model="checked" density="compact" hide-details label="Aktiv" />
        </div>
      </div>
    `,
  }),
}
