<script setup lang="ts">
import { computed } from 'vue'
import NkStatusChip from '../components/NkStatusChip.vue'
import type { NkStatusChipTone } from '../types/NkStatusChipTone'
import './procedureDocument.css'
import ProcedureBlock from './ProcedureBlock.vue'
import { provideProcedureDocumentContext } from './documentContext'
import { changeSegments } from './diffView'
import { pluralProcedureDocumentText } from './procedureDocumentTexts'
import {
  asDocument,
  type BlockNode,
  type DiffStatus,
  type InlineNode,
  type ProcedureDocumentAsset,
  type ProcedureDocumentLinkResolver,
  type ProcedureDocumentReferenceTarget,
} from './types'

/**
 * A comparison shown in the text (SIGN-2095, the lab's alternative A): each
 * change stands where it is, with its label, the words that were added and
 * removed marked inside it; with `fold`, what did not change between the
 * changes is folded to one line the reader can open. Used for «changed
 * since you read», the preview before publishing and between two versions.
 *
 * Every change carries `data-change-index`, so the page can take the reader
 * to the next one.
 */
const props = withDefaults(
  defineProps<{
    /** The comparison the service made: blocks with `attrs.diff`, text with `diffInsert`/`diffDelete`. */
    document: unknown
    assets?: readonly ProcedureDocumentAsset[]
    references?: readonly ProcedureDocumentReferenceTarget[]
    /** The reader's language. */
    locale?: string | null
    /** Where a reference to a procedure leads. Without it a reference to a procedure is shown as text. */
    procedureLink?: ProcedureDocumentLinkResolver | null
    /** Fold what did not change between the changes. */
    fold?: boolean
  }>(),
  { assets: () => [], references: () => [], locale: null, procedureLink: null, fold: true },
)

const context = provideProcedureDocumentContext({
  assets: () => props.assets,
  references: () => props.references,
  locale: () => props.locale,
  procedureLink: () => props.procedureLink,
})
const texts = computed(() => context.texts())

const segments = computed(() => changeSegments(asDocument(props.document), props.fold))

const TONES: Record<DiffStatus, NkStatusChipTone> = { added: 'success', removed: 'error', changed: 'info', moved: 'neutral' }

const isInline = (node: BlockNode | InlineNode): node is InlineNode => node.type === 'text' || node.type === 'hardBreak' || node.type === 'reference'

/** Whether a moved block also changed inside (words, items, rows or steps). */
const changedInside = (node: BlockNode | InlineNode, root = true): boolean => {
  if (isInline(node)) {
    return (node.marks ?? []).some((mark) => mark.type === 'diffInsert' || mark.type === 'diffDelete')
  }

  if (!root && node.attrs?.diff) {
    return true
  }

  if (node.type === 'processMap') {
    return (node.attrs?.steps ?? []).some((step) => step.diff !== undefined)
  }

  if (node.type === 'procedureImage') {
    return node.attrs?.previous !== undefined
  }

  return (node.content ?? []).some((child) => changedInside(child, false))
}

const label = (block: BlockNode, status: DiffStatus): string => (status === 'moved' && changedInside(block) ? texts.value.diff.block.movedChanged : texts.value.diff.block[status])
</script>

<template>
  <div class="procedure-doc procedure-doc--changes">
    <template v-for="segment in segments" :key="segment.key">
      <div v-if="segment.kind === 'change'" :class="['procedure-change', `procedure-change--${segment.status}`]" :data-change-index="segment.index">
        <NkStatusChip class="procedure-change__tag" :label="label(segment.block, segment.status)" size="sm" :tone="TONES[segment.status]" />
        <ProcedureBlock :block="segment.block" top-level />
      </div>

      <div v-else-if="segment.kind === 'context'" class="procedure-change-context">
        <ProcedureBlock :block="segment.block" top-level />
      </div>

      <details v-else-if="segment.kind === 'fold'" class="procedure-fold">
        <summary class="procedure-fold__summary">
          <v-icon aria-hidden="true" class="procedure-fold__icon" icon="mdi-chevron-right" size="18" />
          {{ pluralProcedureDocumentText(texts.diff.fold, segment.blocks.length, locale) }}
        </summary>
        <div class="procedure-fold__body">
          <ProcedureBlock v-for="(block, index) in segment.blocks" :key="block.attrs?.id ?? index" :block="block" top-level />
        </div>
      </details>

      <ProcedureBlock v-else :block="segment.block" top-level />
    </template>
  </div>
</template>
