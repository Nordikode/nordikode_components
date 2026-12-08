<script setup lang="ts">
import { computed } from 'vue'
import { layerCounts, layerTone, layersUsed } from './floorPlanLayers'
import { floorPlanLayerTexts } from './floorPlanLayerTexts'
import type { FloorPlanDocument } from './model'
import { fillFloorPlanText } from './textFiles'

/**
 * The legend of the trades' layers in a drawing (SIGN-2034): one entry per
 * layer the plan uses — its colour and the trade's name. With `toggle` each
 * entry is a button that hides or shows the layer (`update:hidden`), for a
 * page where the person reads the drawing; without it the legend is text.
 * A legend that hides and shows says so (SIGN-2083): it is headed «Layers»,
 * every entry carries an eye — open or crossed — and a hidden layer's name
 * is struck through. Without them it read as a key to the colours, and
 * nobody found that the layers could be switched off where the sketch is
 * only looked at.
 * A plan without layers has no legend at all.
 *
 * The names of the trades are the platform's: the app passes them in
 * (`names`, trade key → name in the user's language). A trade the app has
 * no name for is shown by its key, never guessed.
 *
 * `dense` (SIGN-2075) is the legend where it lies over the drawing, on a chip
 * the page draws: smaller letters, tighter rows and lower buttons (still 24
 * px to press), so it covers as little of the drawing as it can. The legend
 * has no background of its own — the page that lays it over something gives
 * it one.
 */
const props = withDefaults(
  defineProps<{
    plan: FloorPlanDocument
    locale: string
    names?: Readonly<Record<string, string>>
    hidden?: readonly string[]
    toggle?: boolean
    /** Tighter, for a legend laid over the drawing (SIGN-2075). Off by default. */
    dense?: boolean
  }>(),
  { names: () => ({}), hidden: () => [], toggle: false, dense: false },
)

const emit = defineEmits<{ 'update:hidden': [hidden: string[]] }>()

const text = computed(() => floorPlanLayerTexts(props.locale))

const entries = computed(() => {
  const counts = layerCounts(props.plan)

  return layersUsed(props.plan).map((key) => ({ key, name: props.names[key] ?? key, tone: layerTone(key), count: counts[key] ?? 0, hidden: props.hidden.includes(key) }))
})

const flip = (key: string): void => {
  emit('update:hidden', props.hidden.includes(key) ? props.hidden.filter((layer) => layer !== key) : [...props.hidden, key])
}
</script>

<template>
  <ul v-if="entries.length > 0" :aria-label="text.legend" class="layer-legend" :class="{ 'layer-legend--dense': dense, 'layer-legend--toggle': toggle }" data-testid="floor-plan-layer-legend">
    <li v-if="toggle" aria-hidden="true" class="layer-legend__title">{{ text.panel.title }}</li>
    <li v-for="entry in entries" :key="entry.key" class="layer-legend__entry" :class="{ 'layer-legend__entry--hidden': entry.hidden }">
      <button
        v-if="toggle"
        :aria-label="fillFloorPlanText(entry.hidden ? text.panel.show : text.panel.hide, { layer: entry.name })"
        :aria-pressed="!entry.hidden"
        class="layer-legend__button"
        :data-testid="`floor-plan-layer-legend-${entry.key}`"
        type="button"
        @click="flip(entry.key)"
      >
        <span aria-hidden="true" class="layer-legend__swatch" :style="{ background: entry.tone }" />
        <span class="layer-legend__name">{{ entry.name }}</span>
        <span class="layer-legend__count">{{ entry.count }}</span>
        <v-icon aria-hidden="true" class="layer-legend__eye" :icon="entry.hidden ? 'mdi-eye-off-outline' : 'mdi-eye-outline'" size="x-small" />
      </button>
      <template v-else>
        <span aria-hidden="true" class="layer-legend__swatch" :style="{ background: entry.tone }" />
        <span>{{ entry.name }}</span>
        <span class="layer-legend__count">{{ entry.count }}</span>
      </template>
    </li>
  </ul>
</template>

<style scoped>
.layer-legend {
  display: flex;
  flex-wrap: wrap;
  font-size: 0.85rem;
  gap: calc(var(--nk-space-unit) / 2) calc(var(--nk-space-unit) * 2);
  list-style: none;
  margin: 0;
  padding: 0;
}

.layer-legend__entry,
.layer-legend__button {
  align-items: center;
  display: inline-flex;
  gap: var(--nk-space-unit);
}

.layer-legend__button {
  background: none;
  border: 0;
  border-radius: var(--nk-radius-sm);
  color: inherit;
  cursor: pointer;
  font: inherit;
  min-height: calc(var(--nk-space-unit) * 4);
  padding: 0 calc(var(--nk-space-unit) / 2);
}

.layer-legend__button:focus-visible {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: 1px;
}

.layer-legend__entry--hidden {
  opacity: 0.55;
}

.layer-legend__entry--hidden .layer-legend__name {
  text-decoration: line-through;
}

.layer-legend__title {
  align-items: center;
  color: var(--nk-text-secondary);
  display: inline-flex;
  font-weight: 600;
}

.layer-legend__eye {
  color: var(--nk-text-secondary);
}

/* A legend that hides and shows: each entry is plainly a button. */
.layer-legend--toggle .layer-legend__button {
  border: 1px solid var(--nk-surface-border);
  padding: 0 var(--nk-space-unit);
}

.layer-legend--toggle .layer-legend__button:hover {
  border-color: rgb(var(--v-theme-primary));
}

.layer-legend__swatch {
  border-radius: 50%;
  flex: 0 0 auto;
  height: calc(var(--nk-space-unit) * 1.5);
  width: calc(var(--nk-space-unit) * 1.5);
}

.layer-legend__count {
  color: var(--nk-text-secondary);
  font-variant-numeric: tabular-nums;
}

/* Laid over the drawing (SIGN-2075): as little of it covered as can be. */
.layer-legend--dense {
  font-size: 0.8rem;
  gap: 0 var(--nk-space-unit);
}

.layer-legend--dense .layer-legend__entry,
.layer-legend--dense .layer-legend__button {
  gap: calc(var(--nk-space-unit) / 2);
}

.layer-legend--dense .layer-legend__button {
  min-height: calc(var(--nk-space-unit) * 3);
}
</style>
