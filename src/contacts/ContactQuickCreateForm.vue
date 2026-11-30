<script setup lang="ts">
/**
 * Quick create of a contact (SIGN-784; the form moved from Sign in
 * SIGN-2048): one small form — kind, name, phone, e-mail, organisation
 * number and roles — that lives inside the contact picker or beside another
 * form. The form holds what the person types and shows the hits of the
 * duplicate check; the owner checks the register and saves:
 *
 * - «Save» (and Enter in a field) emits `submit` with the input. The owner
 *   looks for the same e-mail, phone or organisation number and hands the
 *   hits back in `matches`: exact hits ARE the same contact and are offered
 *   as «Already exists — use this one»; a like name is a warning with
 *   «Create anyway» (`createAnyway`).
 * - `invalidate` says the fields the check looked at have changed.
 * - `change` carries everything typed, for an owner that keeps a draft;
 *   `draft()` is asked for it every time the form starts.
 *
 * `@nordikode/app-core/contacts` has the connected one (`ContactQuickCreate`).
 */
import { computed, ref, watch } from 'vue'
import { parsePhoneNumberFromString } from 'libphonenumber-js/min'
import PhoneNumberInput from '../components/PhoneNumberInput.vue'
import ContactRoleChip from './ContactRoleChip.vue'
import {
  CONTACT_ROLES,
  contactRoleLabel,
  initialContactKind,
  type Contact,
  type ContactInput,
  type ContactKind,
  type ContactMatchResult,
  type ContactQuickCreateState,
  type ContactRole,
} from './contacts'
import { contactTexts, fillContactText } from './contactTexts'

const props = withDefaults(
  defineProps<{
    /** The user's language. */
    locale?: string | null
    /** The role the context is about — chosen from the start in the role chips. */
    preferRole?: ContactRole | null
    /** What the form starts with (the name from the search field, the supplier read from a price list …). */
    prefill?: Partial<ContactInput> | null
    /** The heading over the form; left out when the picker already has a title. */
    title?: string | null
    autofocus?: boolean
    /** The roles the person may switch on and off here. Default: all. */
    editableRoles?: readonly ContactRole[]
    /** The company's country (ISO 3166-1 alpha-2): the phone field starts with it. Never a constant. */
    defaultCountryCode?: string | null
    /** The hits of the last duplicate check; null = not checked for what stands in the fields. */
    matches?: ContactMatchResult | null
    checking?: boolean
    saving?: boolean
    /** A draft the owner keeps: asked for each time the form starts, and wins over the prefill. */
    draft?: (() => ContactQuickCreateState | null) | null
    /** The form starts again when this changes (the owner's draft key). */
    resetKey?: string | null
  }>(),
  {
    locale: null,
    preferRole: null,
    prefill: null,
    title: null,
    autofocus: false,
    editableRoles: () => CONTACT_ROLES,
    defaultCountryCode: null,
    matches: null,
    checking: false,
    saving: false,
    draft: null,
    resetKey: null,
  },
)

const emit = defineEmits<{
  /** «Save» on a valid form: the owner checks for duplicates, then creates. */
  submit: [input: ContactInput]
  /** «Create anyway» after a like name. */
  createAnyway: [input: ContactInput]
  /** The person chose an existing contact from the hits. */
  useExisting: [contact: Contact]
  cancel: []
  /** Everything typed, each time something changes. */
  change: [state: ContactQuickCreateState]
  /** The fields the duplicate check looked at have changed. */
  invalidate: []
}>()

const texts = computed(() => contactTexts(props.locale))

const name = ref('')
const kind = ref<ContactKind>('person')
const phone = ref('')
const email = ref('')
const orgNumber = ref('')
const roles = ref<ContactRole[]>([])

// The form starts from the prefill and the role the context is about; a
// supplier or subcontractor is a company until the person says otherwise.
const resetForm = (): void => {
  const prefill = props.prefill ?? null
  const initialRoles = prefill?.roles ?? (props.preferRole ? [props.preferRole] : [])

  name.value = prefill?.name ?? ''
  phone.value = prefill?.phone_number ?? ''
  email.value = prefill?.email ?? ''
  orgNumber.value = prefill?.org_number ?? ''
  roles.value = [...initialRoles]
  kind.value = initialContactKind(prefill, initialRoles)
  emit('invalidate')

  // A draft that was begun wins over the prefill (SIGN-1863).
  const draft = props.draft?.() ?? null

  if (draft) {
    name.value = draft.name
    kind.value = draft.kind
    phone.value = draft.phone
    email.value = draft.email
    orgNumber.value = draft.orgNumber
    roles.value = [...draft.roles]
  }
}

// The form starts again only when the prefill really is another one
// (SIGN-1863). The card stands inside pickers that are drawn again at every
// refresh from realtime or after an app switch, and a new object with the
// same content is not a new prefill — what the person has typed stays.
watch(
  () => JSON.stringify([props.prefill ?? null, props.preferRole ?? null, props.resetKey ?? null]),
  resetForm,
  { immediate: true },
)

