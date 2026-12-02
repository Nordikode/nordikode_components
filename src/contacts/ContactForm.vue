<script setup lang="ts">
/**
 * The contact form (SIGN-2048, moved from Sign): person or company, roles,
 * name and channels, address, tags, notes and contact persons — for a new
 * contact and for changing one. The form holds what the person types and
 * hands the owner the finished input (`submit`); the owner saves it.
 *
 * - `editableRoles` says which roles the person may switch here. A role the
 *   contact has but the app does not let the person switch is shown as it
 *   is. Fields that belong to a role the app works with go in the slot
 *   `#role-fields="{ roles, hasRole }"` (Sign: trades and rating for a
 *   subcontractor); the owner adds them to the input.
 * - With `addressLookup`, the street field suggests addresses, and a picked
 *   address fills postal code and city (and the country that is saved).
 * - The form starts from `contact` (or `initialValues` for a new one) when it
 *   is mounted. A contact that changes underneath does not overwrite what
 *   the person has typed: give the form a `key`, or call `reset()`.
 */
import { computed, ref, watch } from 'vue'
import NkAddressField from '../components/NkAddressField.vue'
import PhoneNumberInput from '../components/PhoneNumberInput.vue'
import type { NkAddressDetails, NkAddressLookup } from '../types/NkAddressLookup'
import ContactRoleChip from './ContactRoleChip.vue'
import {
  CONTACT_ROLES,
  initialContactKind,
  type Contact,
  type ContactInput,
  type ContactKind,
  type ContactPersonForm,
  type ContactRole,
} from './contacts'
import { contactTexts } from './contactTexts'

const props = withDefaults(
  defineProps<{
    /** The user's language. */
    locale?: string | null
    /** The contact that is changed; null = a new contact. */
    contact?: Contact | null
    /** What a new contact starts with (e.g. the supplier read from a price list). */
    initialValues?: Partial<ContactInput> | null
    /** The roles a new contact starts with (the tab's role). */
    initialRoles?: readonly ContactRole[]
    /** The roles the person may switch on and off here. Default: all. */
    editableRoles?: readonly ContactRole[]
    /** The company's country (ISO 3166-1 alpha-2): the phone fields start with it. Never a constant. */
    defaultCountryCode?: string | null
    /** Address suggestions for the street field. Without it the field is a plain text field. */
    addressLookup?: NkAddressLookup | null
    saving?: boolean
    /** The owner has its own save bar: the form's «Cancel» and «Save» are left out. */
    hideActions?: boolean
  }>(),
  {
    locale: null,
    contact: null,
    initialValues: null,
    initialRoles: () => [],
    editableRoles: () => CONTACT_ROLES,
    defaultCountryCode: null,
    addressLookup: null,
    saving: false,
    hideActions: false,
  },
)

const emit = defineEmits<{
  /** «Save»: the finished input. Fields in `#role-fields` are the owner's to add. */
  submit: [input: ContactInput]
  cancel: []
  /** The person has changed something since the form started. */
  'update:dirty': [dirty: boolean]
  'update:valid': [valid: boolean]
}>()

const texts = computed(() => contactTexts(props.locale))

const formKind = ref<ContactKind>('person')
const formRoles = ref<ContactRole[]>([])
const formName = ref('')
const formEmail = ref('')
const formPhoneNumber = ref('')
const formCompanyName = ref('')
const formContactName = ref('')
// Null while it is empty: the address field is a combobox, and to a combobox an
// empty string is a value — the label would stand floated over an empty field.
const formAddress = ref<string | null>(null)
const formPostalCode = ref('')
const formCity = ref('')
/** Set by a picked address (or the prefill); sent only then, so a save never clears the country a contact has. */
const formCountry = ref<string | null>(null)
const formNotes = ref('')
const formOrgNumber = ref('')
const formWebsite = ref('')
const formTags = ref<string[]>([])
const formContactPersons = ref<ContactPersonForm[]>([])

const formHasRole = (role: ContactRole): boolean => formRoles.value.includes(role)

