<script setup lang="ts">
/**
 * The contact field you type in (SIGN-2291): the field in a short form where
 * the person names a contact and moves on. While the person types, the
 * owner's hits stand in a list under the field — the owner's own suggestions
 * first (the names read out of a project's files), then the register — and a
 * name that is not there can be added as a new contact. The owner creates it
 * when the form is saved.
 *
 * `ContactPickerField` with the picker dialog is still the standard where a
 * contact is chosen among many (cards, paging, «New contact» with every
 * field). This field is for the form where the name is known.
 *
 * The field shows what it is handed and says what the person did:
 * - `search` is the text in the field (`v-model:search`); the owner searches.
 * - `groups` are the rows under the field, heading by heading.
 * - `chosen` is what is chosen. The field is then a card with the name, a
 *   quiet line and «Remove»; a contact that is not in the register yet says
 *   so and lets the person say whether it is a person or a company.
 * - `pick` is a row, `create` the name to add as new, `commit` the text the
 *   person left in the field without picking a row (the field was left, or
 *   Enter was pressed).
 * - `prefilled` gives the surface for what the product filled in itself.
 *
 * `@nordikode/app-core/contacts` has the connected one (`ContactSuggest`).
 */
import { computed, nextTick, ref, useId } from 'vue'
import IdentityAvatar from '../components/IdentityAvatar.vue'
import NkStatusChip from '../components/NkStatusChip.vue'
import {
  contactPickerScope,
  type ContactKind,
  type ContactRole,
  type ContactSuggestChoice,
  type ContactSuggestGroup,
  type ContactSuggestItem,
} from './contacts'
import { contactTexts } from './contactTexts'

const CREATE_VALUE = '__nk-contact-suggest-create__'
const KINDS: readonly ContactKind[] = ['person', 'company']

const props = withDefaults(
  defineProps<{
    /** The user's language. */
    locale?: string | null
    /** The field's label, also over the chosen contact. */
    label: string
    /**
     * The field's name. Required: browsers take a name field for the user's
     * own name, and Vuetify can only stop that on a field with a name (SIGN-1907).
     */
    name: string
    /** The role the context is about: gives the texts («Add as new customer»). */
    preferRole?: ContactRole | null
    /** The text in the field. */
    search?: string
    /** The rows under the field, heading by heading. Empty groups are not shown. */
    groups?: ContactSuggestGroup[]
    /** What is chosen; null shows the field. */
    chosen?: ContactSuggestChoice | null
    /** The owner can create a contact: a typed name gets the row «Add as new …». */
    allowCreate?: boolean
    /** The owner is searching. */
    loading?: boolean
    /** The product filled the choice in itself (from files): the surface says so until the person changes it. */
    prefilled?: boolean
    disabled?: boolean
    errorMessages?: string | string[]
  }>(),
  {
    locale: null,
    preferRole: null,
    search: '',
    groups: () => [],
    chosen: null,
    allowCreate: false,
    loading: false,
    prefilled: false,
    disabled: false,
    errorMessages: () => [],
  },
)

const emit = defineEmits<{
  'update:search': [value: string]
  /** The person picked a row. */
  pick: [item: ContactSuggestItem]
  /** The person picked «Add as new …» for the name. */
  create: [name: string]
  /** The person left the field with a name in it and no row picked. */
  commit: [name: string]
  /** The person removed the choice. */
  clear: []
  /** Person or company, for a contact that is not in the register yet. */
  'update:kind': [kind: ContactKind]
}>()

const texts = computed(() => contactTexts(props.locale))
const scope = computed(() => contactPickerScope(props.preferRole))
const labelId = `contact-suggest-${useId()}`

interface ListRow {
  type?: 'subheader' | 'divider'
  title: string
  value: string
  item?: ContactSuggestItem
  create?: boolean
}

const term = computed(() => props.search.trim())

/** A name that stands in the rows already is not offered as new. */
const termIsListed = computed(() => {
  const wanted = term.value.toLowerCase()

  return props.groups.some((group) => group.items.some((item) => item.name.trim().toLowerCase() === wanted))
})

const showCreate = computed(() => props.allowCreate && term.value !== '' && !termIsListed.value)

const rows = computed<ListRow[]>(() => {
  const list: ListRow[] = []

  for (const group of props.groups) {
    if (group.items.length === 0) {
      continue
    }

    if (group.title) {
      list.push({ type: 'subheader', title: group.title, value: `head:${group.key}` })
    }

    for (const item of group.items) {
      list.push({ title: item.name, value: `${group.key}:${item.key}`, item })
    }
  }

  if (showCreate.value) {
    if (list.length > 0) {
      list.push({ type: 'divider', title: '', value: 'divider:create' })
    }

    list.push({ title: texts.value.suggest.typedName.replace('{name}', term.value), value: CREATE_VALUE, create: true })
  }

  return list
})

