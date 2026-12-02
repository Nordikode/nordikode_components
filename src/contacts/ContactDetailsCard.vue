<script setup lang="ts">
/**
 * The «Details» card of a contact (SIGN-2048, moved from Sign): contact
 * person, phone, e-mail, organisation number, website, company, address,
 * since when, and the note on the contact — value over label. «Delete» in
 * the head is shown when the owner allows it; the owner confirms and deletes.
 */
import { computed } from 'vue'
import { toBcp47 } from '../money'
import { contactAddressLine, contactHasRole, type Contact } from './contacts'
import { contactTexts } from './contactTexts'

const props = withDefaults(
  defineProps<{
    /** The user's language. */
    locale?: string | null
    contact: Contact
    canDelete?: boolean
    /** Leaves out organisation number and website (the owner shows them in a card of its own). */
    hideOrganisation?: boolean
  }>(),
  { locale: null, canDelete: false, hideOrganisation: false },
)

const emit = defineEmits<{
  delete: []
}>()

const texts = computed(() => contactTexts(props.locale))
const isCompany = computed(() => props.contact.kind === 'company')
const isCustomer = computed(() => contactHasRole(props.contact, 'CUSTOMER'))
const addressLine = computed(() => contactAddressLine(props.contact))

const contactSince = computed(() => {
  const createdAt = props.contact.created_at

  if (!createdAt) {
    return ''
  }

  const label = new Date(createdAt).toLocaleDateString(toBcp47(props.locale ?? ''), { month: 'long', year: 'numeric' })

  return label.charAt(0).toUpperCase() + label.slice(1)
})

const websiteHref = (website: string): string => (website.startsWith('http') ? website : `https://${website}`)
</script>

<template>
  <section class="hub-card">
    <header class="hub-card-head">
      <h3 class="hub-card-title">{{ texts.details.title }}</h3>
      <v-btn
        v-if="canDelete"
        color="error"
        density="comfortable"
        size="small"
        variant="text"
        @click="emit('delete')"
      >
        {{ texts.common.delete }}
      </v-btn>
    </header>
    <dl class="detail-stack">
      <div v-if="isCompany && contact.contact_name" class="detail-item">
        <dd>{{ contact.contact_name }}</dd>
        <dt>{{ texts.fields.contactName }}</dt>
      </div>
      <div class="detail-item">
        <dd>{{ contact.phone_number || '—' }}</dd>
        <dt>{{ isCompany ? texts.fields.switchboard : texts.fields.phone }}</dt>
      </div>
      <div class="detail-item">
        <dd>{{ contact.email || '—' }}</dd>
        <dt>{{ texts.fields.email }}</dt>
      </div>
      <div v-if="contact.org_number && !hideOrganisation" class="detail-item">
        <dd>{{ contact.org_number }}</dd>
        <dt>{{ texts.fields.orgNumber }}</dt>
      </div>
      <div v-if="contact.website && !hideOrganisation" class="detail-item">
        <dd><a class="detail-link" :href="websiteHref(contact.website)" rel="noopener" target="_blank">{{ contact.website }}</a></dd>
        <dt>{{ texts.fields.website }}</dt>
      </div>
      <div v-if="contact.company_name" class="detail-item">
        <dd>{{ contact.company_name }}</dd>
        <dt>{{ texts.fields.company }}</dt>
      </div>
      <div v-if="addressLine" class="detail-item">
        <dd>{{ addressLine }}</dd>
        <dt>{{ texts.fields.address }}</dt>
      </div>
      <div v-if="contactSince" class="detail-item">
        <dd>{{ contactSince }}</dd>
        <dt>{{ isCustomer ? texts.details.customerSince : texts.details.contactSince }}</dt>
      </div>
      <div v-if="contact.notes" class="detail-item">
        <dd class="contact-notes">{{ contact.notes }}</dd>
        <dt>{{ texts.fields.notes }}</dt>
      </div>
    </dl>
  </section>
</template>

<style scoped>
.detail-link {
  color: rgb(var(--v-theme-primary));
  text-decoration: none;
}

.detail-link:hover {
  text-decoration: underline;
}

/* Details: the value over the label. */
.detail-stack {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin: 0;
}

.detail-item dd {
  margin: 0;
  font-size: 0.9rem;
  font-weight: 600;
  overflow-wrap: anywhere;
}

.detail-item dt {
  margin-top: 1px;
  color: var(--nk-text-secondary);
  font-size: 0.72rem;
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

.contact-notes {
  white-space: pre-wrap;
}
</style>
