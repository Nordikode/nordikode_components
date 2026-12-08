<script setup lang="ts">
import { computed } from 'vue'
import { NodeViewContent, NodeViewWrapper, nodeViewProps } from '@tiptap/vue-3'
import { useProcedureDocumentContext } from './documentContext'
import { fillProcedureDocumentText } from './procedureDocumentTexts'

/**
 * A highlighted box in the editor, as the reader sees it: the icon and the
 * word for its kind (Note, Important, Danger) stand above the text, and the
 * kind is changed from the word — so the writer never has to tell the kinds
 * apart by colour.
 */
const props = defineProps(nodeViewProps)

const context = useProcedureDocumentContext()
const texts = computed(() => context.texts())

type Tone = 'info' | 'warning' | 'danger'

const tone = computed<Tone>(() => (['info', 'warning', 'danger'].includes(props.node.attrs.tone as string) ? (props.node.attrs.tone as Tone) : 'info'))
const ICONS: Record<Tone, string> = { info: 'mdi-information-outline', warning: 'mdi-alert-outline', danger: 'mdi-alert-octagon-outline' }

const setTone = (value: Tone): void => props.updateAttributes({ tone: value })
</script>

<template>
  <NodeViewWrapper as="aside" :class="['procedure-callout', `procedure-callout--${tone}`, 'procedure-editor-callout']" data-callout="" :data-tone="tone">
    <v-icon aria-hidden="true" class="procedure-callout__icon" contenteditable="false" :icon="ICONS[tone]" size="20" />
    <div class="procedure-callout__body">
      <v-menu content-class="nk-menu" location="bottom start">
        <template #activator="{ props: menuProps }">
          <button v-bind="menuProps" :aria-label="fillProcedureDocumentText(texts.editor.calloutKind, { kind: texts.callout.tones[tone] })" class="procedure-callout__label procedure-editor-callout__kind" contenteditable="false" type="button">
            {{ texts.callout.tones[tone] }}
            <v-icon aria-hidden="true" icon="mdi-menu-down" size="16" />
          </button>
        </template>
        <v-list density="compact">
          <v-list-item v-for="option in (['info', 'warning', 'danger'] as const)" :key="option" :active="option === tone" :prepend-icon="ICONS[option]" :title="texts.callout.tones[option]" @click="setTone(option)" />
        </v-list>
      </v-menu>
      <NodeViewContent class="procedure-editor-callout__content" />
    </div>
  </NodeViewWrapper>
</template>
