<script setup lang="ts">
/**
 * The contact persons of a company, as a surface of their own (SIGN-1991):
 * who the persons are, with role, phone and e-mail — and, for one who may
 * change the contact, «Add», «Edit», «Make primary» and «Remove». The first
 * person is the primary one. An app shows it where a company's contact
 * persons have room of their own (Sign: the contact's «Contact persons» tab).
 *
 * A contact person has no id of its own: the persons are a list on the
 * contact. The panel builds the whole new list and hands it to the owner's
 * `save`, which saves the contact; while it waits, the dialog shows it, and
 * a save that fails says so in the dialog and keeps what the person typed.
 * The owner says what was done (a toast) — the panel only closes.
 *
 * One person is a small form (name, role, phone, e-mail): a dialog. The
 * list follows the contact it is handed, so a colleague's change is shown
 * at once; a dialog that stands open keeps what the person has typed.
 *
 * `#person-actions="{ person }"` puts the owner's own actions before «Call»
 * (Sign: a message to the person).
 */
import { computed, ref } from 'vue'
import IdentityAvatar from '../components/IdentityAvatar.vue'
import NkConfirmDialog from '../components/NkConfirmDialog.vue'
import NkEmptyState from '../components/NkEmptyState.vue'
import NkSheet from '../components/NkSheet.vue'
import NkStatusChip from '../components/NkStatusChip.vue'
import PhoneNumberInput from '../components/PhoneNumberInput.vue'
import type { Contact, ContactPerson, ContactPersonInput } from './contacts'
import { contactTexts, fillContactText } from './contactTexts'

const props = withDefaults(
  defineProps<{
    /** The user's language. */
    locale?: string | null
    contact: Contact
    /** The person may change the contact: the actions are there. */
    canManage?: boolean
    /** Saves the contact with this list of contact persons. Rejects when it could not. */
    save: (persons: ContactPersonInput[]) => Promise<void>
    /** The company's country (ISO 3166-1 alpha-2): the phone field starts with it. Never a constant. */
    defaultCountryCode?: string | null
    headingTag?: 'h2' | 'h3' | 'h4'
  }>(),
  { locale: null, canManage: false, defaultCountryCode: null, headingTag: 'h2' },
)

const texts = computed(() => contactTexts(props.locale))
const persons = computed<ContactPerson[]>(() => props.contact.contact_persons ?? [])

const toInput = (person: ContactPerson): ContactPersonInput => ({
  name: person.name,
  role: person.role ?? null,
  phone_number: person.phone_number ?? null,
  email: person.email ?? null,
})

const nullable = (value: string): string | null => (value.trim() === '' ? null : value.trim())

const saving = ref(false)
const error = ref('')

/** Hands the owner the new list. True when it was saved. */
const saveList = async (list: ContactPersonInput[]): Promise<boolean> => {
  if (saving.value) {
    return false
  }

  saving.value = true
  error.value = ''

  try {
    await props.save(list)

    return true
  } catch (cause) {
    // The owner's own message (the register's, in the person's language) when it has one.
    error.value = cause instanceof Error && cause.message !== '' ? cause.message : texts.value.persons.saveError

    return false
  } finally {
    saving.value = false
  }
}

/* ---------- add and edit: one small form ---------- */

const formOpen = ref(false)
/** The row that is edited; null = a new person. */
const formIndex = ref<number | null>(null)
const formName = ref('')
const formRole = ref('')
const formPhone = ref('')
const formEmail = ref('')

const formValid = computed(() => formName.value.trim() !== '')

const openForm = (index: number | null): void => {
  const person = index === null ? null : (persons.value[index] ?? null)

  formIndex.value = person === null ? null : index
  formName.value = person?.name ?? ''
  formRole.value = person?.role ?? ''
  formPhone.value = person?.phone_number ?? ''
  formEmail.value = person?.email ?? ''
  error.value = ''
  formOpen.value = true
}

const closeForm = (): void => {
  if (!saving.value) {
    formOpen.value = false
  }
}

