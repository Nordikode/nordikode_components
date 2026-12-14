<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { NodeViewWrapper, nodeViewProps } from '@tiptap/vue-3'
import ProcedureProcessMap from './ProcedureProcessMap.vue'
import ProcessMapStepsEditor from './ProcessMapStepsEditor.vue'
import { useProcedureDocumentContext } from './documentContext'
import { canKeep, fromDraft, takeEditingRequest, toDraft, type DraftStep } from './processMapDraft'
import type { ProcessStep } from './types'

/**
 * A process map in the editor (SIGN-2095, the design review 08.12.2026,
 * screen 4): an island in the text, drawn as the reader sees it, edited in
 * place — «Rediger prosesskart» opens the steps as fields under the map,
 * which follows them as they change, and «Ferdig» keeps them in the
 * document.
 */
const props = defineProps(nodeViewProps)

const context = useProcedureDocumentContext()
const texts = computed(() => context.texts())

const steps = computed<ProcessStep[]>(() => (Array.isArray(props.node.attrs.steps) ? (props.node.attrs.steps as ProcessStep[]) : []))
const mapId = computed(() => (props.node.attrs.id as string | null) ?? 'new')

const editing = ref(false)
const draft = ref<DraftStep[]>([])

const startEditing = (): void => {
  draft.value = toDraft(steps.value)
  editing.value = true
}

const finish = (): void => {
  if (!canKeep(draft.value)) {
    return
  }

  props.updateAttributes({ steps: fromDraft(draft.value) })
  editing.value = false
}

/** While the steps are being edited, the map shows them as they are now. */
const shown = computed(() => (editing.value ? fromDraft(draft.value) : steps.value))

// A map that was just inserted opens ready to edit.
onMounted(() => {
  if (takeEditingRequest(mapId.value)) {
    startEditing()
  }
})
</script>

<template>
  <NodeViewWrapper :class="['procedure-editor-block', { 'is-selected': selected, 'is-editing': editing }]" data-drag-handle>
    <div class="procedure-editor-block__bar" contenteditable="false">
      <span class="procedure-editor-block__name">
        <v-icon aria-hidden="true" icon="mdi-sitemap-outline" size="16" />
        {{ texts.editor.blocks.processMap }}
      </span>
      <v-btn v-if="!editing" data-testid="process-map-edit" density="comfortable" prepend-icon="mdi-pencil-outline" size="small" variant="text" @click="startEditing">{{ texts.editor.editProcessMap }}</v-btn>
      <v-btn v-else color="primary" data-testid="process-map-done" density="comfortable" :disabled="!canKeep(draft)" size="small" variant="flat" @click="finish">{{ texts.processEditor.done }}</v-btn>
      <v-btn :aria-label="texts.editor.removeProcessMap" class="nk-btn-quiet" density="comfortable" icon="mdi-delete-outline" size="small" variant="text" @click="deleteNode()" />
    </div>
    <div contenteditable="false">
      <ProcedureProcessMap :map-id="mapId" :steps="shown" />
      <ProcessMapStepsEditor v-if="editing" v-model="draft" />
    </div>
  </NodeViewWrapper>
</template>
