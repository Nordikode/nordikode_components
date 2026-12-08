<script setup lang="ts">
import { computed } from 'vue'
import './procedureDocument.css'
import ProcedureBlock from './ProcedureBlock.vue'
import { provideProcedureDocumentContext } from './documentContext'
import { asDocument, type ProcedureDocumentAsset, type ProcedureDocumentLinkResolver, type ProcedureDocumentReferenceTarget } from './types'

/**
 * A procedure document to read: the current version, an earlier version or
 * the draft. What comes after the text in the same sheet (the references,
 * the acknowledgement) goes in `after`, inside the document's context, so a
 * reference there is shown like one in the text.
 */
const props = withDefaults(
  defineProps<{
    document: unknown
    /** The files the document points at, with the signed links the service gave. */
    assets?: readonly ProcedureDocumentAsset[]
    /** The procedures the document refers to, as the reader may see them. */
    references?: readonly ProcedureDocumentReferenceTarget[]
    /** The reader's language. */
    locale?: string | null
    /** Where a reference to a procedure leads. Without it a reference to a procedure is shown as text. */
    procedureLink?: ProcedureDocumentLinkResolver | null
  }>(),
  { assets: () => [], references: () => [], locale: null, procedureLink: null },
)

provideProcedureDocumentContext({
  assets: () => props.assets,
  references: () => props.references,
  locale: () => props.locale,
  procedureLink: () => props.procedureLink,
})

const blocks = computed(() => asDocument(props.document).content ?? [])
</script>

<template>
  <div class="procedure-doc">
    <ProcedureBlock v-for="(block, index) in blocks" :key="block.attrs?.id ?? index" :block="block" top-level />
    <slot name="after" />
  </div>
</template>
