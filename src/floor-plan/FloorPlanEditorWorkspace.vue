<script setup lang="ts" generic="P extends FloorPlanDocument">
import FloorPlanEditorCanvas from './FloorPlanEditorCanvas.vue'
import FloorPlanEditorToolbar from './FloorPlanEditorToolbar.vue'
import FloorPlanInspector from './FloorPlanInspector.vue'
import FloorPlanLayerPanel from './FloorPlanLayerPanel.vue'
import type { FloorPlanLayerOption } from './floorPlanLayerOptions'
import type { FloorPlanDocument } from './model'
import type { FloorPlanEditor } from './useFloorPlanEditor'
import { useFloorPlanEditorSurface } from './useFloorPlanEditorSurface'

/**
 * The work surface of the room editor (SIGN-1980, shared since SIGN-2014):
 * the toolbar, the drawing and the fields for what is selected. The same
 * editor edits a floor plan and a sketch by hand — the page that shows it
 * owns what is loaded and how it is saved; this component only changes the
 * rooms through `editor`. It shows no messages of its own: when a room could
 * not be split where the person chose, it says so (`splitRefused`, with the
 * text in the user's language) and the page shows it the way the app does.
 *
 * Tegningen er arbeidsflaten — et trykk velger et rom, en vegg, en åpning
 * eller et inventar, og hjørner, inventar og åpninger kan dras — og feltene
 * ved siden av endrer det som er valgt, så ingenting KREVER å dra. Reglene er
 * de samme som i Sign-appen (`floorPlanEditing`).
 *
 * SIGN-2075: this is the DEFAULT composition of the editor's parts — the
 * toolbar (`FloorPlanEditorToolbar`), the drawing (`FloorPlanEditorCanvas`),
 * the layer panel (`FloorPlanLayerPanel`) and the fields
 * (`FloorPlanInspector`) on what they share (`useFloorPlanEditorSurface`). A
 * page that wants another layout places the parts itself; this one keeps the
 * layout, the props and the events it has always had.
 */
const props = defineProps<{
  editor: FloorPlanEditor<P>
  /** Navnet på tegningen for skjermlesere. */
  drawingLabel: string
  /** The user's UI locale (`no`, `sv`, `pt-BR`): the language of the texts, and how the measurements are written. */
  locale: string
  /**
   * The trades' layers the person can draw in (SIGN-2034): the company's own trades, with their names in the user's
   * language. Without them the editor has no layer panel — the editor of a floor plan from the site survey.
   */
  layers?: readonly FloorPlanLayerOption[]
  /** The rest of the platform's trades, offered behind «More trades». */
  moreLayers?: readonly FloorPlanLayerOption[]
}>()

const emit = defineEmits<{
  /** Cmd/Ctrl+S: siden som eier planen, lagrer. */
  save: []
  /** The room could not be split there: the page shows `message` as an error, the way the app shows errors. */
  splitRefused: [message: string]
}>()

// The page hands the editor over once, and it stays the same for the life of the page; its parts are refs of their own.
const surface = useFloorPlanEditorSurface<P>({
  editor: props.editor,
  locale: () => props.locale,
  layers: () => props.layers,
  moreLayers: () => props.moreLayers,
  onSave: () => emit('save'),
  onSplitRefused: (message) => emit('splitRefused', message),
})
const layerChoices = surface.layerChoices
</script>

<template>
  <div v-if="editor.plan.value" class="floor-plan-editor">
    <FloorPlanEditorToolbar :surface="surface" />

    <!-- Tegningen er arbeidsflaten; feltene for det valgte står ved siden av (under på smale skjermer). -->
    <div class="floor-plan-edit-work">
      <FloorPlanEditorCanvas :drawing-label="drawingLabel" :surface="surface" />

      <div class="floor-plan-edit-side">
        <FloorPlanLayerPanel v-if="layerChoices" class="floor-plan-edit-inspector" :choices="layerChoices" :editor="editor" :locale="locale" />
        <FloorPlanInspector class="floor-plan-edit-inspector" :editor="editor" :locale="locale" @split-refused="surface.splitRefused" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.floor-plan-editor {
  display: flex;
  flex-direction: column;
  gap: calc(var(--nk-space-unit) * 2);
  min-width: 0;
}

.floor-plan-edit-work {
  align-items: start;
  display: grid;
  gap: calc(var(--nk-space-unit) * 3);
  grid-template-columns: minmax(0, 1fr);
  min-width: 0;
}

/* Bred side: arbeidsflaten til venstre, feltene i en fast spalte til høyre. */
@container (min-width: 960px) {
  .floor-plan-edit-work {
    grid-template-columns: minmax(0, 1fr) calc(var(--nk-space-unit) * 44);
  }
}

.floor-plan-edit-side {
  display: flex;
  flex-direction: column;
  gap: calc(var(--nk-space-unit) * 2);
  min-width: 0;
}

.floor-plan-edit-inspector {
  background: rgb(var(--v-theme-surface));
  border: 1px solid var(--nk-surface-border);
  border-radius: var(--nk-radius-md);
  padding: calc(var(--nk-space-unit) * 2);
}
</style>