const toggleFormRole = (role: ContactRole): void => {
  formRoles.value = formHasRole(role) ? formRoles.value.filter((candidate) => candidate !== role) : [...formRoles.value, role]
}

/** The chips in the form: the roles the person may switch, and the ones the contact has. */
const shownRoles = computed(() => CONTACT_ROLES.filter((role) => props.editableRoles.includes(role) || formHasRole(role)))

const addContactPerson = (): void => {
  formContactPersons.value = [...formContactPersons.value, { name: '', role: '', phone_number: '', email: '' }]
}

const removeContactPerson = (index: number): void => {
  formContactPersons.value = formContactPersons.value.filter((_, current) => current !== index)
}

// A name is always required; a person needs an e-mail or a phone number (the
// register's rule). A company may stand with only a name.
const formValid = computed(
  () =>
    formName.value.trim() !== '' &&
    (formKind.value === 'company' || formEmail.value.trim() !== '' || formPhoneNumber.value.trim() !== ''),
)

const nullable = (value: string | null): string | null => {
  const normalized = (value ?? '').trim()

  return normalized === '' ? null : normalized
}

const buildInput = (): ContactInput => ({
  name: formName.value.trim(),
  kind: formKind.value,
  roles: formRoles.value,
  email: nullable(formEmail.value),
  phone_number: nullable(formPhoneNumber.value),
  org_number: formKind.value === 'company' ? nullable(formOrgNumber.value) : null,
  website: nullable(formWebsite.value),
  // For a company the name IS the company; a company field of its own is for persons only.
  company_name: formKind.value === 'company' ? null : nullable(formCompanyName.value),
  contact_name: formKind.value === 'company' ? nullable(formContactName.value) : null,
  address: nullable(formAddress.value),
  postal_code: nullable(formPostalCode.value),
  city: nullable(formCity.value),
  ...(formCountry.value !== null ? { country: formCountry.value } : {}),
  notes: nullable(formNotes.value),
  tags: formTags.value,
  // Rows without a name are a half-filled form; the register drops them too.
  contact_persons: formContactPersons.value
    .filter((person) => person.name.trim() !== '')
    .map((person) => ({
      name: person.name.trim(),
      role: nullable(person.role),
      phone_number: nullable(person.phone_number),
      email: nullable(person.email),
    })),
})

let startedFrom = ''

/** Starts the form again from the contact, or from the prefill for a new one. */
const reset = (): void => {
  const contact = props.contact
  const initial = contact ? null : (props.initialValues ?? null)
  const initialRoles = initial?.roles ?? props.initialRoles ?? []

  formKind.value = contact ? (contact.kind === 'company' ? 'company' : 'person') : initialContactKind(initial, initialRoles)
  formRoles.value = contact ? [...contact.roles] : [...initialRoles]
  formName.value = contact?.name ?? initial?.name ?? ''
  formEmail.value = contact?.email ?? initial?.email ?? ''
  formPhoneNumber.value = contact?.phone_number ?? initial?.phone_number ?? ''
  formCompanyName.value = contact?.company_name ?? initial?.company_name ?? ''
  formContactName.value = contact?.contact_name ?? initial?.contact_name ?? ''
  formAddress.value = (contact?.address ?? initial?.address ?? '') || null
  formPostalCode.value = contact?.postal_code ?? initial?.postal_code ?? ''
  formCity.value = contact?.city ?? initial?.city ?? ''
  formCountry.value = initial?.country ?? null
  formNotes.value = contact?.notes ?? initial?.notes ?? ''
  formOrgNumber.value = contact?.org_number ?? initial?.org_number ?? ''
  formWebsite.value = contact?.website ?? initial?.website ?? ''
  formTags.value = [...(contact?.tags ?? initial?.tags ?? [])]
  formContactPersons.value = (contact?.contact_persons ?? initial?.contact_persons ?? []).map((person) => ({
    name: person.name,
    role: person.role ?? '',
    phone_number: person.phone_number ?? '',
    email: person.email ?? '',
  }))
  startedFrom = JSON.stringify(buildInput())
}

reset()

