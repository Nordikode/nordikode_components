<script setup lang="ts">
import { computed } from 'vue'
import { NodeViewWrapper, nodeViewProps } from '@tiptap/vue-3'
import ProcedureProcessMap from './ProcedureProcessMap.vue'
import { useProcedureDocumentContext } from './documentContext'
import { useEditorActions } from './editorActions'
import type { ProcessStep } from './types'

/** A process map in the editor: as the reader sees it, edited step by step in a dialog. */
const props = defineProps(nodeViewProps)

const context = useProcedureDocumentContext()
const texts = computed(() => context.texts())
const actions = useEditorActions()

const steps = computed<ProcessStep[]>(() => (Array.isArray(props.node.attrs.steps) ? (props.node.attrs.steps as ProcessStep[]) : []))
const mapId = computed(() => (props.node.attrs.id as string | null) ?? 'new')

const edit = (): void => actions.editProcessMap(steps.value, (next) => props.updateAttributes({ steps: next }))
</script>

<template>
  <NodeViewWrapper :class="['procedure-editor-block', { 'is-selected': selected }]" data-drag-handle>
    <div class="procedure-editor-block__bar" contenteditable="false">
      <span class="procedure-editor-block__name">
        <v-icon aria-hidden="true" icon="mdi-sitemap-outline" size="16" />
        {{ texts.editor.blocks.processMap }}
      </span>
      <v-btn density="comfortable" prepend-icon="mdi-pencil-outline" size="small" variant="text" @click="edit">{{ texts.editor.editProcessMap }}</v-btn>
      <v-btn :aria-label="texts.editor.removeProcessMap" class="nk-btn-quiet" density="comfortable" icon="mdi-delete-outline" size="small" variant="text" @click="deleteNode()" />
    </div>
    <div contenteditable="false">
      <ProcedureProcessMap :map-id="mapId" :steps="steps" />
    </div>
  </NodeViewWrapper>
</template>
