<script setup lang="ts" generic="P extends FloorPlanDocument">
import { computed, ref, watch } from 'vue'
import type { FloorPlanDocument } from './model'
import type { FloorPlanEditor, FloorPlanLayerTool } from './useFloorPlanEditor'
import {
  FLOOR_PLAN_LAYER_KINDS,
  LAYER_LIST_OF,
  layerCounts,
  layerOfType,
  layerTone,
  layerTypes,
  layersUsed,
  pointGlyph,
  RUN_PATH_RANGE,
  runStyle,
  ZONE_OUTLINE_RANGE,
  type FloorPlanLayerKind,
  type LayerGlyphShape,
  type RunStyle,
} from './floorPlanLayers'
import { writeLayerDrag } from './floorPlanLayerDrag'
import { layerName, type FloorPlanLayerChoices } from './floorPlanLayerOptions'
import { floorPlanLayerTexts } from './floorPlanLayerTexts'
import { fillFloorPlanText } from './textFiles'

/**
 * The layer panel of the room editor (SIGN-2034): one row per trade — show
 * or hide what it has drawn, and pick the layer to draw in — and, for the
 * layer that is picked, a palette of what can be drawn in it (SIGN-2079):
 * its points, its runs and its surfaces, each as the symbol the drawing
 * uses, with its name.
 *
 * A point is dragged from the palette and dropped where it sits — in the 2D
 * drawing or on a wall in the 3D view (`floorPlanLayerDrag`). A press on a
 * tile does the same in two presses, for a finger and for the keyboard: it
 * turns the drawing into drawing mode (`editor.tool`), and the next press in
 * the drawing places it. A run and a surface have a stretch or a shape, so
 * they are always drawn that way.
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

/** The colour of the layer that is drawn in: the symbols in the palette have it, as in the drawing. */
const activeTone = computed(() => (editor.activeLayer.value === null ? 'currentColor' : layerTone(editor.activeLayer.value)))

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

/** The other layers' types are shown too. Off: a layer with types of its own shows just those. */
const showAll = ref(false)

/** The dash of a run's line in the palette, in the tile's own units — the same styles as in the drawing. */
const RUN_DASHES: Record<RunStyle, string> = { solid: '', dashed: '0.55 0.3', dotted: '0.12 0.26', dash_dot: '0.55 0.2 0.12 0.2', double: '', double_dashed: '0.55 0.3' }

const glyphPath = (shape: Extract<LayerGlyphShape, { kind: 'path' }>): string => `M${shape.points.map(([x, y]) => `${x} ${y}`).join(' L')}${shape.closed ? ' Z' : ''}`

/** The palette: per kind, the tiles of the picked layer — its own types, every type when asked for or when it has none, and «Own …» last. */
const palette = computed(() =>
  FLOOR_PLAN_LAYER_KINDS.map((target) => {
    const all = typeChoices(target)
    const own = all.filter((entry) => entry.own)
    const shown = showAll.value ? all : [...own, ...all.filter((entry) => entry.value === CUSTOM)]

    return {
      kind: target,
      title: text.value.palette[target],
      hasMore: all.length > shown.length || (showAll.value && own.length > 0 && own.length + 1 < all.length),
      tiles: shown.map((entry) => ({
        key: entry.value === CUSTOM ? 'custom' : entry.value,
        type: entry.value,
        name: entry.title,
        active: kind.value === target && typeOf.value[target] === entry.value,
        // Only a point is dropped: it has one place. One without a type needs its text first.
        draggable: target === 'point' && entry.value !== CUSTOM,
        glyph: target === 'point' ? pointGlyph(entry.value === CUSTOM ? null : entry.value) : [],
        style: target === 'run' ? runStyle(entry.value === CUSTOM ? null : entry.value) : null,
      })),
    }
  }),
)

const canShowMore = computed(() => palette.value.some((group) => group.hasMore))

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

/** A press on a tile: draw that, or stop when it is the one being drawn. */
const pick = (target: FloorPlanLayerKind, type: string): void => {
  if (kind.value === target && typeOf.value[target] === type) {
    editor.stopTool()

    return
  }

  typeOf.value = { ...typeOf.value, [target]: type }
  start(target)
}

