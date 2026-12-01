<script setup lang="ts" generic="P extends FloorPlanDocument">
import { computed, ref, watch } from 'vue'
import type { FloorPlanDocument } from './model'
import type { FloorPlanEditor, FloorPlanLayerTool } from './useFloorPlanEditor'
import { FLOOR_PLAN_LAYER_KINDS, LAYER_LIST_OF, layerCounts, layerOfType, layerTone, layerTypes, layersUsed, RUN_PATH_RANGE, ZONE_OUTLINE_RANGE, type FloorPlanLayerKind } from './floorPlanLayers'
import { layerName, type FloorPlanLayerChoices } from './floorPlanLayerOptions'
import { floorPlanLayerTexts } from './floorPlanLayerTexts'
import { fillFloorPlanText } from './textFiles'

/**
 * The layer panel of the room editor (SIGN-2034): one row per trade — show
 * or hide what it has drawn, and pick the layer to draw in — and, for the
 * layer that is picked, the three things that can be drawn: a point, a run
 * and a zone. Picking one turns the drawing into drawing mode
 * (`editor.tool`); the presses are made in the drawing itself.
 */
const props = defineProps<{
  editor: FloorPlanEditor<P>
  locale: string
  choices: FloorPlanLayerChoices
}>()

const text = computed(() => floorPlanLayerTexts(props.locale))
const editor = props.editor
const plan = editor.plan

const counts = computed(() => (plan.value === null ? {} : layerCounts(plan.value)))

/** The rows: the company's trades, then every other layer the plan uses or the person draws in. */
const rows = computed(() => {
  const shown = props.choices.layers.map((option) => option.key)
  const extra = [...(plan.value === null ? [] : layersUsed(plan.value)), ...(editor.activeLayer.value === null ? [] : [editor.activeLayer.value])].filter(
    (key, index, all) => !shown.includes(key) && all.indexOf(key) === index,
  )

  return [...shown, ...extra].map((key) => ({
    key,
    name: layerName(props.choices, key),
    tone: layerTone(key),
    count: counts.value[key] ?? 0,
    hidden: editor.hiddenLayers.value.includes(key),
    active: editor.activeLayer.value === key,
  }))
})

const moreChoices = computed(() => props.choices.more.filter((option) => !rows.value.some((row) => row.key === option.key)))

const pickLayer = (key: string): void => {
  editor.activeLayer.value = key
  editor.hiddenLayers.value = editor.hiddenLayers.value.filter((hidden) => hidden !== key)

  // What is being drawn moves to the new layer with the person.
  if (editor.tool.value !== null) {
    start(editor.tool.value.kind)
  }
}

/* ---------- what is drawn ---------- */

const CUSTOM = ''

const kind = computed<FloorPlanLayerKind | null>(() => editor.tool.value?.kind ?? null)
const typeOf = ref<Record<FloorPlanLayerKind, string>>({ point: CUSTOM, run: CUSTOM, zone: CUSTOM })
const label = ref('')

type Where = 'partOfFloor' | 'wholeFloor' | 'onWall' | 'partOfCeiling' | 'wholeCeiling'
const where = ref<Where>('partOfFloor')

/** The types of a kind: the picked layer's own first, then the others, then «Own …». */
const typeChoices = (target: FloorPlanLayerKind) => {
  const list = LAYER_LIST_OF[target]
  const layer = editor.activeLayer.value
  const named = layerTypes(list).map((type) => ({ value: type, title: text.value[list][type] ?? type, own: layerOfType(list, type) === layer }))
  const byName = (left: { title: string }, right: { title: string }): number => left.title.localeCompare(right.title, props.locale)

  return [...named.filter((entry) => entry.own).sort(byName), ...named.filter((entry) => !entry.own).sort(byName), { value: CUSTOM, title: text.value.custom[target], own: false }]
}

const types = computed(() => (kind.value === null ? [] : typeChoices(kind.value)))

/** The type a kind starts with in a layer: the layer's first own type, or «Own …» when it has none. */
const firstType = (target: FloorPlanLayerKind): string => typeChoices(target).find((entry) => entry.own)?.value ?? CUSTOM

// A new layer has its own types: what was picked in another layer is not carried over.
watch(
  () => editor.activeLayer.value,
  () => {
    typeOf.value = { point: firstType('point'), run: firstType('run'), zone: firstType('zone') }
  },
  { immediate: true },
)

