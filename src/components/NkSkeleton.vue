<script setup lang="ts">
import { computed } from 'vue'

/**
 * Delt skeleton (SIGN-2085): formen på innholdet mens det hentes. Regelen den
 * hører til: «ukjent er aldri det samme som tom» — en flate viser aldri
 * tom-tekst, «opprett»-knapp, lås eller standardverdi før svaret er kommet.
 *
 * To former:
 * - `type` satt: Vuetifys `v-skeleton-loader` med den typen (`list-item-two-line`,
 *   `table-row@4`, `card`, `paragraph` …) — for lister, tabeller og kort.
 * - uten `type`: én strek i tekstlinjen, med `width` (og eventuelt `height`) —
 *   for et tall, en etikett, en brikke eller en knapp som kommer.
 *
 * `label` er teksten skjermlesere får («Laster …») og kommer fra appens i18n.
 * Står flere skeletons i samme blokk, får bare den ytterste `label`; resten
 * er pynt (`label` utelatt gir `aria-hidden`).
 */
interface Props {
  type?: string
  label?: string
  width?: string
  height?: string
}

const props = withDefaults(defineProps<Props>(), {
  type: '',
  label: '',
  width: '',
  height: '',
})

const announced = computed(() => props.label !== '')
const barStyle = computed(() => ({
  ...(props.width !== '' ? { width: props.width } : {}),
  ...(props.height !== '' ? { height: props.height } : {}),
}))
</script>

<template>
  <component
    :is="props.type === '' ? 'span' : 'div'"
    :aria-busy="announced ? 'true' : undefined"
    :aria-hidden="announced ? undefined : 'true'"
    :aria-label="announced ? props.label : undefined"
    class="nk-skeleton"
    :class="props.type === '' ? 'nk-skeleton--bar' : 'nk-skeleton--block'"
    :role="announced ? 'status' : undefined"
    :style="props.type === '' ? barStyle : undefined"
  >
    <v-skeleton-loader v-if="props.type !== ''" aria-hidden="true" class="nk-skeleton__bones" :type="props.type" />
  </component>
</template>

<style scoped>
.nk-skeleton--block {
  display: block;
  min-width: 0;
}

/* Flaten bak beina er den skeletonet står på — aldri et eget kort. */
.nk-skeleton__bones {
  background: transparent;
}

/* Streken følger tekstfargen der den står, så den holder i lys og mørk modus
   og på løftede paneler uten egne fargeverdier. */
.nk-skeleton--bar {
  animation: nk-skeleton-pulse 1.4s ease-in-out infinite;
  background: currentcolor;
  border-radius: var(--nk-radius-sm);
  display: inline-block;
  height: 0.9em;
  max-width: 100%;
  opacity: 0.12;
  vertical-align: middle;
  width: calc(var(--nk-space-unit) * 10);
}

@keyframes nk-skeleton-pulse {
  50% {
    opacity: 0.06;
  }
}

@media (prefers-reduced-motion: reduce) {
  .nk-skeleton--bar {
    animation: none;
  }

  .nk-skeleton__bones :deep(.v-skeleton-loader__bone::after) {
    animation: none;
  }
}
</style>
