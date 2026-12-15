<script setup lang="ts">
import { computed } from 'vue'
import type { NkSortMenuOption } from '../types/NkSortMenu'

/**
 * NkSortMenu (SIGN-2233): sorteringsknappen i listene — et lite ikon i dempet
 * farge med valgt rekkefølge i verktøytipset, som åpner en meny med hake ved
 * det som er valgt. Samme knapp i prosjektlisten (`ProjectListPane`) og i
 * appenes egne lister, så ingen app har sin egen kopi.
 *
 * Appen eier valgene og tekstene: `options`, knappens navn med valgt
 * rekkefølge i (`label`, f.eks. «Sorter prosjekter · Sist aktivitet øverst»)
 * og menyens navn (`menuLabel`). Uten et gyldig valg gjelder det første.
 */
const props = withDefaults(
  defineProps<{
    /** v-model: verdien til valgt rekkefølge. */
    modelValue?: string
    options: readonly NkSortMenuOption[]
    /** Knappens tilgjengelige navn, med valgt rekkefølge i. */
    label: string
    /** Menyens tilgjengelige navn. */
    menuLabel: string
    /** Knappen får `data-testid`, hvert valg `<testId>-<value>`. */
    testId?: string
  }>(),
  { modelValue: undefined, testId: 'nk-sort-menu' },
)

const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const active = computed(() => props.options.find((option) => option.value === props.modelValue) ?? props.options[0])
</script>

<template>
  <v-menu location="bottom end">
    <template #activator="{ props: menuProps }">
      <v-btn v-bind="menuProps" :aria-label="label" class="nk-sort-menu__btn" :data-testid="testId" icon size="small" variant="text">
        <v-icon icon="mdi-sort-variant" />
        <v-tooltip activator="parent" location="bottom">{{ active?.title }}</v-tooltip>
      </v-btn>
    </template>
    <v-list :aria-label="menuLabel" density="comfortable">
      <v-list-item
        v-for="option in options"
        :key="option.value"
        :active="option.value === active?.value"
        :aria-selected="option.value === active?.value"
        :data-testid="`${testId}-${option.value}`"
        role="option"
        :subtitle="option.subtitle"
        :title="option.title"
        @click="emit('update:modelValue', option.value)"
      >
        <template #append>
          <v-icon v-if="option.value === active?.value" icon="mdi-check" size="18" />
        </template>
      </v-list-item>
    </v-list>
  </v-menu>
</template>

<style scoped>
.nk-sort-menu__btn {
  color: var(--nk-text-secondary);
  flex-shrink: 0;
}
</style>
