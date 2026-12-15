<script setup lang="ts">
/**
 * The contact list (SIGN-2048, moved from Sign): the register as rows on the
 * shared list pane (`NkListPane`) — a letter head per group, person or
 * company, the roles as chips, and paging. Search, filters and paging happen
 * on the server: the owner hands in the current page and is told what the
 * person did.
 *
 * What an app adds stays with the app, in slots:
 * - `#actions`: buttons before «New contact» (Sign: import).
 * - `#row-meta="{ contact }"`: at the right of a row (Sign: project chips).
 * - `#sort`: another order to choose, before the A–Z button (Sign: the
 *   ranked orders). With `ranked`, the server's order stands: no letter
 *   heads, and no A–Z button.
 * - `#list-head`: above the rows (Sign: the note on a ranked order).
 * - `#columns-head`: column heads on the line of the contacts' head, at the
 *   right, over the columns (Sign: last contact, open offers, won), and
 *   `#row-columns="{ contact }"`: columns on a row, between the text and
 *   the right side.
 * - `#extra-list`: more rows under the contacts (Sign: colleagues). With
 *   `combined`, the contacts get a head of their own, and the list is empty
 *   only when both it and the extra rows (`extraCount`) are.
 */
import { computed } from 'vue'
import IdentityAvatar from '../components/IdentityAvatar.vue'
import NkListPane from '../components/NkListPane.vue'
import ContactRoleChip from './ContactRoleChip.vue'
import { CONTACT_ROLES, contactHasRole, type Contact, type ContactPageMeta } from './contacts'
import { contactTexts, fillContactText } from './contactTexts'

const props = withDefaults(
  defineProps<{
    /** The user's language. */
    locale?: string | null
    /** The current page — search, role filter and paging are the server's. */
    contacts: Contact[]
    meta: ContactPageMeta | null
    loading: boolean
    search: string
    /** The filter chips under the search, and the one that is on. Without filters there is no chip row. */
    filters?: Array<{ value: string; label: string }>
    activeFilter?: string
    /** Default: «Search all contacts». */
    searchPlaceholder?: string
    /** What the list says when it is empty. Default: the register's own text, by whether a search is on. */
    emptyText?: string
    canCreate?: boolean
    /** The row marked as chosen. With the list first (SIGN-1888) none is. */
    selectedId?: string
    sortAscending?: boolean
    /** The page is ranked by the server (SIGN-1991): its order stands, without letter heads. */
    ranked?: boolean
    /** A contact is open — the list is hidden but stays mounted. */
    detailOpen?: boolean
    /** False hides the contacts and their count (the owner shows only its own rows). */
    showContacts?: boolean
    /** The list also holds the owner's rows in `#extra-list`. */
    combined?: boolean
    /** How many rows the owner shows in `#extra-list`. */
    extraCount?: number
    headingTag?: 'h1' | 'h2' | 'h3'
  }>(),
  {
    locale: null,
    filters: () => [],
    activeFilter: undefined,
    searchPlaceholder: undefined,
    emptyText: undefined,
    canCreate: false,
    selectedId: undefined,
    sortAscending: true,
    ranked: false,
    detailOpen: false,
    showContacts: true,
    combined: false,
    extraCount: 0,
    headingTag: 'h1',
  },
)

const emit = defineEmits<{
  'update:search': [value: string]
  /** A filter chip was pressed. */
  filter: [value: string]
  select: [id: string]
  create: []
  page: [delta: number]
  toggleSort: []
}>()

const texts = computed(() => contactTexts(props.locale))

const allEmpty = computed(() => props.combined && !props.loading && props.contacts.length + props.extraCount === 0)

// Alphabetical groups: a letter head per group, sorted A–Z or Z–A. The
// server delivers the page in alphabetical order; the direction is turned
// here, inside the page.
const groupedContacts = computed(() => {
  if (props.ranked) {
    return [{ letter: '', items: props.contacts }]
  }

  const sorted = [...props.contacts].sort((a, b) =>
    props.sortAscending ? a.name.localeCompare(b.name) : b.name.localeCompare(a.name),
  )

  const groups: Array<{ letter: string; items: Contact[] }> = []

  for (const contact of sorted) {
    const letter = (contact.name.charAt(0) || '#').toUpperCase()
    const group = groups[groups.length - 1]

    if (group && group.letter === letter) {
      group.items.push(contact)
    } else {
      groups.push({ letter, items: [contact] })
    }
  }

  return groups
})

const kindWord = (contact: Contact): string => (contact.kind === 'company' ? texts.value.kind.company : texts.value.kind.person)

const secondaryLine = (contact: Contact): string =>
  [contact.contact_name, contact.email, contact.phone_number].filter(Boolean).join(' · ')

const rolesOf = (contact: Contact) => CONTACT_ROLES.filter((role) => contactHasRole(contact, role))

