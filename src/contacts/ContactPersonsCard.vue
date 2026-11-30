<script setup lang="ts">
/**
 * The contact persons of a contact (SIGN-2048, moved from Sign). For a
 * company: who do we call — each person with role, phone and e-mail, the
 * first one marked as primary, and «Call» and «E-mail» on the row. For a
 * person: the plain list. Without contact persons the card is not there.
 *
 * `#person-actions="{ person }"` puts the owner's own actions before «Call»
 * (Sign: a message to the person).
 */
import { computed } from 'vue'
import IdentityAvatar from '../components/IdentityAvatar.vue'
import NkStatusChip from '../components/NkStatusChip.vue'
import type { Contact } from './contacts'
import { contactTexts } from './contactTexts'

const props = withDefaults(
  defineProps<{
    /** The user's language. */
    locale?: string | null
    contact: Contact
  }>(),
  { locale: null },
)

const texts = computed(() => contactTexts(props.locale))
const isCompany = computed(() => props.contact.kind === 'company')
const persons = computed(() => props.contact.contact_persons ?? [])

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
  <!-- A company: the contact persons — who do we call? -->
  <section v-if="isCompany && persons.length > 0" class="hub-card">
    <header class="hub-card-head">
      <h3 class="hub-card-title">{{ texts.fields.contactPersons }}</h3>
      <span class="hub-card-count">{{ persons.length }}</span>
    </header>
    <div
      v-for="(person, index) in persons"
      :key="person.name"
      class="contact-person contact-person--card"
      :class="{ 'contact-person--primary': index === 0 }"
    >
      <IdentityAvatar :image-url="null" :name="person.name" :size="30" color="secondary" />
      <span class="contact-person-text">
        <span class="contact-person-name-row">
          <span class="contact-person-name">{{ person.name }}</span>
          <NkStatusChip v-if="index === 0" class="contact-person-primary" :label="texts.persons.primary" size="sm" tone="success" />
        </span>
        <span v-if="person.role" class="contact-person-role">{{ person.role }}</span>
        <span class="contact-person-meta">
          {{ [person.phone_number, person.email].filter(Boolean).join(' · ') }}
        </span>
      </span>
      <span class="contact-person-actions">
        <slot name="person-actions" :person="person" />
        <v-btn
          v-if="person.phone_number"
          :aria-label="texts.persons.call"
          density="comfortable"
          icon="mdi-phone-outline"
          size="x-small"
          variant="text"
          @click="callNumber(person.phone_number)"
        />
        <v-btn
          v-if="person.email"
          :aria-label="texts.persons.email"
          density="comfortable"
          icon="mdi-email-outline"
          size="x-small"
          variant="text"
          @click="emailAddress(person.email)"
        />
      </span>
    </div>
  </section>

  <!-- A person keeps the plain list. -->
  <section v-else-if="!isCompany && persons.length > 0" class="hub-card">
    <header class="hub-card-head">
      <h3 class="hub-card-title">{{ texts.fields.contactPersons }}</h3>
    </header>
    <div v-for="person in persons" :key="person.name" class="contact-person">
      <span class="contact-person-name">{{ person.name }}</span>
      <span class="contact-person-meta">
        {{ [person.phone_number, person.email].filter(Boolean).join(' · ') }}
      </span>
    </div>
  </section>
</template>

<style scoped>
/* The rules stand in the order they had in Sign: `.contact-person` comes
   after `.contact-person--card` and decides direction and padding for both. */
.contact-person--card {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  padding: 8px 0;
  border-bottom: 1px solid var(--nk-surface-border);
}

.contact-person--card:last-child {
  border-bottom: 0;
}

.contact-person-name-row {
  display: flex;
  gap: 8px;
  align-items: center;
}

.contact-person-primary {
  font-size: 0.6rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.contact-person-actions {
  display: flex;
  flex: none;
  gap: 2px;
}

.contact-person-role {
  color: var(--nk-text-secondary);
  font-size: 0.76rem;
  font-style: italic;
}

.hub-card {
  padding: 16px 20px;
  border: 1px solid var(--nk-surface-border);
  border-radius: 12px;
  background: rgb(var(--v-theme-surface));
}

.hub-card-head {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}

.hub-card-title {
  color: var(--nk-text-title);
  margin: 0;
  font-size: 1rem;
  font-weight: 700;
}

.hub-card-count {
  color: var(--nk-text-secondary);
  font-size: 0.8rem;
  font-weight: 600;
}

.contact-person {
  display: flex;
  flex-direction: column;
  padding: 6px 0;
}

.contact-person-name {
  font-size: 0.88rem;
  font-weight: 500;
}

.contact-person-meta {
  color: var(--nk-text-secondary);
  font-size: 0.78rem;
}
</style>