watch([name, kind, phone, email, orgNumber, roles], () => {
  emit('change', {
    name: name.value,
    kind: kind.value,
    phone: phone.value,
    email: email.value,
    orgNumber: orgNumber.value,
    roles: roles.value,
  })
})

const toggleRole = (role: ContactRole): void => {
  roles.value = roles.value.includes(role) ? roles.value.filter((candidate) => candidate !== role) : [...roles.value, role]
}

/** The chips in the form: the roles the person may switch, and the ones the contact starts with. */
const shownRoles = computed(() => CONTACT_ROLES.filter((role) => props.editableRoles.includes(role) || roles.value.includes(role)))

// The phone is taken as E.164 (PhoneNumberInput); a number that is given must be valid.
const phoneValid = computed(() => {
  const trimmed = phone.value.trim()

  return trimmed === '' || (parsePhoneNumberFromString(trimmed)?.isValid() ?? false)
})

const emailValid = computed(() => {
  const trimmed = email.value.trim()

  return trimmed === '' || /.+@.+\..+/.test(trimmed)
})

// A name is always required; a person needs an e-mail or a phone number (the register's rule).
const valid = computed(
  () =>
    name.value.trim() !== '' &&
    phoneValid.value &&
    emailValid.value &&
    (kind.value === 'company' || phone.value.trim() !== '' || email.value.trim() !== ''),
)

const nullable = (value: string): string | null => {
  const normalized = value.trim()

  return normalized === '' ? null : normalized
}

const exactMatches = computed(() => props.matches?.exact ?? [])
const similarMatches = computed(() => props.matches?.similar ?? [])

// When the channel fields change, the last check no longer applies.
watch([name, phone, email, orgNumber], () => {
  emit('invalidate')
})

const contactSubline = (contact: Contact): string =>
  [contact.email, contact.phone_number, contact.org_number].filter(Boolean).join(' · ')

const buildInput = (): ContactInput => ({
  name: name.value.trim(),
  kind: kind.value,
  roles: roles.value,
  email: nullable(email.value),
  phone_number: nullable(phone.value),
  org_number: kind.value === 'company' ? nullable(orgNumber.value) : null,
  website: props.prefill?.website ?? null,
  country: props.prefill?.country ?? null,
})

/** The input as it stands, or null while the form is not valid. */
const input = (): ContactInput | null => (valid.value ? buildInput() : null)

const submit = (): void => {
  if (!valid.value || props.checking || props.saving) {
    return
  }

  emit('submit', buildInput())
}

const createAnyway = (): void => {
  if (exactMatches.value.length > 0 || props.saving) {
    return
  }

  emit('createAnyway', buildInput())
}

/**
 * Enter in a field saves the contact — and never reaches a form outside the
 * card (SIGN-1833). The card stands inside other forms; without this, Enter
 * in the phone field (the shared PhoneNumberInput has no Enter handling of
 * its own) sent the whole form outside. Buttons and chips keep their own
 * Enter behaviour.
 */
const onEnterKey = (event: KeyboardEvent): void => {
  if (!(event.target instanceof HTMLInputElement)) {
    return
  }

  event.preventDefault()
  submit()
}

defineExpose({ reset: resetForm, input, valid })
</script>