const dirty = computed(() => JSON.stringify(buildInput()) !== startedFrom)

watch(dirty, (value) => emit('update:dirty', value))
watch(formValid, (value) => emit('update:valid', value), { immediate: true })

/** A picked address fills the fields beside the street line. */
const onAddressPick = (details: NkAddressDetails): void => {
  formPostalCode.value = details.postalCode ?? formPostalCode.value
  formCity.value = details.city ?? formCity.value

  if (details.countryCode) {
    formCountry.value = details.countryCode
  }
}

/** Hands the owner the input, when the form is valid and nothing is being saved. */
const submit = (): void => {
  if (!formValid.value || props.saving) {
    return
  }

  emit('submit', buildInput())
}

defineExpose({ submit, reset, valid: formValid, dirty })
</script>

<template>
  <div class="contact-form">
    <!-- The kind first: person or company decides the rest of the form -->
    <div class="kind-toggle">
      <v-chip
        :aria-pressed="formKind === 'person'"
        :color="formKind === 'person' ? 'primary' : undefined"
        link
        prepend-icon="mdi-account-outline"
        role="button"
        :variant="formKind === 'person' ? 'flat' : 'tonal'"
        @click="formKind = 'person'"
      >
        {{ texts.kind.person }}
      </v-chip>
      <v-chip
        :aria-pressed="formKind === 'company'"
        :color="formKind === 'company' ? 'primary' : undefined"
        link
        prepend-icon="mdi-domain"
        role="button"
        :variant="formKind === 'company' ? 'flat' : 'tonal'"
        @click="formKind = 'company'"
      >
        {{ texts.kind.company }}
      </v-chip>
    </div>

    <!-- The roles are chosen before saving; the system also adds them when the contact is used. -->
    <div class="form-roles">
      <span class="contact-section-label">{{ texts.roles.formLabel }}</span>
      <div class="form-roles-chips" role="group" :aria-label="texts.roles.formLabel">
        <ContactRoleChip
          v-for="role in shownRoles"
          :key="role"
          :active="formHasRole(role)"
          :locale="locale"
          :role="role"
          size="small"
          :toggleable="editableRoles.includes(role)"
          @toggle="toggleFormRole"
        />
      </div>
      <span class="form-roles-hint">{{ texts.roles.formHint }}</span>
    </div>

    <v-text-field
      v-model="formName"
      density="comfortable"
      :label="formKind === 'company' ? texts.fields.companyName : texts.fields.name"
      variant="outlined"
    />
    <v-text-field
      v-if="formKind === 'company'"
      v-model="formContactName"
      density="comfortable"
      :label="texts.fields.contactName"
      variant="outlined"
    />
    <v-text-field
      v-model="formEmail"
      density="comfortable"
      :label="texts.fields.email"
      type="email"
      variant="outlined"
    />
    <PhoneNumberInput
      v-model="formPhoneNumber"
      :country-label="texts.phone.countryLabel"
      :country-placeholder="texts.phone.countryPlaceholder"
      :default-country-code="defaultCountryCode"
      density="comfortable"
      :hint="formKind === 'person' ? texts.fields.personChannelHint : null"
      :invalid-message="texts.phone.invalid"
      :locale="locale ?? undefined"
      :no-results-message="texts.phone.countryNoResults"
      :number-label="texts.fields.phone"
      persistent-hint
      variant="outlined"
    />
    <div v-if="formKind === 'company'" class="contact-form-row">
      <v-text-field
        v-model="formOrgNumber"
        density="comfortable"
        :label="texts.fields.orgNumber"
        variant="outlined"
      />
      <v-text-field
        v-model="formWebsite"
        density="comfortable"
        :label="texts.fields.website"
        placeholder="https://"
        variant="outlined"
      />
    </div>
    <v-text-field
      v-if="formKind === 'person'"
      v-model="formCompanyName"
      density="comfortable"
      :label="texts.fields.company"
      variant="outlined"
    />
    <NkAddressField
      v-model="formAddress"
      density="comfortable"
      fill="street"
      :label="texts.fields.address"
      :lookup="addressLookup"
      name="contact-address"
      variant="outlined"
      @pick="onAddressPick"
    />
    <div class="contact-form-row">
      <v-text-field
        v-model="formPostalCode"
        class="contact-form-postal"
        density="comfortable"
        :label="texts.fields.postalCode"
        variant="outlined"
      />
      <v-text-field
        v-model="formCity"
        density="comfortable"
        :label="texts.fields.city"
        variant="outlined"
      />
    </div>

    <!-- Fields that follow a role in the form (the owner's). -->
    <slot name="role-fields" :has-role="formHasRole" :roles="formRoles" />

    <v-combobox
      v-model="formTags"
      chips
      closable-chips
      density="comfortable"
      :label="texts.fields.tags"
      multiple
      variant="outlined"
    />
    <v-textarea
      v-model="formNotes"
      density="comfortable"
      :label="texts.fields.notes"
      rows="3"
      variant="outlined"
    />

    <div class="contact-persons-edit">
      <span class="contact-section-label">{{ texts.fields.contactPersons }}</span>
      <div v-for="(person, index) in formContactPersons" :key="index" class="contact-person-row">
        <v-text-field
          v-model="person.name"
          density="compact"
          :label="texts.fields.name"
          variant="outlined"
        />
        <v-text-field
          v-model="person.role"
          density="compact"
          :label="texts.fields.personRole"
          variant="outlined"
        />
        <PhoneNumberInput
          v-model="person.phone_number"
          :country-label="texts.phone.countryLabel"
          :country-placeholder="texts.phone.countryPlaceholder"
          :default-country-code="defaultCountryCode"
          density="compact"
          :invalid-message="texts.phone.invalid"
          :locale="locale ?? undefined"
          :no-results-message="texts.phone.countryNoResults"
          :number-label="texts.fields.phone"
          variant="outlined"
        />
        <v-text-field
          v-model="person.email"
          density="compact"
          :label="texts.fields.email"
          variant="outlined"
        />
        <v-btn
          :aria-label="texts.common.delete"
          density="comfortable"
          icon="mdi-close"
          size="small"
          variant="text"
          @click="removeContactPerson(index)"
        />
      </div>
      <v-btn
        class="contact-person-add"
        density="comfortable"
        prepend-icon="mdi-plus"
        size="small"
        variant="text"
        @click="addContactPerson"
      >
        {{ texts.fields.addContactPerson }}
      </v-btn>
    </div>

    <div v-if="!hideActions" class="contact-form-actions">
      <v-btn variant="text" @click="emit('cancel')">{{ texts.common.cancel }}</v-btn>
      <v-btn :disabled="!formValid" :loading="saving" @click="submit">
        {{ texts.common.save }}
      </v-btn>
    </div>
  </div>
</template>

<style scoped>
.contact-form {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.contact-form-actions {
  display: flex;
  gap: 8px;
  justify-content: flex-end;
  margin-top: 4px;
}

/* The kind chooser in the form. */
.kind-toggle {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-bottom: 4px;
}

.form-roles {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.form-roles-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.form-roles-hint {
  color: var(--nk-text-secondary);
  font-size: 0.78rem;
}

.contact-form-row {
  display: flex;
  gap: 12px;
}

.contact-form-postal {
  max-width: 140px;
}

.contact-section-label {
  display: block;
  margin-bottom: 6px;
  color: var(--nk-text-secondary);
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.contact-persons-edit {
  margin-top: 6px;
}

/* Name and role on the first line, phone and e-mail on the second, so the
   phone field with its country chooser has room. The delete button stands to the right. */
.contact-person-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto;
  gap: 8px;
  align-items: center;
  margin-bottom: 16px;
}

.contact-person-row > .v-btn {
  grid-column: 3;
  grid-row: 1 / span 2;
}

@media (max-width: 600px) {
  .contact-person-row {
    grid-template-columns: minmax(0, 1fr) auto;
  }

  .contact-person-row > .v-btn {
    grid-column: 2;
    grid-row: 1 / span 4;
  }
}

.contact-person-add {
  align-self: flex-start;
}
</style>
