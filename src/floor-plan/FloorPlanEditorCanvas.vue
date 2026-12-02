<script setup lang="ts" generic="P extends FloorPlanDocument">
import { computed, nextTick, ref, watch } from 'vue'
import FloorPlanDrawing from './FloorPlanDrawing.vue'
import type { FloorPlanDocument } from './model'
import type { FloorPlanZoomState } from './floorPlanViewport'
import type { FloorPlanEditorSurface } from './useFloorPlanEditorSurface'

/**
 * The drawing of the room editor (SIGN-1980, a part of its own since
 * SIGN-2075): the work surface — a press selects, corners, furniture and
 * openings are dragged, a room is split and the trades' layers are drawn in
 * it — with the line under it that says what the next press does.
 *
 * As `FloorPlanEditorWorkspace` shows it, it is a card with the drawing at
 * most `maxHeight` high. With `fill` it fills the box the page gives it
 * instead: no card of its own, the drawing takes all the height the hint
 * leaves, and with `zoomable` the person can zoom and move the view
 * (`zoomIn()`, `zoomOut()`, `fit()` and `zoomState` are the drawing's own,
 * handed on, and so is `zoom`). `hideHint` leaves the line out, for a page
 * that shows `surface.hint` somewhere else.
 */
const props = withDefaults(
  defineProps<{
    /** What the parts of the editor share (`useFloorPlanEditorSurface`). */
    surface: FloorPlanEditorSurface<P>
    /** Navnet på tegningen for skjermlesere. */
    drawingLabel: string
    /** The most height the drawing gets, in pixels. Not read with `fill`. */
    maxHeight?: number
    /** Fills the box the page gives it (a flex or grid cell with a height). */
    fill?: boolean
    /** With `fill`: the person can zoom and move the view. */
    zoomable?: boolean
    /** Leaves out the line under the drawing; the page shows `surface.hint` itself. */
    hideHint?: boolean
  }>(),
  { maxHeight: 640, fill: false, zoomable: false, hideHint: false },
)

const emit = defineEmits<{
  /** With `zoomable`: the view was zoomed, moved or fitted. */
  zoom: [state: FloorPlanZoomState]
}>()

// The page hands the surface over once; its parts are refs of their own.
const surface = props.surface
const editor = surface.editor

const canvas = ref<HTMLElement | null>(null)
const drawing = ref<InstanceType<typeof FloorPlanDrawing> | null>(null)

// Delingen starter i feltene, men gjøres i tegningen: den rulles fram, så
// hele rommet synes når neste trykk skal velge et sted på omrisset. A drawing
// that fills its box is on a page that does not scroll: it is there already.
watch(
  () => editor.split.value?.roomId ?? null,
  (roomId) => {
    if (roomId !== null && !props.fill) {
      void nextTick(() => canvas.value?.scrollIntoView?.({ block: 'center', behavior: 'smooth' }))
    }
  },
)

const zoomIn = (): void => drawing.value?.zoomIn()
const zoomOut = (): void => drawing.value?.zoomOut()
const fit = (): void => drawing.value?.fit()
const zoomState = computed<FloorPlanZoomState>(() => drawing.value?.zoomState ?? { zoom: 1, fitted: true, canZoomIn: false, canZoomOut: false })

defineExpose({ zoomIn, zoomOut, fit, zoomState })
</script>

<template>
  <div v-if="editor.plan.value" ref="canvas" class="floor-plan-edit-canvas" :class="{ 'floor-plan-edit-canvas--fill': fill }">
    <FloorPlanDrawing
      ref="drawing"
      interactive
      :class="{ 'floor-plan-edit-canvas__drawing': fill }"
      :fill="fill"
      :hidden-layers="editor.hiddenLayers.value"
      :label="drawingLabel"
      :locale="surface.locale.value"
      :max-height="maxHeight"
      :plan="editor.plan.value"
      :selection="editor.selection.value"
      :split="editor.split.value"
      :tool="editor.tool.value"
      :zoomable="zoomable"
      @place="editor.placeAt"
      @tool-cancel="editor.stopTool"
      @tool-done="editor.finishTool"
      @tool-undo="editor.undoToolPlace"
      @drag="editor.drag"
      @drop-element="editor.dropPoint"
      @nudge="editor.nudge"
      @redo="editor.redo"
      @remove="editor.remove"
      @select="editor.select"
      @split-cancel="editor.cancelSplit"
      @split-pick="surface.pickSplitPoint"
      @split-undo="editor.undoSplitPoint"
      @undo="editor.undo"
      @zoom="(state) => emit('zoom', state)"
    />
    <template v-if="!hideHint">
      <!-- Mens et rom deles, sier linja under tegningen hva neste trykk gjør. -->
      <p v-if="surface.hint.value.kind === 'split'" aria-live="polite" class="floor-plan-edit-hint floor-plan-edit-hint--split" data-testid="floor-plan-edit-split-hint">
        {{ surface.hint.value.text }}
      </p>
      <p v-else-if="surface.hint.value.kind === 'tool'" aria-live="polite" class="floor-plan-edit-hint floor-plan-edit-hint--split" data-testid="floor-plan-edit-tool-hint">{{ surface.hint.value.text }}</p>
      <p v-else class="floor-plan-edit-hint">{{ surface.hint.value.text }}</p>
    </template>
  </div>
</template>

<style scoped>
.floor-plan-edit-canvas {
  /* Når tegningen rulles fram, stopper den under toppfeltet og over lagre-raden. */
  scroll-margin-block: calc(var(--nk-space-unit) * 16);
  background: rgb(var(--v-theme-surface));
  border: 1px solid var(--nk-surface-border);
  border-radius: var(--nk-radius-md);
  min-width: 0;
  padding: calc(var(--nk-space-unit) * 2);
}

/* Fill mode (SIGN-2075): the page owns the box and what is around it; the
   drawing takes the height the hint leaves. */
.floor-plan-edit-canvas--fill {
  background: none;
  border: 0;
  border-radius: 0;
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  padding: 0;
}

.floor-plan-edit-canvas--fill > .floor-plan-edit-canvas__drawing {
  flex: 1 1 0;
  height: auto;
}

.floor-plan-edit-hint {
  color: var(--nk-text-secondary);
  font-size: 0.8rem;
  margin: var(--nk-space-unit) 0 0;
  text-align: center;
}

.floor-plan-edit-hint--split {
  color: rgb(var(--v-theme-on-surface));
  font-weight: 600;
}
</style>
