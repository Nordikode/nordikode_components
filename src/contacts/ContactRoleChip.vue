<script setup lang="ts">
/**
 * The role chip for contacts (SIGN-783): one muted tone per role from the
 * theme — customer is the info tint (tar grey), subcontractor is muted
 * (mauve), supplier is the in-flight tint (copper). None of them is an
 * action; the role is a category, not a status. Can be switched on and off
 * where the owner allows it (`toggleable`).
 */
import { contactRoleChipClass, contactRoleLabel, type ContactRole } from './contacts'

const props = defineProps<{
  role: ContactRole
  /** The role is on — off gives an empty, framed chip that can be switched on. */
  active?: boolean
  /** A clickable on/off chip (the form); else display only (the list). */
  toggleable?: boolean
  size?: 'x-small' | 'small'
  disabled?: boolean
  /** The user's language. */
  locale?: string | null
}>()

const emit = defineEmits<{
  toggle: [role: ContactRole]
}>()

const onClick = (): void => {
  if (props.toggleable && !props.disabled) {
    emit('toggle', props.role)
  }
}
</script>

<template>
  <v-chip
    :aria-pressed="toggleable ? (active !== false) : undefined"
    class="contact-role-chip"
    :class="[
      contactRoleChipClass(role),
      { 'contact-role-chip--active': active !== false, 'contact-role-chip--toggle': toggleable },
    ]"
    :disabled="disabled"
    :prepend-icon="toggleable ? (active !== false ? 'mdi-check' : 'mdi-plus') : undefined"
    :role="toggleable ? 'button' : undefined"
    :size="size ?? 'x-small'"
    :variant="active !== false ? 'flat' : 'outlined'"
    @click="onClick"
  >
    {{ contactRoleLabel(role, locale) }}
  </v-chip>
</template>

<style scoped>
.contact-role-chip {
  font-size: 0.62rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.contact-role-chip.v-chip--size-small {
  font-size: 0.7rem;
}

.contact-role-chip--toggle {
  cursor: pointer;
}

/* Customer: the info tint (tar grey) */
.contact-role-chip--customer.contact-role-chip--active.v-chip {
  background: var(--nk-info-soft);
  color: var(--nk-on-info-soft);
}

/* Subcontractor: muted (mauve) — the category tone */
.contact-role-chip--subcontractor.contact-role-chip--active.v-chip {
  background: var(--nk-muted-soft);
  color: var(--nk-on-muted-soft);
}

/* Supplier: the in-flight tint (copper) */
.contact-role-chip--vendor.contact-role-chip--active.v-chip {
  background: var(--nk-inflight-soft);
  color: var(--nk-on-inflight-soft);
}

.contact-role-chip--active.v-chip :deep(.v-chip__underlay) {
  display: none;
}

/* Off: framed, muted text — the same hairline as other cards. */
.contact-role-chip.v-chip--variant-outlined {
  border-color: var(--nk-surface-border);
  color: var(--nk-text-secondary);
}

.contact-role-chip:focus-visible {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: 1px;
}
</style>