const submitForm = async (): Promise<void> => {
  if (!formValid.value) {
    return
  }

  const person: ContactPersonInput = {
    name: formName.value.trim(),
    role: nullable(formRole.value),
    phone_number: nullable(formPhone.value),
    email: nullable(formEmail.value),
  }
  const list = persons.value.map(toInput)

  if (formIndex.value === null) {
    list.push(person)
  } else {
    list[formIndex.value] = person
  }

  if (await saveList(list)) {
    formOpen.value = false
  }
}

/* ---------- make primary: the first in the list ---------- */

const makePrimary = async (index: number): Promise<void> => {
  const list = persons.value.map(toInput)
  const [person] = list.splice(index, 1)

  if (person) {
    await saveList([person, ...list])
  }
}

/* ---------- remove ---------- */

const removeIndex = ref<number | null>(null)
const removeCandidate = computed(() => (removeIndex.value === null ? null : (persons.value[removeIndex.value] ?? null)))

const askRemove = (index: number): void => {
  error.value = ''
  removeIndex.value = index
}

const confirmRemove = async (): Promise<void> => {
  const index = removeIndex.value

  if (index === null) {
    return
  }

  if (await saveList(persons.value.map(toInput).filter((_, current) => current !== index))) {
    removeIndex.value = null
  }
}

const channels = (person: ContactPerson): string => [person.phone_number, person.email].filter(Boolean).join(' · ')

const callNumber = (value?: string | null): void => {
  if (value) {
    window.location.href = `tel:${value}`
  }
}

const emailAddress = (value?: string | null): void => {
  if (value) {
    window.location.href = `mailto:${value}`
  }
}
</script>

