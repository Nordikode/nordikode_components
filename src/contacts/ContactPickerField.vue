<script setup lang="ts">
/**
 * The contact field (SIGN-784, SIGN-1913; the field moved from Sign in
 * SIGN-2048): the field in a form where a contact is chosen. It shows the
 * chosen contact with a short preview, and a press asks the owner to open
 * the contact picker (`open`). A short form where the person knows the name
 * uses `ContactSuggestField` instead: the field you type in (SIGN-2291).
 *
 * When the chosen contact does not have the role the context is about
 * (`preferRole`), a hint chip says «Becomes customer/…» — the register adds
 * the role when the contact is used.
 *
 * The field shows what it is handed: `contact` is the chosen contact, or null
 * while the owner fetches it. `@nordikode/app-core/contacts` has the
 * connected one (`ContactPicker`) with the picker dialog.
 */
import { computed } from 'vue'
import IdentityAvatar from '../components/IdentityAvatar.vue'
import { contactHasRole, contactPickerScope, contactRoleLabel, type Contact, type ContactRole } from './contacts'
import { contactTexts, fillContactText } from './contactTexts'

const props = withDefaults(
  defineProps<{
    /** The user's language. */
    locale?: string | null
    /** The chosen contact's id. */
    modelValue: string | null
    /** The chosen contact; null while it is fetched (the field then says «Loading…»). */
    contact?: Contact | null
    /** The role the context is about: gives the texts («Select customer»). */
    preferRole?: ContactRole | null
    /** The label over the field. With `density="compact"` it is not shown, but is the field's name. */
    label?: string | null
    hint?: string | null
    density?: 'default' | 'comfortable' | 'compact'
    clearable?: boolean
    disabled?: boolean
  }>(),
  {
    locale: null,
    contact: null,
    preferRole: null,
    label: null,
    hint: null,
    density: 'comfortable',
    clearable: true,
    disabled: false,
  },
)

const emit = defineEmits<{
  /** The person pressed the field: open the picker. */
  open: []
  /** The person removed the choice. */
  clear: []
}>()

const texts = computed(() => contactTexts(props.locale))
const scope = computed(() => contactPickerScope(props.preferRole))
const pickLabel = computed(() => texts.value.picker.titleFor[scope.value])

const subline = computed(() => {
  const contact = props.contact

  return contact ? [contact.contact_name, contact.phone_number, contact.email].filter(Boolean).join(' · ') : ''
})

/** The role that is added when the contact is used in this context. */
const becomesRole = computed<ContactRole | null>(() =>
  props.contact && props.preferRole && !contactHasRole(props.contact, props.preferRole) ? props.preferRole : null,
)

const open = (): void => {
  if (!props.disabled) {
    emit('open')
  }
}
</script>