const menu = ref(false)
const field = ref<{ focus: () => void } | null>(null)
/** A row was just picked: the text the field is left with is not a name to commit. */
let picked = false

const onSearch = (value: string | null): void => {
  const text = value ?? ''

  if (text !== props.search) {
    emit('update:search', text)
  }
}

/** The combobox hands the typed text as a string and a picked row as the row itself. */
const onModel = (value: unknown): void => {
  if (value === null || typeof value !== 'object') {
    return
  }

  const row = value as ListRow

  picked = true
  menu.value = false

  if (row.create) {
    emit('create', term.value)
  } else if (row.item) {
    emit('pick', row.item)
  }
}

const onFocused = (focused: boolean): void => {
  if (focused) {
    picked = false

    return
  }

  // A press on a row takes the focus before the row is picked: wait for the pick.
  window.setTimeout(() => {
    if (!picked && props.chosen === null && term.value !== '') {
      emit('commit', term.value)
    }
  }, 0)
}

/**
 * Enter in the field settles the name that stands there, as leaving the field
 * does: it never sends the owner's form, and it never takes a row the person
 * did not point at. (A row is chosen with the arrow keys and Enter, or a press.)
 */
const onEnter = (): void => {
  window.setTimeout(() => {
    if (!picked && props.chosen === null && term.value !== '') {
      emit('commit', term.value)
    }
  }, 0)
}

const clear = (): void => {
  emit('clear')
  void nextTick(() => field.value?.focus())
}

// An empty text is no message: the field then holds no room for one.
const errors = computed(() => [props.errorMessages].flat().filter((message) => message !== ''))

const fieldValue = computed(() => (props.search === '' ? null : props.search))
const listProps = computed(() => ({ 'aria-label': props.label }))

defineExpose({ focus: () => field.value?.focus() })
</script>

<template>
  <div class="contact-suggest" :class="{ 'contact-suggest--prefilled': prefilled && chosen !== null }">
    <template v-if="chosen">
      <span :id="labelId" class="contact-suggest-label">{{ label }}</span>
      <div :aria-labelledby="labelId" class="contact-suggest-chosen" data-testid="contact-suggest-chosen" role="group">
        <v-avatar v-if="chosen.kind === 'company'" color="secondary" size="36">
          <v-icon aria-hidden="true" icon="mdi-domain" size="18" />
        </v-avatar>
        <IdentityAvatar v-else color="secondary" :image-url="null" :name="chosen.name" :size="36" />
        <span class="contact-suggest-texts">
          <span class="contact-suggest-name">{{ chosen.name }}</span>
          <span v-if="chosen.subline" class="contact-suggest-sub">{{ chosen.subline }}</span>
        </span>
        <NkStatusChip v-if="chosen.isNew" data-testid="contact-suggest-new" size="sm" tone="neutral">
          {{ texts.picker.createFor[scope] }}
        </NkStatusChip>
        <v-btn
          v-if="!disabled"
          :aria-label="texts.picker.clearFor[scope]"
          class="contact-suggest-clear"
          data-testid="contact-suggest-clear"
          density="comfortable"
          icon="mdi-close"
          size="small"
          variant="text"
          @click="clear"
        />

        <!-- Not in the register yet: person or company is the person's to say — it is never read from the name. -->
        <div v-if="chosen.isNew" :aria-label="texts.kind.label" class="contact-suggest-kinds" role="radiogroup">
          <button
            v-for="kind in KINDS"
            :key="kind"
            :aria-checked="chosen.kind === kind"
            class="contact-suggest-kind"
            :class="{ 'contact-suggest-kind--on': chosen.kind === kind }"
            :data-testid="`contact-suggest-kind-${kind}`"
            :disabled="disabled"
            role="radio"
            type="button"
            @click="emit('update:kind', kind)"
          >
            {{ texts.kind[kind] }}
          </button>
        </div>
      </div>
      <!-- The owner's message about the chosen contact (it could not be saved, it lacks something). -->
      <p v-for="message in errors" :key="message" class="contact-suggest-error" data-testid="contact-suggest-error" role="alert">
        {{ message }}
      </p>
    </template>

    <v-combobox
      v-else
      ref="field"
      v-model:menu="menu"
      autocomplete="suppress"
      data-testid="contact-suggest-field"
      :disabled="disabled"
      :error-messages="errors"
      hide-details="auto"
      hide-no-data
      :items="rows"
      :label="label"
      :list-props="listProps as never"
      :loading="loading"
      :menu-icon="''"
      :model-value="fieldValue"
      :name="name"
      no-filter
      return-object
      @keydown.enter="onEnter"
      @update:focused="onFocused"
      @update:model-value="onModel"
      @update:search="onSearch"
    >
      <template #subheader="{ props: headProps }">
        <v-list-subheader class="contact-suggest-head">{{ (headProps as { title?: string }).title }}</v-list-subheader>
      </template>
      <template #item="{ props: itemProps, item }">
        <v-list-item
          v-if="(item as ListRow).create"
          v-bind="itemProps"
          class="contact-suggest-row contact-suggest-row--create"
          data-testid="contact-suggest-create"
          :subtitle="texts.suggest.addAsNewFor[scope]"
        >
          <template #prepend>
            <v-avatar class="contact-suggest-plus" size="36">
              <v-icon aria-hidden="true" icon="mdi-plus" size="20" />
            </v-avatar>
          </template>
        </v-list-item>
        <v-list-item
          v-else
          v-bind="itemProps"
          class="contact-suggest-row"
          data-testid="contact-suggest-row"
          :subtitle="(item as ListRow).item?.subline ?? undefined"
        >
          <template #prepend>
            <v-avatar v-if="(item as ListRow).item?.kind === 'company'" color="secondary" size="36">
              <v-icon aria-hidden="true" icon="mdi-domain" size="18" />
            </v-avatar>
            <IdentityAvatar v-else color="secondary" :image-url="null" :name="(item as ListRow).title" :size="36" />
          </template>
        </v-list-item>
      </template>
    </v-combobox>
  </div>
