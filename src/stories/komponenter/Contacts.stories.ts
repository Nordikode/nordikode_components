import { ref } from 'vue'
import type { Meta, StoryObj } from '@storybook/vue3-vite'
import ContactDetailsCard from '../../contacts/ContactDetailsCard.vue'
import ContactForm from '../../contacts/ContactForm.vue'
import ContactListPane from '../../contacts/ContactListPane.vue'
import ContactPersonsCard from '../../contacts/ContactPersonsCard.vue'
import ContactPersonsPanel from '../../contacts/ContactPersonsPanel.vue'
import ContactPickerField from '../../contacts/ContactPickerField.vue'
import ContactQuickCreateForm from '../../contacts/ContactQuickCreateForm.vue'
import ContactSuggestField from '../../contacts/ContactSuggestField.vue'
import type {
  Contact,
  ContactInput,
  ContactKind,
  ContactMatchResult,
  ContactPersonInput,
  ContactSuggestChoice,
  ContactSuggestGroup,
  ContactSuggestItem,
} from '../../contacts/contacts'

// Kontaktregisteret (SIGN-2048): byggeklossene fra `@nordikode/components/contacts`,
// flyttet hit fra Sign så Sign og Sketch viser ett register likt. Appen eier
// dataene (`@nordikode/app-core/contacts` har lageret, søket og den koblede
// velgeren) og gir komponentene brukerens språk (`locale`); tekstene ligger i pakka.
// Eksempeldataene er oppdiktet.

const contact = (id: string, overrides: Partial<Contact>): Contact => ({
  id,
  kind: 'person',
  roles: [],
  name: '',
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
  created_at: '2025-03-14T10:00:00Z',
  updated_at: null,
  ...overrides,
})

const kari = contact('c1', {
  name: 'Kari Hansen',
  roles: ['CUSTOMER'],
  email: 'kari.hansen@example.test',
  phone_number: '+4790090090',
  address: 'Fjellveien 12',
  postal_code: '5019',
  city: 'Bergen',
  notes: 'Ringer helst etter kl. 16.',
})

const fjordbygg = contact('c2', {
  kind: 'company',
  name: 'Fjordbygg AS',
  roles: ['CUSTOMER', 'VENDOR'],
  contact_name: 'Ola Nordmann',
  email: 'post@fjordbygg.example.test',
  phone_number: '+4755000000',
  org_number: '999 888 777',
  website: 'fjordbygg.example.test',
  city: 'Bergen',
  tags: ['borettslag'],
  contact_persons: [
    { name: 'Ola Nordmann', role: 'Daglig leder', phone_number: '+4790000001', email: 'ola@fjordbygg.example.test' },
    { name: 'Lise Moe', role: 'Prosjektleder', phone_number: null, email: 'lise@fjordbygg.example.test' },
  ],
})

const vestror = contact('c3', { kind: 'company', name: 'Vestrør AS', roles: ['SUBCONTRACTOR'], rating: 4, contact_name: 'Per Olsen', trades: ['Rørlegger'] })

const meta: Meta<typeof ContactListPane> = {
  title: 'Komponenter/Kontakter',
  component: ContactListPane,
}

export default meta
type Story = StoryObj<typeof ContactListPane>

/** Listen: bokstavgrupper, person eller bedrift, roller som brikker, sider. Søk og filter skjer hos appen. */
export const Liste: Story = {
  render: () => ({
    components: { ContactListPane },
    setup: () => {
      const search = ref('')
      const filter = ref('all')
      const ascending = ref(true)

      return {
        search,
        filter,
        ascending,
        contacts: [kari, fjordbygg, vestror],
        filters: [
          { value: 'all', label: 'Alle' },
          { value: 'customers', label: 'Kunder' },
        ],
        meta: { total: 3, page: 1, perPage: 25, lastPage: 1, hasNextPage: false, hasPreviousPage: false },
      }
    },
    template: `
      <div style="display: flex; height: 520px; max-width: 520px">
        <ContactListPane
          v-model:search="search"
          :active-filter="filter"
          can-create
          :contacts="contacts"
          :filters="filters"
          :loading="false"
          locale="no"
          :meta="meta"
          :sort-ascending="ascending"
          @filter="filter = $event"
          @toggle-sort="ascending = !ascending"
        />
      </div>
    `,
  }),
}

