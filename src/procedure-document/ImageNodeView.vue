<script setup lang="ts">
import { computed } from 'vue'
import { NodeViewWrapper, nodeViewProps } from '@tiptap/vue-3'
import { useProcedureDocumentContext } from './documentContext'

/**
 * A picture in the editor: the picture as the reader sees it, its caption
 * under it, and a description for those who cannot see it. The fields are
 * outside the text (the editor leaves their keys alone).
 */
const props = defineProps(nodeViewProps)

const context = useProcedureDocumentContext()
const texts = computed(() => context.texts())

const asset = computed(() => context.asset(props.node.attrs.assetId as string | null))

const setCaption = (value: string): void => props.updateAttributes({ caption: value })
const setAlt = (value: string): void => props.updateAttributes({ alt: value })
</script>

<template>
  <NodeViewWrapper :class="['procedure-figure', 'procedure-editor-block', { 'is-selected': selected }]" data-drag-handle>
    <div class="procedure-editor-block__bar" contenteditable="false">
      <span class="procedure-editor-block__name">
        <v-icon aria-hidden="true" icon="mdi-image-outline" size="16" />
        {{ texts.editor.blocks.image }}
      </span>
      <v-btn :aria-label="texts.editor.removeImage" class="nk-btn-quiet" density="comfortable" icon="mdi-delete-outline" size="small" variant="text" @click="deleteNode()" />
    </div>

    <img v-if="asset?.url" :alt="(node.attrs.alt as string) ?? ''" class="procedure-figure__image" :height="asset.height ?? undefined" :src="asset.url" :width="asset.width ?? undefined" />
    <div v-else class="procedure-figure__missing" contenteditable="false">
      <v-icon aria-hidden="true" icon="mdi-image-off-outline" size="22" />
      <span>{{ texts.image.missing }}</span>
    </div>

    <div class="procedure-editor-figure__fields" contenteditable="false">
      <v-text-field
        :label="texts.editor.caption"
        :model-value="(node.attrs.caption as string) ?? ''"
        density="compact"
        hide-details
        maxlength="500"
        variant="outlined"
        @update:model-value="setCaption"
      />
      <v-text-field
        :hint="texts.editor.altHint"
        :label="texts.editor.alt"
        :model-value="(node.attrs.alt as string) ?? ''"
        density="compact"
        maxlength="300"
        persistent-hint
        variant="outlined"
        @update:model-value="setAlt"
      />
    </div>
  </NodeViewWrapper>
</template>
