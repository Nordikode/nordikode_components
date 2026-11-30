<script setup lang="ts">
/**
 * NkAddressField (SIGN-2048): the one address field with suggestions, for
 * every app. A `v-combobox` where free text is always valid: the person can
 * type any address, and the suggestions from the app's lookup are a help.
 *
 * - The lookup is asked 300 ms after the person stops typing, from three
 *   characters, and only while the field has focus. An answer to an older
 *   text is dropped.
 * - One session token per typing session: the same on every `suggest` call
 *   and on the `resolve` call when a suggestion is picked, then a new one.
 * - `fill="singleLine"` (default) writes the whole address into the field
 *   (a project's address); `fill="street"` writes the street line only, and
 *   the owner fills postal code, city and country from `pick`.
 * - When the lookup answers `available: false`, or fails, the field is a
 *   plain text field: no list, no message.
 *
 * An empty field has the value `null`, and an owner that keeps the address
 * as text can hand in an empty string for it. To Vuetify's combobox an empty
 * string is a value, and the label then stands floated over an empty field:
 * the field hands the combobox `null` for it.
 *
 * Everything else (`density`, `variant`, `hint`, `clearable`, icons …) goes
 * straight to the combobox.
 */
import { computed, onBeforeUnmount, ref, shallowRef } from 'vue'
import type {
  NkAddressDetails,
  NkAddressFieldLabels,
  NkAddressLookup,
  NkAddressSuggestion,
} from '../types/NkAddressLookup'

const DEBOUNCE_MS = 300
const MIN_QUERY_LENGTH = 3
/** How long the field stays a plain text field after the lookup said it cannot be used. */
const UNAVAILABLE_PAUSE_MS = 60_000

const props = withDefaults(
  defineProps<{
    modelValue: string | null
    label?: string
    /** Where suggestions come from. Without it the field is a plain text field. */
    lookup?: NkAddressLookup | null
    /** ISO 3166-1 alpha-2, only when the person chose a country: limits the suggestions to it. */
    countryCode?: string | null
    /** What a picked suggestion writes into the field. */
    fill?: 'singleLine' | 'street'
    labels?: NkAddressFieldLabels
    /**
     * The field's name. Required: browsers offer the user's own address in a
     * field they take for an address field, and Vuetify can only stop that
     * (`autocomplete="suppress"`) on a field with a name (SIGN-1907).
     */
    name: string
  }>(),
  { label: undefined, lookup: null, countryCode: null, fill: 'singleLine', labels: undefined },
)

const emit = defineEmits<{
  'update:modelValue': [value: string | null]
  /** What stands in the field while the person types (the combobox's search text). */
  'update:search': [value: string]
  /** A suggestion was picked and the lookup knew the address behind it. */
  pick: [details: NkAddressDetails]
}>()

interface SuggestionItem extends NkAddressSuggestion {
  /** The combobox shows this as the item's first line. */
  title: string
  value: string
}

const items = shallowRef<SuggestionItem[]>([])
const attribution = ref<string | null>(null)
/** The lookup answered the text in the field with nothing. */
const answeredEmpty = ref(false)
const focused = ref(false)
const menu = ref(false)