/** A tile is dragged: the drawing it is dropped on gets the layer and the type. */
const onDragStart = (event: DragEvent, type: string): void => {
  const layer = editor.activeLayer.value

  if (layer === null) {
    event.preventDefault()

    return
  }

  // What is dragged is dropped, not drawn press by press.
  editor.stopTool()
  writeLayerDrag(event.dataTransfer, { layer, type })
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
      <p class="layer-panel__hint" data-testid="floor-plan-layer-palette-hint">{{ text.palette.hint }}</p>

      <div v-for="group in palette" :key="group.kind" class="layer-palette" :data-testid="`floor-plan-layer-palette-${group.kind}`">
        <span class="layer-palette__title">{{ group.title }}</span>
        <ul class="layer-palette__tiles">
          <li v-for="tile in group.tiles" :key="tile.key">
            <button
              :aria-pressed="tile.active"
              class="layer-tile"
              :class="{ 'layer-tile--active': tile.active, 'layer-tile--draggable': tile.draggable }"
              :data-testid="`floor-plan-layer-tile-${group.kind}-${tile.key}`"
              :draggable="tile.draggable"
              :title="tile.draggable ? fillFloorPlanText(text.palette.drag, { name: tile.name }) : tile.name"
              type="button"
              @click="pick(group.kind, tile.type)"
              @dragstart="onDragStart($event, tile.type)"
            >
              <svg aria-hidden="true" class="layer-tile__symbol" viewBox="-1.5 -1.5 3 3">
                <template v-if="group.kind === 'point'">
                  <template v-for="(shape, index) in tile.glyph" :key="index">
                    <circle v-if="shape.kind === 'circle'" :cx="shape.cx" :cy="shape.cy" :fill="shape.fill ? activeTone : 'none'" :r="shape.r" :stroke="activeTone" stroke-width="0.16" />
                    <line v-else-if="shape.kind === 'line'" :stroke="activeTone" stroke-width="0.16" :x1="shape.x1" :x2="shape.x2" :y1="shape.y1" :y2="shape.y2" />
                    <path v-else :d="glyphPath(shape)" :fill="shape.fill ? activeTone : 'none'" :stroke="activeTone" stroke-linejoin="round" stroke-width="0.16" />
                  </template>
                </template>
                <template v-else-if="group.kind === 'run'">
                  <template v-if="tile.style === 'double' || tile.style === 'double_dashed'">
                    <line :stroke="activeTone" :stroke-dasharray="RUN_DASHES[tile.style]" stroke-width="0.16" x1="-1.3" x2="1.3" y1="-0.22" y2="-0.22" />
                    <line :stroke="activeTone" :stroke-dasharray="RUN_DASHES[tile.style]" stroke-width="0.16" x1="-1.3" x2="1.3" y1="0.22" y2="0.22" />
                  </template>
                  <line v-else :stroke="activeTone" :stroke-dasharray="RUN_DASHES[tile.style ?? 'solid']" stroke-linecap="round" stroke-width="0.2" x1="-1.3" x2="1.3" y1="0" y2="0" />
                </template>
                <rect v-else :fill="activeTone" fill-opacity="0.22" height="2" rx="0.2" :stroke="activeTone" stroke-dasharray="0.4 0.22" stroke-width="0.14" width="2.4" x="-1.2" y="-1" />
              </svg>
              <span class="layer-tile__name">{{ tile.name }}</span>
            </button>
          </li>
        </ul>
      </div>

      <v-btn v-if="canShowMore" class="layer-palette__more" data-testid="floor-plan-layer-palette-all" size="small" variant="text" @click="showAll = !showAll">
        {{ showAll ? text.palette.own : text.palette.all }}
      </v-btn>

      <template v-if="kind !== null">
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

.layer-palette {
  display: flex;
  flex-direction: column;
  gap: calc(var(--nk-space-unit) / 2);
}

.layer-palette__title {
  color: var(--nk-text-secondary);
  font-size: 0.75rem;
  font-weight: 600;
}

.layer-palette__tiles {
  display: grid;
  gap: calc(var(--nk-space-unit) / 2);
  grid-template-columns: repeat(auto-fill, minmax(calc(var(--nk-space-unit) * 11), 1fr));
  list-style: none;
  margin: 0;
  padding: 0;
}

.layer-palette__more {
  align-self: flex-start;
}

.layer-tile {
  align-items: center;
  background: rgb(var(--v-theme-surface));
  border: 1px solid var(--nk-surface-border);
  border-radius: var(--nk-radius-sm);
  color: inherit;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  font: inherit;
  font-size: 0.75rem;
  gap: calc(var(--nk-space-unit) / 2);
  height: 100%;
  line-height: 1.2;
  min-height: calc(var(--nk-space-unit) * 8);
  padding: var(--nk-space-unit) calc(var(--nk-space-unit) / 2);
  text-align: center;
  width: 100%;
}

.layer-tile--draggable {
  cursor: grab;
}

.layer-tile--draggable:active {
  cursor: grabbing;
}

.layer-tile:hover {
  border-color: rgb(var(--v-theme-primary));
}

.layer-tile:focus-visible {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: 1px;
}

.layer-tile--active {
  background: color-mix(in srgb, rgb(var(--v-theme-primary)) 9%, transparent);
  border-color: rgb(var(--v-theme-primary));
}

.layer-tile__symbol {
  flex: 0 0 auto;
  height: calc(var(--nk-space-unit) * 3.5);
  width: calc(var(--nk-space-unit) * 3.5);
}

.layer-tile__name {
  overflow-wrap: anywhere;
}

.layer-tools__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--nk-space-unit);
}
</style>
