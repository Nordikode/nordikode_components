<script setup lang="ts" generic="P extends FloorPlanDocument">
import { computed, inject } from 'vue'
import MeasurementField from './MeasurementField.vue'
import type { FloorPlanDocument, FloorPlanRoom } from './model'
import type { FloorPlanSelection } from './floorPlanEditing'
import type { FloorPlanEditor } from './useFloorPlanEditor'
import {
  FLOOR_PLAN_LAYER_MOUNTS,
  findLayerElement,
  LAYER_LIST_OF,
  layerPointType,
  layerTypes,
  toFloorPlanLayerMount,
  type FloorPlanLayerMount,
  type FloorPlanLayerPoint,
  type FloorPlanLayerRun,
  type FloorPlanLayerZone,
} from './floorPlanLayers'
import { FLOOR_PLAN_LAYER_CHOICES, layerName } from './floorPlanLayerOptions'
import { floorPlanLayerTexts } from './floorPlanLayerTexts'
import { formatArea, formatLength } from './measurements'

/**
 * The fields for a selected point, run or zone of a layer (SIGN-2034): the
 * layer it belongs to, what it is, the text the person wrote, where it sits
 * and how high — and its length or area, which follow the geometry.
 */
const props = defineProps<{
  editor: FloorPlanEditor<P>
  locale: string
  room: FloorPlanRoom
  selection: Extract<FloorPlanSelection, { elementId: string }>
}>()

const text = computed(() => floorPlanLayerTexts(props.locale))
const choices = inject(FLOOR_PLAN_LAYER_CHOICES, null)

const kind = computed(() => props.selection.kind)
const element = computed(() => findLayerElement(props.room, props.selection.kind, props.selection.elementId))
const point = computed(() => (kind.value === 'point' ? (element.value as FloorPlanLayerPoint | null) : null))
const run = computed(() => (kind.value === 'run' ? (element.value as FloorPlanLayerRun | null) : null))
const zone = computed(() => (kind.value === 'zone' ? (element.value as FloorPlanLayerZone | null) : null))

const NONE = ''

const change = props.editor.updateLayerElement

/** The layers to choose from: the app's, and the element's own when the app does not list it. */
const layers = computed(() => {
  const listed = [...(choices?.value?.layers ?? []), ...(choices?.value?.more ?? [])].map((option) => ({ value: option.key, title: option.name }))
  const own = element.value?.layer

  return own === undefined || listed.some((option) => option.value === own) ? listed : [{ value: own, title: layerName(choices?.value ?? null, own) }, ...listed]
})

const types = computed(() => {
  const list = LAYER_LIST_OF[kind.value]

  return [
    ...layerTypes(list)
      .map((type) => ({ value: type, title: text.value[list][type] ?? type }))
      .sort((left, right) => left.title.localeCompare(right.title, props.locale)),
    { value: NONE, title: text.value.fields.noType },
  ]
})

/** Where a point can sit: what its type allows; a point without a known type can sit anywhere. */
const pointMounts = computed(() =>
  (layerPointType(point.value?.type)?.mounts ?? FLOOR_PLAN_LAYER_MOUNTS)
    .map((mount) => toFloorPlanLayerMount(mount))
    .filter((mount): mount is FloorPlanLayerMount => mount !== null)
    .map((mount) => ({ value: mount, title: text.value.mounts[mount] })),
)

const runMounts = computed(() => [{ value: NONE, title: text.value.fields.notStated }, ...FLOOR_PLAN_LAYER_MOUNTS.map((mount) => ({ value: mount as string, title: text.value.mounts[mount] }))])

/** A type can only be taken away from an element that has a text. */
const setType = (type: string): void => {
  change(props.selection, { type: type === NONE ? null : type })
}
</script>

<template>
  <div v-if="element" class="inspector-fields" :data-inspector="kind">
    <v-select
      v-if="layers.length > 0"
      data-testid="layer-element-layer"
      density="compact"
      hide-details
      :items="layers"
      :label="text.fields.layer"
      :model-value="element.layer"
      @update:model-value="change(selection, { layer: $event })"
    />
    <v-select data-testid="layer-element-type" density="compact" hide-details :items="types" :label="text.fields.type" :model-value="element.type ?? NONE" @update:model-value="setType" />
    <v-text-field
      data-testid="layer-element-label"
      density="compact"
      hide-details
      :label="text.fields.label"
      maxlength="120"
      :model-value="element.label ?? ''"
      @change="change(selection, { label: ($event.target as HTMLInputElement).value })"
    />

    <template v-if="point">
      <v-select
        data-testid="layer-element-mount"
        density="compact"
        hide-details
        :items="pointMounts"
        :label="text.fields.mount"
        :model-value="toFloorPlanLayerMount(point.mount)"
        @update:model-value="change(selection, { mount: $event })"
      />
      <MeasurementField data-testid="layer-element-height" :label="text.fields.height" :locale="locale" :model-value="point.height" nullable @update:model-value="change(selection, { height: $event })" />
    </template>

    <template v-else-if="run">
      <v-select
        data-testid="layer-element-mount"
        density="compact"
        hide-details
        :items="runMounts"
        :label="text.fields.mount"
        :model-value="toFloorPlanLayerMount(run.mount) ?? NONE"
        @update:model-value="change(selection, { mount: $event === NONE ? null : toFloorPlanLayerMount($event) })"
      />
      <MeasurementField data-testid="layer-element-height" :label="text.fields.height" :locale="locale" :model-value="run.height" nullable @update:model-value="change(selection, { height: $event })" />
      <p class="inspector-hint" data-testid="layer-element-length">{{ text.fields.length }}: {{ formatLength(run.length, locale) }}</p>
    </template>

    <template v-else-if="zone">
      <template v-if="zone.surface === 'wall'">
        <MeasurementField
          data-testid="layer-element-bottom"
          :label="text.fields.bottom"
          :locale="locale"
          :model-value="zone.bottom"
          @update:model-value="$event !== null && change(selection, { bottom: $event })"
        />
        <MeasurementField data-testid="layer-element-top" :label="text.fields.top" :locale="locale" :model-value="zone.top" @update:model-value="$event !== null && change(selection, { top: $event })" />
      </template>
      <p class="inspector-hint" data-testid="layer-element-area">{{ text.fields.area }}: {{ formatArea(zone.area, locale) }}</p>
    </template>

    <div class="inspector-actions">
      <v-btn data-testid="layer-element-delete" prepend-icon="mdi-trash-can-outline" size="small" variant="tonal" @click="editor.remove(selection)">
        {{ text.fields.delete }}
      </v-btn>
    </div>
  </div>
</template>

<style scoped>
.inspector-fields {
  display: flex;
  flex-direction: column;
  gap: calc(var(--nk-space-unit) * 1.5);
}

.inspector-hint {
  color: var(--nk-text-secondary);
  font-size: 0.85rem;
  margin: 0;
}

.inspector-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--nk-space-unit);
}
</style>