const newSessionToken = (): string =>
  typeof globalThis.crypto?.randomUUID === 'function'
    ? globalThis.crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 14)}`

let sessionToken = newSessionToken()
let timer: ReturnType<typeof setTimeout> | null = null
let sequence = 0
let unavailableUntil = 0
/** Texts the field wrote itself when a suggestion was picked: they are not typing and are not looked up. */
const written = new Set<string>()

const clearTimer = (): void => {
  if (timer !== null) {
    clearTimeout(timer)
    timer = null
  }
}

const clearSuggestions = (): void => {
  items.value = []
  attribution.value = null
  answeredEmpty.value = false
}

const singleLineOf = (suggestion: NkAddressSuggestion): string =>
  [suggestion.primary, suggestion.secondary].filter((part) => typeof part === 'string' && part.trim() !== '').join(', ')

const suggest = async (query: string): Promise<void> => {
  const lookup = props.lookup

  if (!lookup) {
    return
  }

  const current = ++sequence

  try {
    const answer = await lookup.suggest(query, sessionToken, props.countryCode || undefined)

    // An answer to a text the person has typed past is dropped.
    if (current !== sequence) {
      return
    }

    if (!answer.available) {
      unavailableUntil = Date.now() + UNAVAILABLE_PAUSE_MS
      clearSuggestions()

      return
    }

    items.value = answer.suggestions.map((suggestion) => ({ ...suggestion, title: suggestion.primary, value: suggestion.placeId }))
    attribution.value = answer.suggestions.length > 0 ? answer.attribution : null
    answeredEmpty.value = answer.suggestions.length === 0

    // The combobox opens its list when suggestions arrive; «no addresses» has to be opened here.
    if (answeredEmpty.value && props.labels?.noMatches && focused.value) {
      menu.value = true
    }
  } catch {
    // The lookup is a help: when it fails, the field is a plain text field.
    if (current === sequence) {
      clearSuggestions()
    }
  }
}

const onSearch = (value: string | null): void => {
  const text = value ?? ''

  emit('update:search', text)
  clearTimer()

  if (written.has(text)) {
    return
  }

  written.clear()
  answeredEmpty.value = false

  const query = text.trim()

  if (!props.lookup || !focused.value || query.length < MIN_QUERY_LENGTH || Date.now() < unavailableUntil) {
    // Whatever was asked for an earlier text no longer applies.
    sequence += 1
    clearSuggestions()

    return
  }

  timer = setTimeout(() => {
    timer = null
    void suggest(query)
  }, DEBOUNCE_MS)
}

const pick = async (suggestion: NkAddressSuggestion): Promise<void> => {
  const lookup = props.lookup
  const provisional = props.fill === 'street' ? suggestion.primary : singleLineOf(suggestion)
  const token = sessionToken

  // The pick ends the typing session: the next one gets its own token.
  sessionToken = newSessionToken()
  sequence += 1
  clearTimer()
  clearSuggestions()
  // The combobox shows the picked item's first line before the address is written.
  written.add(suggestion.primary)
  written.add(provisional)
  emit('update:modelValue', provisional)

  if (!lookup) {
    return
  }

  let details: NkAddressDetails | null = null

  try {
    details = await lookup.resolve(suggestion.placeId, token)
  } catch {
    details = null
  }

  if (details === null) {
    return
  }

  const exact = (props.fill === 'street' ? details.address : details.singleLine)?.trim() ?? ''

  // The person may have typed on while the lookup answered: their text wins.
  if (exact !== '' && exact !== provisional && props.modelValue === provisional) {
    written.add(exact)
    emit('update:modelValue', exact)
  }

  emit('pick', details)
}

/** The combobox gives the typed text as a string, and a picked suggestion as the item itself. */
const onModel = (value: unknown): void => {
  if (value !== null && typeof value === 'object') {
    void pick(value as NkAddressSuggestion)

    return
  }

  emit('update:modelValue', typeof value === 'string' ? value : null)
}

const onFocused = (value: boolean): void => {
  focused.value = value

  if (!value) {
    clearTimer()
  }
}

/** An empty string is an empty value: to the combobox it is `null`, so the label rests in the field. */
const fieldValue = computed(() => (props.modelValue === '' ? null : props.modelValue))

const showNoMatches = computed(() => Boolean(props.labels?.noMatches) && answeredEmpty.value)
const listProps = computed(() => (props.labels?.suggestions ? { 'aria-label': props.labels.suggestions } : undefined))

onBeforeUnmount(clearTimer)
</script>

<template>
  <v-combobox
    v-model:menu="menu"
    autocomplete="suppress"
    :hide-no-data="!showNoMatches"
    :items="items"
    :label="label"
    :list-props="listProps as never"
    :model-value="fieldValue"
    :name="name"
    :no-data-text="labels?.noMatches"
    no-filter
    @update:focused="onFocused"
    @update:model-value="onModel"
    @update:search="onSearch"
  >
    <template #item="{ props: itemProps, item }">
      <v-list-item v-bind="itemProps" class="nk-address-field__item" :subtitle="(item as NkAddressSuggestion).secondary ?? undefined" />
    </template>
    <template v-if="attribution" #append-item>
      <div class="nk-address-field__attribution" translate="no">{{ attribution }}</div>
    </template>
  </v-combobox>
</template>

<style scoped>
/* The provider's name under the suggestions: shown as it is, quiet, never a list item. */
.nk-address-field__attribution {
  color: var(--nk-text-secondary);
  font-size: 0.72rem;
  padding: calc(var(--nk-space-unit) * 0.75) calc(var(--nk-space-unit) * 2) calc(var(--nk-space-unit) * 0.5);
  text-align: end;
}
</style>