const shownEmptyText = computed(
  () => props.emptyText ?? (props.search.trim() !== '' ? texts.value.list.scopes.all.noMatches : texts.value.list.scopes.all.empty),
)
</script>

<template>
  <NkListPane
    class="contact-panel"
    :detail-open="detailOpen"
    :heading-tag="headingTag"
    list-first
    :search="search"
    :search-placeholder="searchPlaceholder ?? texts.list.scopes.all.searchPlaceholder"
    :title="texts.list.title"
    @update:search="emit('update:search', $event)"
  >
    <template #actions>
      <slot name="actions" />
      <v-btn v-if="canCreate" prepend-icon="mdi-plus" @click="emit('create')">{{ texts.list.newContact }}</v-btn>
    </template>

    <template v-if="filters.length > 0" #toolbar>
      <v-chip
        v-for="filter in filters"
        :key="filter.value"
        :class="{ 'panel-filter--active': activeFilter === filter.value }"
        size="small"
        variant="tonal"
        @click="emit('filter', filter.value)"
      >
        {{ filter.label }}
      </v-chip>
    </template>

    <div v-if="showContacts" class="panel-count-row">
      <!-- Antallet er ukjent til første svar (SIGN-2085): aldri «0 av 0» mens lista hentes. -->
      <span v-if="meta === null && loading" aria-hidden="true" class="panel-count panel-count--pending" />
      <span v-else class="panel-count">{{ fillContactText(texts.list.countOf, { count: contacts.length, total: meta?.total ?? contacts.length }) }}</span>
      <div class="panel-sort-group">
        <slot name="sort" />
        <button v-if="!ranked" class="panel-sort" type="button" @click="emit('toggleSort')">
          {{ texts.list.sort }}
          <v-icon :icon="sortAscending ? 'mdi-arrow-down' : 'mdi-arrow-up'" size="13" />
        </button>
      </div>
    </div>

    <slot v-if="showContacts" name="list-head" />

    <div class="contact-items">
      <p v-if="allEmpty" class="panel-state">{{ shownEmptyText }}</p>

      <!-- One list for the whole register (SIGN-779): the roles are chips on the row. -->
      <template v-if="showContacts">
        <!-- The contacts' head (SIGN-2231): the section head at the left, and
             the owner's column heads at the right on the same line, over the
             columns they name. -->
        <div v-if="contacts.length > 0 && (combined || $slots['columns-head'])" class="contact-items-head">
          <span v-if="combined" class="section-head">{{ texts.list.sectionContacts }}</span>
          <slot name="columns-head" />
        </div>

        <div v-if="loading && contacts.length === 0" class="panel-state">
          <v-progress-circular color="primary" indeterminate size="24" />
        </div>

        <p v-else-if="!combined && contacts.length === 0" class="panel-state">{{ shownEmptyText }}</p>

        <template v-else>
          <template v-for="group in groupedContacts" :key="group.letter">
            <span v-if="group.letter" class="letter-head">{{ group.letter }}</span>
            <button
              v-for="contact in group.items"
              :key="contact.id"
              class="contact-item contact-item--person"
              :class="{ 'contact-item--selected': contact.id === selectedId }"
              type="button"
              @click="emit('select', contact.id)"
            >
              <v-avatar v-if="contact.kind === 'company'" class="contact-item-avatar" color="secondary" size="34">
                <v-icon icon="mdi-domain" size="16" />
              </v-avatar>
              <IdentityAvatar v-else class="contact-item-avatar" :image-url="null" :name="contact.name" :size="34" color="secondary" />
              <span class="contact-item-text">
                <span class="contact-item-title">{{ contact.name }}</span>
                <span v-if="secondaryLine(contact)" class="contact-item-sub">{{ secondaryLine(contact) }}</span>
                <span class="contact-item-tags">
                  <span class="contact-item-kind">{{ kindWord(contact) }}</span>
                  <ContactRoleChip v-for="role in rolesOf(contact)" :key="role" :locale="locale" :role="role" />
                </span>
              </span>
              <slot name="row-columns" :contact="contact" />
              <span class="contact-item-side">
                <span v-if="contactHasRole(contact, 'SUBCONTRACTOR') && contact.rating !== null" class="contact-item-rating">
                  <v-icon icon="mdi-star" size="13" />
                  {{ contact.rating }}
                </span>
                <slot name="row-meta" :contact="contact" />
              </span>
            </button>
          </template>

          <div v-if="meta !== null && meta.lastPage > 1" class="panel-pagination">
            <v-btn
              :aria-label="texts.list.previousPage"
              density="comfortable"
              :disabled="!meta.hasPreviousPage || loading"
              icon="mdi-chevron-left"
              size="small"
              variant="text"
              @click="emit('page', -1)"
            />
            <span class="panel-pagination-label">
              {{ fillContactText(texts.list.pageOf, { page: meta.page, lastPage: meta.lastPage }) }}
            </span>
            <v-btn
              :aria-label="texts.list.nextPage"
              density="comfortable"
              :disabled="!meta.hasNextPage || loading"
              icon="mdi-chevron-right"
              size="small"
              variant="text"
              @click="emit('page', 1)"
            />
          </div>
        </template>
      </template>

      <slot name="extra-list" />
    </div>
  </NkListPane>
