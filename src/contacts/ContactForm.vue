<script setup lang="ts">
/**
 * The contact form (SIGN-2048, moved from Sign): person or company, roles,
 * name and channels, address, tags, notes and contact persons — for a new
 * contact and for changing one. The form holds what the person types and
 * hands the owner the finished input (`submit`); the owner saves it.
 *
 * The form is laid out in sections with a heading and one explaining line
 * each (SIGN-1991): who the contact is, name and contact details, address,
 * the owner's role fields, tags and notes, and the contact persons. With
 * `surface="cards"` every section is a surface of its own — for a page that
 * lays the form straight on the page; the default (`flat`) is for an owner
 * that has the form on a surface already. `hideContactPersons` leaves the
 * contact persons out, for an owner that keeps them somewhere else (Sign:
 * the contact's own tab); the contact's persons are then left untouched.
 *
 * - A company has no field for «the contact person»: its contact name is
 *   its primary contact person (SIGN-2073), the first in the list, and the
 *   register keeps the two in step. The form never sends `contact_name`.
 * - `editableRoles` says which roles the person may switch here. A role the
 *   contact has but the app does not let the person switch is shown as it
 *   is. Fields that belong to a role the app works with go in the slot
 *   `#role-fields="{ roles, hasRole }"` (Sign: trades and rating for a
 *   subcontractor); the owner adds them to the input. They are a section
 *   of their own; `#role-head="{ roles, hasRole, headingTag }"` is its
 *   heading and explaining line.
 * - With `addressLookup`, the street field suggests addresses, and a picked
 *   address fills postal code and city (and the country that is saved).
 * - The form starts from `contact` (or `initialValues` for a new one) when it
 *   is mounted. A contact that changes underneath does not overwrite what
 *   the person has typed: give the form a `key`, or call `reset()`.
 */
import { Comment, computed, ref, useId, useSlots, watch } from 'vue'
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
    /** `cards`: every section is a surface of its own. `flat` (default): the owner's surface, sections divided by a line. */
    surface?: 'flat' | 'cards'
    /** The owner keeps the contact persons somewhere else: the form neither shows nor sends them. */
    hideContactPersons?: boolean
    /** The level of the section headings, under the owner's own heading. */
    headingTag?: 'h2' | 'h3' | 'h4'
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
    surface: 'flat',
    hideContactPersons: false,
    headingTag: 'h3',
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
const uid = useId()
const slots = useSlots()

const formKind = ref<ContactKind>('person')
const formRoles = ref<ContactRole[]>([])
const formName = ref('')
const formEmail = ref('')
const formPhoneNumber = ref('')
const formCompanyName = ref('')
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

/**
 * The owner's role fields are a section only when the slot gives something
 * for the roles that are on — an empty surface is never drawn.
 */