</template>

<style scoped>
.contact-suggest {
  display: flex;
  flex-direction: column;
  gap: calc(var(--nk-space-unit) * 0.75);
  min-width: 0;
}

.contact-suggest-label {
  color: var(--nk-text-secondary);
  font-size: 0.78rem;
  font-weight: 600;
}

.contact-suggest-chosen {
  align-items: center;
  background: rgb(var(--v-theme-surface));
  border: 1px solid var(--nk-surface-border);
  border-radius: var(--nk-radius-md);
  display: flex;
  flex-wrap: wrap;
  gap: var(--nk-space-unit) calc(var(--nk-space-unit) * 1.5);
  min-width: 0;
  padding: calc(var(--nk-space-unit) * 1.25) var(--nk-space-unit) calc(var(--nk-space-unit) * 1.25) calc(var(--nk-space-unit) * 2);
}

/* What the product filled in itself, until the person changes it. */
.contact-suggest--prefilled .contact-suggest-chosen {
  background: var(--nk-prefill-soft);
  color: var(--nk-on-prefill-soft);
}

.contact-suggest-texts {
  display: flex;
  flex: 1 1 0;
  flex-direction: column;
  min-width: 0;
}

.contact-suggest-name {
  font-weight: 600;
  overflow-wrap: anywhere;
}

.contact-suggest-error {
  color: rgb(var(--v-theme-error));
  font-size: 0.75rem;
  line-height: 1.4;
  margin: calc(var(--nk-space-unit) * 0.75) 0 0;
  padding-inline: calc(var(--nk-space-unit) * 2);
}

.contact-suggest-sub {
  color: var(--nk-text-secondary);
  font-size: 0.82rem;
  overflow-wrap: anywhere;
}

.contact-suggest-clear {
  color: var(--nk-text-secondary);
  flex-shrink: 0;
}

.contact-suggest-kinds {
  display: flex;
  flex: 1 1 100%;
  flex-wrap: wrap;
  gap: var(--nk-space-unit);
}

.contact-suggest-kind {
  background: none;
  border: 1px solid var(--nk-surface-border);
  border-radius: var(--nk-radius-pill);
  color: var(--nk-text-primary);
  cursor: pointer;
  font: inherit;
  font-size: 0.82rem;
  min-height: calc(var(--nk-space-unit) * 4);
  padding: 0 calc(var(--nk-space-unit) * 1.5);
}

.contact-suggest-kind--on {
  background: var(--nk-surface-soft-accent);
  border-color: var(--nk-text-secondary);
  font-weight: 600;
}

.contact-suggest-kind:focus-visible {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: 2px;
}

.contact-suggest-kind:disabled {
  cursor: default;
  opacity: 0.6;
}

.contact-suggest-head {
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.contact-suggest-row {
  min-height: calc(var(--nk-space-unit) * 7);
}

.contact-suggest-plus {
  background: var(--nk-action-primary-soft);
  color: var(--nk-on-action-primary-soft);
}
</style>