</template>

<style scoped>
/* The chosen filter stands on the marking surface (cold tar tint) with ink
   text, never filled in the action colour — that colour is for actions
   (SIGN-690). The list carries the rule itself (SIGN-2048): no app styles
   the chip in its own stylesheet. */
.v-chip.panel-filter--active {
  background: var(--nk-surface-soft-accent);
  color: var(--nk-text-primary);
  font-weight: 600;
}

.v-chip.panel-filter--active :deep(.v-chip__underlay) {
  display: none;
}

/* SIGN-318: every contact is a card of its own with air between them on a
   soft background — the same row pattern as the project list (SIGN-270). */
.contact-items {
  background: rgb(var(--v-theme-surface-soft));
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px 12px;
}

.panel-state {
  color: var(--nk-text-secondary);
  display: flex;
  font-size: 0.9rem;
  justify-content: center;
  margin: 0;
  padding: 28px 20px;
  text-align: center;
}

.contact-item {
  background: rgb(var(--v-theme-surface));
  border: 1px solid var(--nk-surface-border);
  border-radius: var(--nk-radius-md, 10px);
  cursor: pointer;
  display: block;
  flex-shrink: 0;
  font: inherit;
  padding: 12px 14px;
  text-align: left;
  width: 100%;
}

.contact-item--selected {
  /* A chosen row = the highlight surface with the same hairline as other cards (SIGN-690). */
  background: var(--nk-surface-soft-accent);
  border-color: var(--nk-surface-border);
}

.contact-item:hover:not(.contact-item--selected) {
  border-color: var(--nk-text-secondary);
}

.contact-item-title {
  display: block;
  font-size: 0.95rem;
  font-weight: 700;
  min-width: 0;
  overflow-wrap: anywhere;
}

.contact-item-rating {
  align-items: center;
  color: var(--nk-text-secondary);
  display: inline-flex;
  font-size: 0.82rem;
  gap: 2px;
  white-space: nowrap;
}

.contact-item-sub {
  color: var(--nk-text-secondary);
  display: block;
  font-size: 0.82rem;
  margin-top: 4px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* The kind word and the role chips on the row (SIGN-779): one line that wraps when it must. */
.contact-item-tags {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 6px;
}

.panel-pagination {
  align-items: center;
  display: flex;
  gap: 10px;
  justify-content: center;
  padding: 10px 0 16px;
}

.panel-pagination-label {
  color: var(--nk-text-secondary);
  font-size: 0.82rem;
}

/* The contacts' head row (SIGN-2231): the section head and the owner's column
   heads on one line. The column heads stand at the right also when there is no
   section head. */
.contact-items-head {
  align-items: baseline;
  display: flex;
  gap: calc(var(--nk-space-unit) * 2);
  justify-content: flex-end;
}

.contact-items-head .section-head {
  margin-inline-end: auto;
}

/* The head of the contacts when the list also holds the owner's rows. */
.section-head {
  color: var(--nk-text-secondary);
  display: block;
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  padding: 6px 6px 0;
  text-transform: uppercase;
}

.panel-count-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 20px 8px;
}

/* Plassen til antallet holdes av til første svar (SIGN-2085). */
.panel-count--pending {
  min-height: 1em;
}

.panel-count {
  color: var(--nk-text-secondary);
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.panel-sort {
  display: flex;
  gap: 3px;
  align-items: center;
  padding: 3px 8px;
  border: 1px solid var(--nk-surface-border);
  border-radius: 8px;
  background: transparent;
  color: var(--nk-text-secondary);
  font: inherit;
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  cursor: pointer;
}

.panel-sort-group {
  align-items: center;
  display: flex;
  gap: 6px;
}

.letter-head {
  display: block;
  padding: 4px 6px 0;
  color: var(--nk-text-secondary);
  font-size: 0.7rem;
  font-weight: 700;
}

.contact-item--person {
  display: flex;
  gap: 10px;
  align-items: center;
}

.contact-item-avatar {
  flex: none;
}

.contact-item-text {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.contact-item-kind {
  color: var(--nk-text-secondary);
  font-size: 0.62rem;
  font-weight: 600;
  letter-spacing: 0.07em;
}

.contact-item-side {
  align-items: flex-end;
  display: flex;
  flex: none;
  flex-direction: column;
  gap: 6px;
}
</style>