<template>
  <section class="contact-persons-panel" data-testid="contact-persons-panel">
    <header class="contact-persons-head">
      <div class="contact-persons-head-text">
        <component :is="headingTag" class="contact-persons-title">
          {{ texts.fields.contactPersons }}
          <span v-if="persons.length > 0" class="contact-persons-count">{{ persons.length }}</span>
        </component>
        <p class="contact-persons-lead">{{ fillContactText(texts.persons.lead, { name: contact.name }) }}</p>
      </div>
      <v-btn v-if="canManage && persons.length > 0" data-testid="contact-person-add" prepend-icon="mdi-plus" @click="openForm(null)">
        {{ texts.fields.addContactPerson }}
      </v-btn>
    </header>

    <!-- A save outside a dialog that failed (make primary). -->
    <v-alert v-if="error !== '' && !formOpen && removeIndex === null" class="contact-persons-error" density="comfortable" type="error" variant="tonal">
      {{ error }}
    </v-alert>

    <NkEmptyState
      v-if="persons.length === 0"
      :description="texts.persons.emptyLead"
      icon="mdi-account-multiple-plus-outline"
      :title="texts.persons.emptyTitle"
    >
      <template v-if="canManage" #actions>
        <v-btn data-testid="contact-person-add" prepend-icon="mdi-plus" @click="openForm(null)">{{ texts.fields.addContactPerson }}</v-btn>
      </template>
    </NkEmptyState>

    <ul v-else class="contact-persons-list">
      <li v-for="(person, index) in persons" :key="`${index}-${person.name}`" class="contact-persons-row" data-testid="contact-person-row">
        <IdentityAvatar class="contact-persons-avatar" color="secondary" :image-url="null" :name="person.name" :size="40" />
        <div class="contact-persons-who">
          <span class="contact-persons-name-row">
            <span class="contact-persons-name">{{ person.name }}</span>
            <NkStatusChip v-if="index === 0" :label="texts.persons.primary" size="sm" tone="success" />
          </span>
          <span v-if="person.role" class="contact-persons-role">{{ person.role }}</span>
        </div>
        <div class="contact-persons-channels">
          <a v-if="person.phone_number" class="contact-persons-channel" :href="`tel:${person.phone_number}`">
            <v-icon aria-hidden="true" icon="mdi-phone-outline" size="16" />
            {{ person.phone_number }}
          </a>
          <a v-if="person.email" class="contact-persons-channel" :href="`mailto:${person.email}`">
            <v-icon aria-hidden="true" icon="mdi-email-outline" size="16" />
            {{ person.email }}
          </a>
          <span v-if="channels(person) === ''" class="contact-persons-none">{{ texts.persons.noChannels }}</span>
        </div>
        <div class="contact-persons-actions">
          <slot name="person-actions" :person="person" />
          <v-btn
            v-if="person.phone_number"
            :aria-label="`${texts.persons.call}: ${person.name}`"
            class="contact-persons-quick"
            density="comfortable"
            icon="mdi-phone-outline"
            size="small"
            variant="text"
            @click="callNumber(person.phone_number)"
          />
          <v-btn
            v-if="person.email"
            :aria-label="`${texts.persons.email}: ${person.name}`"
            class="contact-persons-quick"
            density="comfortable"
            icon="mdi-email-outline"
            size="small"
            variant="text"
            @click="emailAddress(person.email)"
          />
          <template v-if="canManage">
            <v-btn
              :aria-label="`${texts.persons.edit}: ${person.name}`"
              data-testid="contact-person-edit"
              density="comfortable"
              icon="mdi-pencil-outline"
              size="small"
              variant="text"
              @click="openForm(index)"
            />
            <v-menu location="bottom end">
              <template #activator="{ props: menuProps }">
                <v-btn
                  v-bind="menuProps"
                  :aria-label="`${person.name}: ${texts.persons.makePrimary}, ${texts.persons.remove}`"
                  data-testid="contact-person-more"
                  density="comfortable"
                  icon="mdi-dots-vertical"
                  size="small"
                  variant="text"
                />
              </template>
              <v-list density="compact">
                <v-list-item
                  v-if="index > 0"
                  data-testid="contact-person-primary"
                  :disabled="saving"
                  prepend-icon="mdi-star-outline"
                  :title="texts.persons.makePrimary"
                  @click="makePrimary(index)"
                />
                <v-list-item
                  data-testid="contact-person-remove"
                  prepend-icon="mdi-account-remove-outline"
                  :title="texts.persons.remove"
                  @click="askRemove(index)"
                />
              </v-list>
            </v-menu>
          </template>
        </div>
      </li>
    </ul>

    <!-- One person: a small form in context. -->
    <NkSheet
      :close-label="texts.common.close"
      :max-width="520"
      :model-value="formOpen"
      :title="formIndex === null ? texts.persons.addTitle : texts.persons.editTitle"
      @close="closeForm"
      @update:model-value="(open: boolean) => !open && closeForm()"
    >
      <form class="contact-persons-form" data-testid="contact-person-form" @submit.prevent="submitForm">
        <v-text-field v-model="formName" autofocus density="comfortable" :label="texts.fields.name" variant="outlined" />
        <v-text-field v-model="formRole" density="comfortable" :label="texts.fields.personRole" variant="outlined" />
        <PhoneNumberInput
          v-model="formPhone"
          :country-label="texts.phone.countryLabel"
          :country-placeholder="texts.phone.countryPlaceholder"
          :default-country-code="defaultCountryCode"
          hide-details="auto"
          density="comfortable"
          :invalid-message="texts.phone.invalid"
          :locale="locale ?? undefined"
          :no-results-message="texts.phone.countryNoResults"
          :number-label="texts.fields.phone"
          variant="outlined"
        />
        <v-text-field v-model="formEmail" density="comfortable" :label="texts.fields.email" type="email" variant="outlined" />
        <v-alert v-if="error !== ''" density="comfortable" type="error" variant="tonal">{{ error }}</v-alert>
        <!-- Enter in a field saves, like the button. -->
        <button class="d-sr-only" :disabled="!formValid || saving" tabindex="-1" type="submit">{{ texts.common.save }}</button>
      </form>
      <template #actions>
        <v-btn :disabled="saving" variant="text" @click="closeForm">{{ texts.common.cancel }}</v-btn>
        <v-btn color="primary" data-testid="contact-person-save" :disabled="!formValid" :loading="saving" @click="submitForm">
          {{ texts.common.save }}
        </v-btn>
      </template>
    </NkSheet>

    <NkConfirmDialog
      :cancel-label="texts.common.cancel"
      :confirm-label="texts.persons.removeAction"
      :error="error"
      :loading="saving"
      :message="fillContactText(texts.persons.removeMessage, { company: contact.name })"
      :model-value="removeCandidate !== null"
      :title="fillContactText(texts.persons.removeConfirm, { name: removeCandidate?.name ?? '' })"
      @cancel="removeIndex = null"
      @confirm="confirmRemove"
      @update:model-value="(open: boolean) => !open && !saving && (removeIndex = null)"
    />
  </section>