/**
 * Kolonner fra appen (SIGN-2231): overskriftene i `#columns-head` står på samme
 * linje som «Kontakter», til høyre, over cellene appen legger i `#row-columns`.
 */
export const MedKolonner: Story = {
  render: () => ({
    components: { ContactListPane },
    setup: () => ({
      contacts: [kari, fjordbygg, vestror],
      meta: { total: 3, page: 1, perPage: 25, lastPage: 1, hasNextPage: false, hasPreviousPage: false },
      columns: 'display: grid; grid-template-columns: repeat(2, calc(var(--nk-space-unit) * 12)); gap: calc(var(--nk-space-unit) * 2)',
    }),
    template: `
      <div style="display: flex; height: 520px; max-width: 760px">
        <ContactListPane combined :contacts="contacts" :loading="false" locale="no" :meta="meta" search="">
          <template #columns-head>
            <span :style="columns + '; color: var(--nk-text-secondary); font-size: 0.68rem; font-weight: 700; text-transform: uppercase'">
              <span>Siste kontakt</span><span>Åpne tilbud</span>
            </span>
          </template>
          <template #row-columns>
            <span :style="columns"><span>8. des.</span><span>1</span></span>
          </template>
        </ContactListPane>
      </div>
    `,
  }),
}

/** Skjemaet for ny og endret kontakt. Her kan bare kunderollen slås av og på, slik en app uten underleverandører gjør det. */
export const Skjema: Story = {
  render: () => ({
    components: { ContactForm },
    setup: () => {
      const saved = ref<ContactInput | null>(null)

      return { saved, contact: fjordbygg, editableRoles: ['CUSTOMER'] }
    },
    template: `
      <div style="max-width: 640px">
        <ContactForm :contact="contact" default-country-code="NO" :editable-roles="editableRoles" locale="no" @submit="saved = $event" />
        <pre v-if="saved" style="font-size: 12px; margin-top: 12px">{{ saved }}</pre>
      </div>
    `,
  }),
}

/** Kortene på kontaktsiden: detaljer og kontaktpersoner. */
export const Kort: Story = {
  render: () => ({
    components: { ContactDetailsCard, ContactPersonsCard },
    setup: () => ({ company: fjordbygg, person: kari }),
    template: `
      <div style="display: grid; gap: 16px; grid-template-columns: repeat(2, minmax(0, 360px))">
        <div style="display: flex; flex-direction: column; gap: 16px">
          <ContactPersonsCard :contact="company" locale="no" />
          <ContactDetailsCard :contact="company" locale="no" />
        </div>
        <ContactDetailsCard can-delete :contact="person" locale="no" />
      </div>
    `,
  }),
}

/** Skjemaet på en egen side: hver seksjon er sin egen flate, og kontaktpersonene holdes et annet sted (Sign: egen fane). */
export const SkjemaSomSide: Story = {
  render: () => ({
    components: { ContactForm },
    setup: () => ({ contact: fjordbygg }),
    template: `
      <div style="max-width: 760px">
        <ContactForm :contact="contact" default-country-code="NO" heading-tag="h2" hide-actions hide-contact-persons locale="no" surface="cards" />
      </div>
    `,
  }),
}

/** Kontaktpersonene til en bedrift som egen flate: legg til, rediger, gjør til primær og fjern. Eieren lagrer hele listen. */
export const Kontaktpersoner: Story = {
  render: () => ({
    components: { ContactPersonsPanel },
    setup: () => {
      const company = ref<Contact>({ ...fjordbygg })
      const save = async (persons: ContactPersonInput[]): Promise<void> => {
        company.value = {
          ...company.value,
          contact_persons: persons.map((person) => ({
            name: person.name,
            role: person.role ?? null,
            phone_number: person.phone_number ?? null,
            email: person.email ?? null,
          })),
        }
      }

      return { company, save }
    },
    template: `
      <div style="max-width: 860px">
        <ContactPersonsPanel can-manage :contact="company" default-country-code="NO" locale="no" :save="save" />
      </div>
    `,
  }),
}