const hasRoleFields = computed(() =>
  (slots['role-fields']?.({ hasRole: formHasRole, roles: formRoles.value }) ?? []).some((node) => node.type !== Comment),
)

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
  // A company's contact name is its primary contact person (SIGN-2073): the
  // register keeps it in step with the list, so the form never sends it —
  // except for a new company whose persons the owner keeps somewhere else,
  // where the name it was prefilled with would otherwise be lost.
  ...(props.hideContactPersons && !props.contact && formKind.value === 'company' && nullable(props.initialValues?.contact_name ?? null) !== null
    ? { contact_name: nullable(props.initialValues?.contact_name ?? null) }
    : {}),
  address: nullable(formAddress.value),
  postal_code: nullable(formPostalCode.value),
  city: nullable(formCity.value),
  ...(formCountry.value !== null ? { country: formCountry.value } : {}),
  notes: nullable(formNotes.value),
  tags: formTags.value,
  // Rows without a name are a half-filled form; the register drops them too.
  // Kept somewhere else by the owner, they are not sent: a save never touches them.
  ...(props.hideContactPersons
    ? {}
    : {
        contact_persons: formContactPersons.value
          .filter((person) => person.name.trim() !== '')
          .map((person) => ({
            name: person.name.trim(),
            role: nullable(person.role),
            phone_number: nullable(person.phone_number),
            email: nullable(person.email),
          })),
      }),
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

  // A new contact prefilled with a contact name (the supplier read from a
  // price list): the name is the first contact person.
  const prefilledName = (initial?.contact_name ?? '').trim()

  if (prefilledName !== '' && !formContactPersons.value.some((person) => person.name.trim().toLowerCase() === prefilledName.toLowerCase())) {
    formContactPersons.value = [{ name: prefilledName, role: '', phone_number: '', email: '' }, ...formContactPersons.value]
  }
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
  <div class="contact-form" :class="`contact-form--${surface}`">
    <!-- Who the contact is: person or company decides the rest of the form. -->
    <section class="contact-form-section">
      <header class="contact-form-head">
        <component :is="headingTag" class="contact-form-title">{{ texts.form.sections.who.title }}</component>
        <p class="contact-form-lead">{{ texts.form.sections.who.lead }}</p>
      </header>

      <div class="contact-form-body">
        <div class="contact-form-choice">
          <span :id="`${uid}-kind`" class="contact-form-label">{{ texts.kind.label }}</span>
          <div :aria-labelledby="`${uid}-kind`" class="kind-toggle" role="group">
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
        </div>

        <!-- The roles are chosen before saving; the system also adds them when the contact is used. -->
        <div class="contact-form-choice">
          <span class="contact-form-label">{{ texts.roles.formLabel }}</span>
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
      </div>
    </section>

    <!-- Name and how the contact is reached. -->
    <section class="contact-form-section">
      <header class="contact-form-head">
        <component :is="headingTag" class="contact-form-title">{{ texts.form.sections.reach.title }}</component>
        <p class="contact-form-lead">{{ texts.form.sections.reach.lead }}</p>
      </header>

      <div class="contact-form-body">
        <div class="contact-form-grid">
          <v-text-field
            v-model="formName"
            :class="{ 'contact-form-wide': formKind === 'person' }"
            density="comfortable"
            :label="formKind === 'company' ? texts.fields.companyName : texts.fields.name"
            variant="outlined"
          />
          <v-text-field
            v-if="formKind === 'company'"
            v-model="formOrgNumber"
            density="comfortable"
            :label="texts.fields.orgNumber"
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
            hide-details="auto"
            density="comfortable"
            :hint="formKind === 'person' ? texts.fields.personChannelHint : null"
            :invalid-message="texts.phone.invalid"
            :locale="locale ?? undefined"
            :no-results-message="texts.phone.countryNoResults"
            :number-label="formKind === 'company' ? texts.fields.switchboard : texts.fields.phone"
            persistent-hint
            variant="outlined"
          />
          <template v-if="formKind === 'company'">
            <v-text-field
              v-model="formWebsite"
              density="comfortable"
              :label="texts.fields.website"
              placeholder="https://"
              variant="outlined"
            />
          </template>
          <v-text-field
            v-else
            v-model="formCompanyName"
            class="contact-form-wide"
            density="comfortable"
            :label="texts.fields.company"
            variant="outlined"
          />
        </div>
      </div>
    </section>

    <section class="contact-form-section">
      <header class="contact-form-head">
        <component :is="headingTag" class="contact-form-title">{{ texts.form.sections.address.title }}</component>
        <p class="contact-form-lead">{{ texts.form.sections.address.lead }}</p>
      </header>

      <div class="contact-form-body">
        <div class="contact-form-grid">
          <NkAddressField
            v-model="formAddress"
            class="contact-form-wide"
            density="comfortable"
            fill="street"
            :label="texts.fields.address"
            :lookup="addressLookup"
            name="contact-address"
            variant="outlined"
            @pick="onAddressPick"
          />
          <v-text-field
            v-model="formPostalCode"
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
      </div>
    </section>

    <!-- Fields that follow a role in the form (the owner's): a section of its own when the owner has any. -->
    <section v-if="hasRoleFields" class="contact-form-section">
      <header v-if="$slots['role-head']" class="contact-form-head">
        <slot name="role-head" :has-role="formHasRole" :heading-tag="headingTag" :roles="formRoles" />
      </header>

      <div class="contact-form-body contact-form-fields">
        <slot name="role-fields" :has-role="formHasRole" :roles="formRoles" />
      </div>
    </section>

    <section class="contact-form-section">
      <header class="contact-form-head">
        <component :is="headingTag" class="contact-form-title">{{ texts.form.sections.more.title }}</component>
        <p class="contact-form-lead">{{ texts.form.sections.more.lead }}</p>
      </header>

      <div class="contact-form-body">
        <div class="contact-form-fields">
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
            auto-grow
            density="comfortable"
            :label="texts.fields.notes"
            rows="3"
            variant="outlined"
          />
        </div>
      </div>
    </section>

    <section v-if="!hideContactPersons" class="contact-form-section">
      <header class="contact-form-head">
        <component :is="headingTag" class="contact-form-title">{{ texts.form.sections.persons.title }}</component>
        <p class="contact-form-lead">{{ texts.form.sections.persons.lead }}</p>
      </header>

      <div class="contact-form-body">
        <div class="contact-persons-edit">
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
              hide-details="auto"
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
      </div>
    </section>

    <div v-if="!hideActions" class="contact-form-actions">
      <v-btn variant="text" @click="emit('cancel')">{{ texts.common.cancel }}</v-btn>
      <v-btn :disabled="!formValid" :loading="saving" @click="submit">
        {{ texts.common.save }}
      </v-btn>
    </div>
  </div>
</template>

<style scoped>
/* The form measures itself: two columns of fields where it has the room,
   one where it does not — whatever the width of the page around it. */
.contact-form {
  container-type: inline-size;
  display: flex;
  flex-direction: column;
  gap: var(--nk-gap-section);
  min-width: 0;
}

.contact-form-section,
.contact-form-body {
  display: flex;
  flex-direction: column;
  gap: calc(var(--nk-space-unit) * 2);
  min-width: 0;
}

/* On the owner's surface the sections are divided by a line. */
.contact-form--flat .contact-form-section + .contact-form-section {
  border-top: 1px solid var(--nk-surface-border);
  padding-top: var(--nk-gap-section);
}

/* On a page every section is a surface of its own. */
.contact-form--cards .contact-form-section {
  background: var(--nk-surface);
  border: 1px solid var(--nk-surface-border);
  border-radius: var(--nk-radius-lg);
  padding: var(--nk-pad-card);
}

.contact-form-head {
  display: flex;
  flex-direction: column;
  gap: calc(var(--nk-space-unit) * 0.5);
}

.contact-form-title {
  color: var(--nk-text-title);
  font-size: 1.05rem;
  font-weight: 700;
  line-height: 1.3;
  margin: 0;
}

.contact-form-lead {
  color: var(--nk-text-secondary);
  font-size: 0.875rem;
  margin: 0;
}

.contact-form-choice {
  display: flex;
  flex-direction: column;
  gap: var(--nk-space-unit);
}

.contact-form-label {
  color: var(--nk-text-primary);
  font-size: 0.875rem;
  font-weight: 600;
}

/* The fields: Vuetify's own space for messages under a field is the row gap. */
.contact-form-grid {
  align-items: start;
  column-gap: calc(var(--nk-space-unit) * 2);
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  row-gap: calc(var(--nk-space-unit) * 2);
}

.contact-form-fields {
  display: flex;
  flex-direction: column;
  gap: calc(var(--nk-space-unit) * 2);
}

/* The headings in the owner's `#role-head` look like the form's own. */
.contact-form-head :deep(h2),
.contact-form-head :deep(h3),
.contact-form-head :deep(h4) {
  color: var(--nk-text-title);
  font-size: 1.05rem;
  font-weight: 700;
  line-height: 1.3;
  margin: 0;
}

.contact-form-head :deep(p) {
  color: var(--nk-text-secondary);
  font-size: 0.875rem;
  margin: 0;
}

/* With room for it, a flat section has its heading at the left and its
   fields at the right — the layout of a settings page. */
@container (min-width: 58rem) {
  .contact-form--flat .contact-form-section {
    column-gap: calc(var(--nk-space-unit) * 7);
    display: grid;
    grid-template-columns: 17.5rem minmax(0, 1fr);
  }

  .contact-form--flat .contact-form-body {
    grid-column: 2;
  }
}

@container (min-width: 34rem) {
  .contact-form-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .contact-form-wide {
    grid-column: 1 / -1;
  }
}

.contact-form-actions {
  display: flex;
  gap: var(--nk-space-unit);
  justify-content: flex-end;
}

.kind-toggle,
.form-roles-chips {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: var(--nk-space-unit);
}

.form-roles-hint {
  color: var(--nk-text-secondary);
  font-size: 0.8rem;
}

/* Name and role on the first line, phone and e-mail on the second, so the
   phone field with its country chooser has room. The delete button stands to the right. */
.contact-person-row {
  align-items: center;
  display: grid;
  gap: var(--nk-space-unit);
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto;
  margin-bottom: calc(var(--nk-space-unit) * 2);
}

.contact-person-row > .v-btn {
  grid-column: 3;
  grid-row: 1 / span 2;
}

@container (max-width: 34rem) {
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