</template>

<style scoped>
.contact-persons-panel {
  background: var(--nk-surface);
  border: 1px solid var(--nk-surface-border);
  border-radius: var(--nk-radius-lg);
  container-type: inline-size;
  min-width: 0;
  padding: var(--nk-pad-card);
}

.contact-persons-head {
  align-items: flex-start;
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--nk-space-unit) * 2);
  justify-content: space-between;
}

.contact-persons-head-text {
  display: flex;
  flex: 1 1 16rem;
  flex-direction: column;
  gap: calc(var(--nk-space-unit) * 0.5);
  min-width: 0;
}

.contact-persons-title {
  align-items: baseline;
  color: var(--nk-text-title);
  display: flex;
  font-size: 1.05rem;
  font-weight: 700;
  gap: var(--nk-space-unit);
  line-height: 1.3;
  margin: 0;
}

.contact-persons-count {
  color: var(--nk-text-secondary);
  font-size: 0.85rem;
  font-weight: 600;
}

.contact-persons-lead {
  color: var(--nk-text-secondary);
  font-size: 0.875rem;
  margin: 0;
}

.contact-persons-error {
  margin-top: calc(var(--nk-space-unit) * 2);
}

.contact-persons-list {
  list-style: none;
  margin: calc(var(--nk-space-unit) * 2) 0 0;
  padding: 0;
}

/* One person per row: who, how to reach them, and what can be done. */
.contact-persons-row {
  align-items: center;
  border-top: 1px solid var(--nk-surface-border);
  column-gap: calc(var(--nk-space-unit) * 2);
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) minmax(0, 1.2fr) auto;
  padding: calc(var(--nk-space-unit) * 1.5) 0;
  row-gap: var(--nk-space-unit);
}

.contact-persons-row:last-child {
  padding-bottom: 0;
}

.contact-persons-who,
.contact-persons-channels {
  display: flex;
  flex-direction: column;
  gap: calc(var(--nk-space-unit) * 0.25);
  min-width: 0;
}

.contact-persons-name-row {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: var(--nk-space-unit);
}

.contact-persons-name {
  color: var(--nk-text-primary);
  font-weight: 600;
  overflow-wrap: anywhere;
}

.contact-persons-role,
.contact-persons-none {
  color: var(--nk-text-secondary);
  font-size: 0.875rem;
}

.contact-persons-channel {
  align-items: center;
  color: var(--nk-text-primary);
  display: inline-flex;
  font-size: 0.875rem;
  gap: calc(var(--nk-space-unit) * 0.75);
  overflow-wrap: anywhere;
  text-decoration: none;
}

.contact-persons-channel:hover {
  color: var(--nk-link);
  text-decoration: underline;
}

.contact-persons-channel .v-icon {
  color: var(--nk-text-secondary);
  flex: none;
}

.contact-persons-actions {
  align-items: center;
  display: flex;
  gap: calc(var(--nk-space-unit) * 0.25);
}

/* Wide, the number and the address are links on the row; the quick buttons are for the narrow row. */
.contact-persons-quick {
  display: none;
}

@container (max-width: 40rem) {
  .contact-persons-row {
    grid-template-columns: auto minmax(0, 1fr) auto;
  }

  .contact-persons-channels {
    grid-column: 2 / -1;
    grid-row: 2;
  }
}

.contact-persons-form {
  display: flex;
  flex-direction: column;
  gap: calc(var(--nk-space-unit) * 2);
}
</style>