<template>
  <div class="contact-picker" :class="`contact-picker--${density}`">
    <span v-if="label && density !== 'compact'" class="contact-picker-label">{{ label }}</span>

    <div class="contact-picker-field" :class="{ 'contact-picker-field--disabled': disabled }">
      <button
        :aria-label="label ? `${label}: ${contact?.name ?? pickLabel}` : undefined"
        class="contact-picker-trigger"
        data-testid="contact-picker-trigger"
        :disabled="disabled"
        type="button"
        @click="open"
      >
        <template v-if="modelValue">
          <v-avatar v-if="contact?.kind === 'company'" color="secondary" :size="density === 'compact' ? 24 : 30">
            <v-icon aria-hidden="true" icon="mdi-domain" :size="density === 'compact' ? 14 : 16" />
          </v-avatar>
          <IdentityAvatar
            v-else
            color="secondary"
            :image-url="null"
            :name="contact?.name ?? ''"
            :size="density === 'compact' ? 24 : 30"
          />
          <span class="contact-picker-texts">
            <span class="contact-picker-name">{{ contact?.name ?? texts.common.loading }}</span>
            <span v-if="subline && density !== 'compact'" class="contact-picker-sub">{{ subline }}</span>
          </span>
          <span class="contact-picker-change">{{ texts.picker.change }}</span>
        </template>
        <template v-else>
          <v-icon aria-hidden="true" class="contact-picker-empty-icon" icon="mdi-account-search-outline" size="18" />
          <span class="contact-picker-empty">{{ pickLabel }}</span>
        </template>
      </button>
      <v-btn
        v-if="clearable && modelValue && !disabled"
        :aria-label="texts.picker.clearFor[scope]"
        class="contact-picker-clear"
        data-testid="contact-picker-clear"
        density="comfortable"
        icon="mdi-close"
        size="small"
        variant="text"
        @click="emit('clear')"
      />
    </div>

    <!-- Hint: the contact lacks the role — it is added when the contact is used here. -->
    <div v-if="becomesRole" class="contact-picker-hint">
      <v-chip class="contact-picker-hint-chip" prepend-icon="mdi-arrow-right-thin" size="x-small" variant="tonal">
        {{ fillContactText(texts.picker.becomesRole, { role: contactRoleLabel(becomesRole, locale).toLowerCase() }) }}
      </v-chip>
    </div>

    <p v-if="hint" class="contact-picker-hint-text">{{ hint }}</p>

    <!-- The owner's picker dialog. -->
    <slot />
  </div>
</template>

<style scoped>
.contact-picker {
  display: flex;
  flex-direction: column;
  gap: calc(var(--nk-space-unit) * 0.75);
  min-width: 0;
}

.contact-picker-label {
  color: var(--nk-text-secondary);
  font-size: 0.78rem;
  font-weight: 600;
}

/* The field has the same frame and height as Vuetify's fields beside it. */
.contact-picker-field {
  align-items: center;
  background: rgb(var(--v-theme-surface));
  border: 1px solid var(--nk-surface-border);
  border-radius: var(--nk-radius-md);
  display: flex;
  min-height: 48px;
  min-width: 0;
}

.contact-picker--compact .contact-picker-field {
  min-height: 40px;
}

.contact-picker-field:hover:not(.contact-picker-field--disabled) {
  border-color: var(--nk-text-secondary);
}

.contact-picker-field--disabled {
  opacity: 0.6;
}

.contact-picker-trigger {
  align-items: center;
  align-self: stretch;
  background: none;
  border: 0;
  border-radius: var(--nk-radius-md);
  color: var(--nk-text-primary);
  cursor: pointer;
  display: flex;
  flex: 1 1 auto;
  font: inherit;
  gap: calc(var(--nk-space-unit) * 1.25);
  min-width: 0;
  padding: calc(var(--nk-space-unit) * 0.75) calc(var(--nk-space-unit) * 1.5);
  text-align: start;
}

.contact-picker-trigger:disabled {
  cursor: default;
}

.contact-picker-trigger:focus-visible {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: -2px;
}

.contact-picker-texts {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-width: 0;
}

.contact-picker-name {
  font-size: 0.9rem;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.contact-picker-sub {
  color: var(--nk-text-secondary);
  font-size: 0.76rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.contact-picker-change {
  color: rgb(var(--v-theme-primary));
  flex-shrink: 0;
  font-size: 0.82rem;
  font-weight: 600;
}

.contact-picker-empty-icon {
  color: var(--nk-text-secondary);
}

.contact-picker-empty {
  color: rgb(var(--v-theme-primary));
  font-size: 0.9rem;
  font-weight: 600;
}

.contact-picker-clear {
  color: var(--nk-text-secondary);
  flex-shrink: 0;
  margin-inline-end: calc(var(--nk-space-unit) * 0.5);
}

.contact-picker-hint {
  display: flex;
}

.contact-picker-hint-text {
  color: var(--nk-text-secondary);
  font-size: 0.76rem;
  margin: 0;
}
</style>
