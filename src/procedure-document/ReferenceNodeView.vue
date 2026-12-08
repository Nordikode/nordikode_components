<script setup lang="ts">
import { computed } from 'vue'
import { NodeViewWrapper, nodeViewProps } from '@tiptap/vue-3'
import { useProcedureDocumentContext } from './documentContext'
import { useEditorActions } from './editorActions'
import { fillProcedureDocumentText } from './procedureDocumentTexts'
import type { ReferenceAttrs } from './types'

/** A reference in the editor: the chip the reader sees; a click opens it to change or remove. */
const props = defineProps(nodeViewProps)

const context = useProcedureDocumentContext()
const texts = computed(() => context.texts())
const actions = useEditorActions()

const attrs = computed(() => props.node.attrs as ReferenceAttrs)

const shown = computed(() => {
  if (attrs.value.kind === 'procedure') {
    const target = context.reference(attrs.value.procedureId)

    if (target) {
      return [target.number, target.title].filter(Boolean).join(' ')
    }
  }

  return [attrs.value.label, attrs.value.section].filter(Boolean).join(' ')
})

const edit = (): void =>
  actions.editReference(
    { ...attrs.value },
    (next) => props.updateAttributes(next),
    () => props.deleteNode(),
  )
</script>

<template>
  <NodeViewWrapper as="span" class="procedure-editor-ref">
    <button
      :aria-label="fillProcedureDocumentText(texts.editor.editReference, { label: shown })"
      :class="['procedure-ref', `procedure-ref--${attrs.kind}`, { 'is-selected': selected }]"
      contenteditable="false"
      type="button"
      @click="edit"
    >
      <span class="procedure-ref__kind">{{ texts.reference.kinds[attrs.kind] }}</span>
      <span class="procedure-ref__label">{{ shown }}</span>
    </button>
  </NodeViewWrapper>
</template>
