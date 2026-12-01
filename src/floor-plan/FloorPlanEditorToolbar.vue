<script setup lang="ts" generic="P extends FloorPlanDocument">
import { computed } from 'vue'
import { floorPlanEditorTexts } from './floorPlanEditorTexts'
import { floorPlanNames } from './floorPlanNames'
import { FLOOR_PLAN_OPENING_KINDS, type FloorPlanDocument } from './model'
import type { FloorPlanEditorSurface } from './useFloorPlanEditorSurface'

/**
 * The toolbar of the room editor (SIGN-1980, a part of its own since
 * SIGN-2075): undo, redo, «Add» (a door, a window or an opening on the
 * selected wall; furniture in the room the selection belongs to) and «Remove
 * all furniture». It is one row that wraps; the page places it where its
 * layout has room — `FloorPlanEditorWorkspace` puts it above the drawing.
 */
const props = defineProps<{
  /** What the parts of the editor share (`useFloorPlanEditorSurface`). */
  surface: FloorPlanEditorSurface<P>
}>()

// The page hands the surface over once; its parts are refs of their own.
const surface = props.surface
const editor = surface.editor

const text = computed(() => floorPlanEditorTexts(surface.locale.value))
const names = computed(() => floorPlanNames(surface.locale.value))
</script>

<template>
  <div v-if="editor.plan.value" :aria-label="text.toolbar" class="floor-plan-edit-toolbar" role="toolbar">
    <v-btn data-testid="floor-plan-edit-undo" :disabled="!editor.canUndo.value" prepend-icon="mdi-undo" size="small" variant="text" @click="editor.undo()">
      {{ text.undo }}
    </v-btn>
    <v-btn data-testid="floor-plan-edit-redo" :disabled="!editor.canRedo.value" prepend-icon="mdi-redo" size="small" variant="text" @click="editor.redo()">
      {{ text.redo }}
    </v-btn>

    <v-menu>
      <template #activator="{ props: activator }">
        <v-btn v-bind="activator" append-icon="mdi-menu-down" data-testid="floor-plan-edit-add" prepend-icon="mdi-plus" size="small" variant="tonal">
          {{ text.add }}
        </v-btn>
      </template>
      <v-list class="floor-plan-edit-add-list" density="compact">
        <!-- Dør, vindu og åpning settes midt på den valgte veggen. -->
        <v-list-subheader>{{ surface.canAddOpening.value ? text.onSelectedWall : text.selectWallFirst }}</v-list-subheader>
        <v-list-item
          v-for="kind in FLOOR_PLAN_OPENING_KINDS"
          :key="kind"
          :data-testid="`floor-plan-edit-add-${kind}`"
          :disabled="!surface.canAddOpening.value"
          :title="names.openingKinds[kind]"
          @click="surface.addOpening(kind)"
        />
        <v-divider />
        <!-- Inventar settes midt i rommet det valgte hører til. -->
        <v-list-subheader>{{ surface.furnitureRoomId.value ? names.furniture : text.selectRoomFirst }}</v-list-subheader>
        <v-list-item
          v-for="choice in surface.objectChoices.value"
          :key="choice.category"
          :data-testid="`floor-plan-edit-add-${choice.category}`"
          :disabled="!surface.furnitureRoomId.value"
          :title="choice.name"
          @click="surface.addObject(choice.category)"
        />
      </v-list>
    </v-menu>

    <v-btn
      data-testid="floor-plan-edit-remove-furniture"
      :disabled="!surface.hasFurniture.value"
      prepend-icon="mdi-package-variant-remove"
      size="small"
      variant="text"
      @click="surface.removeAllFurniture()"
    >
      {{ text.removeAllFurniture }}
    </v-btn>
  </div>
</template>

<style scoped>
.floor-plan-edit-toolbar {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--nk-space-unit) / 2) var(--nk-space-unit);
}

.floor-plan-edit-add-list {
  max-height: 60vh;
}
</style>