/** Hurtigopprettelsen: eieren sjekker registeret og gir treffene tilbake. Her finnes e-posten fra før. */
export const Hurtigopprettelse: Story = {
  render: () => ({
    components: { ContactQuickCreateForm },
    setup: () => {
      const matches = ref<ContactMatchResult | null>(null)
      const onSubmit = (input: ContactInput): void => {
        matches.value = input.email === kari.email ? { exact: [kari], similar: [] } : { exact: [], similar: [] }
      }

      return { matches, onSubmit, prefill: { name: 'Kari Hansen', email: kari.email } }
    },
    template: `
      <div style="max-width: 460px">
        <ContactQuickCreateForm default-country-code="NO" locale="no" :matches="matches" prefer-role="CUSTOMER" :prefill="prefill" @invalidate="matches = null" @submit="onSubmit" />
      </div>
    `,
  }),
}

/** Kontaktfeltet i et skjema: tomt, og med en valgt kontakt som får kunderollen når den brukes. */
export const Kontaktfelt: Story = {
  render: () => ({
    components: { ContactPickerField },
    setup: () => ({ chosen: vestror }),
    template: `
      <div style="display: flex; flex-direction: column; gap: 16px; max-width: 420px">
        <ContactPickerField label="Kunde" locale="no" :model-value="null" prefer-role="CUSTOMER" />
        <ContactPickerField :contact="chosen" label="Kunde" locale="no" :model-value="chosen.id" prefer-role="CUSTOMER" />
      </div>
    `,
  }),
}

// Kundefeltet man skriver i (SIGN-2291): for korte skjemaer der navnet er kjent.
// Eieren søker og gir radene; her er «registeret» to oppdiktede kontakter.
export const Kundefelt: Story = {
  render: () => ({
    components: { ContactSuggestField },
    setup: () => {
      const register: ContactSuggestItem[] = [
        { key: kari.id, name: kari.name, kind: 'person', subline: '900 90 090 · Bergen' },
        { key: fjordbygg.id, name: fjordbygg.name, kind: 'company', subline: 'Ola Nordmann · Bergen' },
      ]
      const search = ref('')
      const chosen = ref<ContactSuggestChoice | null>(null)
      const groups = (): ContactSuggestGroup[] => {
        const wanted = search.value.trim().toLocaleLowerCase()

        return wanted === ''
          ? []
          : [{ key: 'register', title: 'I registeret', items: register.filter((item) => item.name.toLocaleLowerCase().includes(wanted)) }]
      }
      const pick = (item: ContactSuggestItem): void => {
        chosen.value = { name: item.name, kind: item.kind ?? 'person', subline: item.subline }
        search.value = ''
      }
      const create = (name: string): void => {
        chosen.value = { name, kind: 'person', isNew: true }
        search.value = ''
      }
      const setKind = (kind: ContactKind): void => {
        if (chosen.value) {
          chosen.value = { ...chosen.value, kind }
        }
      }

      return { search, chosen, groups, pick, create, setKind, filled: { name: 'Fjordbygg AS', kind: 'company', subline: 'post@fjordbygg.example.test' } }
    },
    template: `
      <div style="display: flex; flex-direction: column; gap: 24px; max-width: 420px">
        <ContactSuggestField
          v-model:search="search"
          allow-create
          :chosen="chosen"
          :groups="groups()"
          label="Kunde (valgfritt)"
          locale="no"
          name="story-customer"
          prefer-role="CUSTOMER"
          @clear="chosen = null"
          @commit="create"
          @create="create"
          @pick="pick"
          @update:kind="setKind"
        />
        <ContactSuggestField :chosen="filled" label="Kunde (valgfritt)" locale="no" name="story-customer-filled" prefer-role="CUSTOMER" prefilled />
      </div>
    `,
  }),
}