const tool = (target: FloorPlanLayerKind): Omit<FloorPlanLayerTool, 'path'> | null => {
  const layer = editor.activeLayer.value
  const type = typeOf.value[target]

  if (layer === null) {
    return null
  }

  return {
    kind: target,
    layer,
    type: type === CUSTOM ? null : type,
    label: type === CUSTOM ? label.value : null,
    ...(target === 'zone' ? { surface: where.value === 'onWall' ? ('wall' as const) : where.value === 'partOfCeiling' ? ('ceiling' as const) : ('floor' as const) } : {}),
  }
}

/** Without a type an element needs a text before it can be drawn. */
const ready = (target: FloorPlanLayerKind): boolean => typeOf.value[target] !== CUSTOM || label.value.trim() !== ''

const start = (target: FloorPlanLayerKind): void => {
  const next = tool(target)

  if (next !== null) {
    editor.startTool(next)
  }
}

const toggleKind = (target: FloorPlanLayerKind | null | undefined): void => {
  if (target === null || target === undefined || kind.value === target) {
    editor.stopTool()
  } else {
    start(target)
  }
}

// The type, the text and the surface are part of what is drawn: a change starts the element over.
watch([typeOf, label, where], () => {
  if (kind.value !== null) {
    start(kind.value)
  }
}, { deep: true })

const whole = computed(() => where.value === 'wholeFloor' || where.value === 'wholeCeiling')
const wholeRoomId = computed(() => editor.selectedRoom.value?.id ?? (plan.value?.rooms.length === 1 ? plan.value.rooms[0].id : null))

const addWhole = (): void => {
  const next = tool('zone')

  if (next !== null && wholeRoomId.value !== null && ready('zone')) {
    editor.addZoneOnWholeSurface(wholeRoomId.value, { layer: next.layer, type: next.type, label: next.label }, where.value === 'wholeCeiling' ? 'ceiling' : 'floor')
  }
}

const canFinish = computed(() => {
  const current = editor.tool.value

  return current !== null && current.kind !== 'point' && current.surface !== 'wall' && current.path.length >= (current.kind === 'run' ? RUN_PATH_RANGE.min : ZONE_OUTLINE_RANGE.min)
})

const wheres = computed(() =>
  (['partOfFloor', 'wholeFloor', 'onWall', 'partOfCeiling', 'wholeCeiling'] as const).map((value) => ({ value, title: text.value.tools[value] })),
)
</script>

<template>
  <section :aria-label="text.panel.title" class="layer-panel" data-testid="floor-plan-layers">
    <h3 class="layer-panel__title">{{ text.panel.title }}</h3>

    <ul class="layer-panel__list">
      <li v-for="row in rows" :key="row.key" class="layer-row" :class="{ 'layer-row--active': row.active, 'layer-row--hidden': row.hidden }">
        <button
          :aria-label="fillFloorPlanText(text.panel.drawIn, { layer: row.name })"
          :aria-pressed="row.active"
          class="layer-row__pick"
          :data-testid="`floor-plan-layer-${row.key}`"
          type="button"
          @click="pickLayer(row.key)"
        >
          <span aria-hidden="true" class="layer-row__swatch" :style="{ background: row.tone }" />
          <span class="layer-row__name">{{ row.name }}</span>
          <span v-if="row.count > 0" class="layer-row__count" :title="fillFloorPlanText(text.panel.count, { count: row.count })">{{ row.count }}</span>
        </button>
        <v-btn
          :aria-label="fillFloorPlanText(row.hidden ? text.panel.show : text.panel.hide, { layer: row.name })"
          :aria-pressed="!row.hidden"
          :data-testid="`floor-plan-layer-toggle-${row.key}`"
          density="comfortable"
          :icon="row.hidden ? 'mdi-eye-off-outline' : 'mdi-eye-outline'"
          size="small"
          variant="text"
          @click="editor.toggleLayer(row.key)"
        />
      </li>
    </ul>

    <v-menu v-if="moreChoices.length > 0">
      <template #activator="{ props: activator }">
        <v-btn v-bind="activator" append-icon="mdi-menu-down" data-testid="floor-plan-layers-more" size="small" variant="text">{{ text.panel.more }}</v-btn>
      </template>
      <v-list class="layer-panel__more" density="compact">
        <v-list-item v-for="option in moreChoices" :key="option.key" :data-testid="`floor-plan-layer-more-${option.key}`" :title="option.name" @click="pickLayer(option.key)" />
      </v-list>
    </v-menu>

    <p v-if="editor.activeLayer.value === null" class="layer-panel__hint">{{ text.panel.empty }}</p>

    <div v-else class="layer-tools" data-testid="floor-plan-layer-tools">
      <span class="layer-tools__label">{{ text.tools.title }}</span>
      <v-btn-toggle
        :aria-label="text.tools.title"
        color="primary"
        density="compact"
        divided
        :model-value="kind"
        variant="outlined"
        @update:model-value="toggleKind"
      >
        <v-btn v-for="target in FLOOR_PLAN_LAYER_KINDS" :key="target" :data-testid="`floor-plan-layer-tool-${target}`" size="small" :value="target">
          {{ text.tools[target] }}
        </v-btn>
      </v-btn-toggle>

      <template v-if="kind !== null">
        <v-select v-model="typeOf[kind]" data-testid="floor-plan-layer-type" density="compact" hide-details :items="types" :label="text.tools.type" />
        <v-text-field
          v-if="typeOf[kind] === CUSTOM"
          v-model="label"
          data-testid="floor-plan-layer-label"
          density="compact"
          hide-details
          :label="text.tools.label"
          maxlength="120"
        />
        <v-select v-if="kind === 'zone'" v-model="where" data-testid="floor-plan-layer-where" density="compact" hide-details :items="wheres" :label="text.tools.where" />

        <p aria-live="polite" class="layer-panel__hint" data-testid="floor-plan-layer-hint">
          <template v-if="!ready(kind)">{{ text.tools.label }}</template>
          <template v-else-if="kind === 'zone' && whole">{{ text.tools[where] }}</template>
          <template v-else-if="kind === 'zone' && where === 'onWall'">{{ text.hints.wall }}</template>
          <template v-else>{{ text.hints[kind] }}</template>
        </p>

        <div class="layer-tools__actions">
          <v-btn
            v-if="kind === 'zone' && whole"
            color="primary"
            data-testid="floor-plan-layer-whole"
            :disabled="wholeRoomId === null || !ready('zone')"
            size="small"
            variant="flat"
            @click="addWhole"
          >
            {{ text.tools.done }}
          </v-btn>
          <v-btn v-else-if="kind !== 'point'" color="primary" data-testid="floor-plan-layer-done" :disabled="!canFinish" size="small" variant="flat" @click="editor.finishTool()">
            {{ text.tools.done }}
          </v-btn>
          <v-btn data-testid="floor-plan-layer-stop" size="small" variant="text" @click="editor.stopTool()">{{ text.tools.stop }}</v-btn>
        </div>
      </template>
    </div>
  </section>