<template>
  <v-card class="contact-quick-create" variant="outlined" @keydown.enter="onEnterKey">
    <header v-if="title" class="quick-create-head">
      <h3 class="quick-create-title">{{ title }}</h3>
    </header>

    <div class="quick-create-kind" role="group" :aria-label="texts.kind.label">
      <v-chip
        :color="kind === 'person' ? 'primary' : undefined"
        prepend-icon="mdi-account-outline"
        size="small"
        :variant="kind === 'person' ? 'flat' : 'tonal'"
        @click="kind = 'person'"
      >
        {{ texts.kind.person }}
      </v-chip>
      <v-chip
        :color="kind === 'company' ? 'primary' : undefined"
        prepend-icon="mdi-domain"
        size="small"
        :variant="kind === 'company' ? 'flat' : 'tonal'"
        @click="kind = 'company'"
      >
        {{ texts.kind.company }}
      </v-chip>
    </div>

    <v-text-field
      v-model="name"
      :autofocus="autofocus"
      class="quick-create-name"
      density="comfortable"
      :label="kind === 'company' ? texts.fields.companyName : texts.quickCreate.name"
      variant="outlined"
    />

    <PhoneNumberInput
      v-model="phone"
      :country-label="texts.phone.countryLabel"
      :country-placeholder="texts.phone.countryPlaceholder"
      :default-country-code="defaultCountryCode ?? undefined"
      :invalid-message="texts.phone.invalid"
      :locale="locale ?? undefined"
      :no-results-message="texts.phone.countryNoResults"
      :number-label="texts.quickCreate.phone"
    />

    <v-text-field
      v-model="email"
      density="comfortable"
      :error-messages="emailValid ? [] : [texts.quickCreate.emailInvalid]"
      :label="texts.quickCreate.email"
      type="email"
      variant="outlined"
    />

    <v-text-field
      v-if="kind === 'company'"
      v-model="orgNumber"
      class="quick-create-org"
      density="comfortable"
      :label="texts.quickCreate.orgNumber"
      variant="outlined"
    />

    <p v-if="kind === 'person'" class="quick-create-hint">{{ texts.fields.personChannelHint }}</p>

    <div class="quick-create-roles" role="group" :aria-label="texts.roles.formLabel">
      <span class="quick-create-roles-label">{{ texts.roles.formLabel }}</span>
      <ContactRoleChip
        v-for="role in shownRoles"
        :key="role"
        :active="roles.includes(role)"
        :locale="locale"
        :role="role"
        size="small"
        :toggleable="editableRoles.includes(role)"
        @toggle="toggleRole"
      />
    </div>

    <!-- Already exists: the same e-mail, phone or organisation number — it is the same contact. -->
    <v-alert v-if="exactMatches.length > 0" class="quick-create-matches" density="compact" type="info" variant="tonal">
      <p class="quick-create-matches-title">{{ texts.quickCreate.existsTitle }}</p>
      <div v-for="contact in exactMatches" :key="contact.id" class="quick-create-match">
        <span class="quick-create-match-text">
          <span class="quick-create-match-name">{{ contact.name }}</span>
          <span class="quick-create-match-sub">{{ contactSubline(contact) }}</span>
        </span>
        <v-btn size="small" variant="tonal" @click="emit('useExisting', contact)">
          {{ texts.quickCreate.useExisting }}
        </v-btn>
      </div>
    </v-alert>

    <!-- Looks like: only the name is alike — a warning with a choice. -->
    <v-alert
      v-else-if="similarMatches.length > 0"
      class="quick-create-matches"
      density="compact"
      type="warning"
      variant="tonal"
    >
      <p class="quick-create-matches-title">{{ texts.quickCreate.similarTitle }}</p>
      <div v-for="contact in similarMatches" :key="contact.id" class="quick-create-match">
        <span class="quick-create-match-text">
          <span class="quick-create-match-name">{{ contact.name }}</span>
          <span class="quick-create-match-sub">{{ contactSubline(contact) }}</span>
        </span>
        <v-btn size="small" variant="tonal" @click="emit('useExisting', contact)">
          {{ texts.quickCreate.useExisting }}
        </v-btn>
      </div>
    </v-alert>

    <div class="quick-create-actions">
      <v-btn variant="text" @click="emit('cancel')">{{ texts.common.cancel }}</v-btn>
      <v-btn
        v-if="similarMatches.length > 0 && exactMatches.length === 0"
        :loading="saving"
        variant="outlined"
        @click="createAnyway"
      >
        {{ texts.quickCreate.createAnyway }}
      </v-btn>
      <v-btn
        v-else
        :disabled="!valid || exactMatches.length > 0"
        :loading="checking || saving"
        @click="submit"
      >
        {{ texts.quickCreate.save }}
      </v-btn>
    </div>

    <p v-if="preferRole && !roles.includes(preferRole)" class="quick-create-hint">
      {{ fillContactText(texts.picker.becomesRole, { role: contactRoleLabel(preferRole, locale).toLowerCase() }) }}
    </p>
  </v-card>
</template>

<style scoped>
.contact-quick-create {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 14px 16px;
  border-color: var(--nk-surface-border);
  border-radius: var(--nk-radius-md);
  background: rgb(var(--v-theme-surface));
}

.quick-create-head {
  margin-bottom: 4px;
}

.quick-create-title {
  margin: 0;
  font-size: 0.95rem;
  font-weight: 700;
}

.quick-create-kind {
  display: flex;
  gap: 6px;
  margin-bottom: 6px;
}

.quick-create-hint {
  margin: 0;
  color: var(--nk-text-secondary);
  font-size: 0.78rem;
}

.quick-create-roles {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
  margin-top: 4px;
}

.quick-create-roles-label {
  margin-right: 4px;
  color: var(--nk-text-secondary);
  font-size: 0.78rem;
}

.quick-create-matches {
  margin-top: 6px;
}

.quick-create-matches-title {
  margin: 0 0 6px;
  font-size: 0.84rem;
  font-weight: 600;
}

.quick-create-match {
  display: flex;
  gap: 10px;
  align-items: center;
  justify-content: space-between;
  padding: 4px 0;
}

.quick-create-match-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.quick-create-match-name {
  font-size: 0.86rem;
  font-weight: 600;
}

.quick-create-match-sub {
  overflow: hidden;
  color: var(--nk-text-secondary);
  font-size: 0.76rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.quick-create-actions {
  display: flex;
  gap: 8px;
  justify-content: flex-end;
  margin-top: 8px;
}
</style>