</template>

<style scoped>
.layer-panel {
  display: flex;
  flex-direction: column;
  gap: var(--nk-space-unit);
  min-width: 0;
}

.layer-panel__title {
  font-size: 0.95rem;
  font-weight: 600;
  margin: 0;
}

.layer-panel__list {
  display: flex;
  flex-direction: column;
  gap: calc(var(--nk-space-unit) / 2);
  list-style: none;
  margin: 0;
  padding: 0;
}

.layer-panel__more {
  max-height: 50vh;
}

.layer-panel__hint {
  color: var(--nk-text-secondary);
  font-size: 0.8rem;
  margin: 0;
}

.layer-row {
  align-items: center;
  border: 1px solid transparent;
  border-radius: var(--nk-radius-sm);
  display: flex;
  gap: calc(var(--nk-space-unit) / 2);
}

.layer-row--active {
  background: color-mix(in srgb, rgb(var(--v-theme-primary)) 9%, transparent);
  border-color: rgb(var(--v-theme-primary));
}

.layer-row--hidden .layer-row__name,
.layer-row--hidden .layer-row__swatch {
  opacity: 0.45;
}

.layer-row__pick {
  align-items: center;
  background: none;
  border: 0;
  color: inherit;
  cursor: pointer;
  display: flex;
  flex: 1 1 auto;
  font: inherit;
  gap: var(--nk-space-unit);
  min-height: calc(var(--nk-space-unit) * 5);
  min-width: 0;
  padding: 0 var(--nk-space-unit);
  text-align: start;
}

.layer-row__pick:focus-visible {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: 1px;
}

.layer-row__swatch {
  border-radius: 50%;
  flex: 0 0 auto;
  height: calc(var(--nk-space-unit) * 1.5);
  width: calc(var(--nk-space-unit) * 1.5);
}

.layer-row__name {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.layer-row__count {
  color: var(--nk-text-secondary);
  font-size: 0.8rem;
  font-variant-numeric: tabular-nums;
}

.layer-tools {
  border-top: 1px solid var(--nk-surface-border);
  display: flex;
  flex-direction: column;
  gap: var(--nk-space-unit);
  padding-top: var(--nk-space-unit);
}

.layer-tools__label {
  color: var(--nk-text-secondary);
  font-size: 0.8rem;
}

.layer-tools__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--nk-space-unit);
}
</style>
