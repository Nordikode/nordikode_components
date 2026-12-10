<script setup lang="ts">
import { computed } from 'vue'
import NkStatusChip from '../components/NkStatusChip.vue'
import type { NkStatusChipTone } from '../types/NkStatusChipTone'
import ProcedureInline from './ProcedureInline'
import ProcedureProcessMap from './ProcedureProcessMap.vue'
import { useProcedureDocumentContext } from './documentContext'
import { diffStatusOf, inlineText } from './diffView'
import type { BlockNode, InlineNode, ProcessStep } from './types'

/**
 * One block of a procedure document, and the blocks inside it (a list's
 * items, a callout's paragraphs, a table's rows). The same view shows a
 * document to read and a comparison: there a block inside another carries
 * its own status (an item added to a list, a row removed from a table): an
 * added or removed item or row has a visible tag («Nytt punkt», «Ny rad»),
 * never colour alone, and a changed one is said for screen readers beside
 * its marked words (SIGN-2095, the design review 08.12.2026). The status of
 * a top-level block is shown by the comparison around it.
 */
defineOptions({ name: 'ProcedureBlock' })

const props = defineProps<{
  block: BlockNode
  /** True for a block directly in the document: its status is shown around it, not here. */
  topLevel?: boolean
}>()

const context = useProcedureDocumentContext()
const texts = computed(() => context.texts())

const isInline = (node: BlockNode | InlineNode): node is InlineNode => node.type === 'text' || node.type === 'hardBreak' || node.type === 'reference'

const children = computed<BlockNode[]>(() => (props.block.content ?? []).filter((node): node is BlockNode => !isInline(node)))
const inline = computed<InlineNode[]>(() => (props.block.content ?? []).filter(isInline))
const status = computed(() => (props.topLevel ? null : diffStatusOf(props.block)))
const statusClass = computed(() => (status.value ? `is-${status.value}` : null))

/** Added and removed items and rows carry a visible tag; the tones are the comparison's. */
const TAG_TONES: Partial<Record<string, NkStatusChipTone>> = { added: 'success', removed: 'error' }
const tagged = (value: string | null | undefined): value is 'added' | 'removed' => value === 'added' || value === 'removed'

/** The visible tag of an item that was added or removed («Nytt punkt»). */
const itemTag = computed(() => (props.block.type === 'listItem' && tagged(status.value) ? texts.value.diff.tag.item[status.value] : ''))

/** The word a screen reader says before an item, a row or a cell that changed (a tagged one says its tag). */
const statusWord = computed(() => (status.value && itemTag.value === '' ? texts.value.diff.nested[status.value] : ''))

/* ---------- headings ---------- */

const headingTag = computed(() => (props.block.attrs?.level === 3 ? 'h3' : 'h2'))
const anchorId = computed(() => (props.block.attrs?.id ? `procedure-section-${props.block.attrs.id}` : undefined))

/* ---------- callouts ---------- */

const tone = computed(() => props.block.attrs?.tone ?? 'info')
const toneIcon = computed(() => ({ info: 'mdi-information-outline', warning: 'mdi-alert-outline', danger: 'mdi-alert-octagon-outline' })[tone.value])

/* ---------- pictures ---------- */

const image = computed(() => context.asset(props.block.attrs?.assetId))
const previous = computed(() => props.block.attrs?.previous ?? null)
const previousImage = computed(() => (previous.value?.assetId && previous.value.assetId !== props.block.attrs?.assetId ? context.asset(previous.value.assetId) : null))
const captionChanged = computed(() => previous.value !== null && (previous.value.caption ?? '') !== (props.block.attrs?.caption ?? ''))

/* ---------- tables ---------- */

const rows = computed(() => children.value.filter((row) => row.type === 'tableRow'))
const cellsOf = (row: BlockNode): BlockNode[] => (row.content ?? []).filter((node): node is BlockNode => !isInline(node))
const headRow = computed(() => {
  const first = rows.value[0]

  return first && cellsOf(first).length > 0 && cellsOf(first).every((cell) => cell.type === 'tableHeader') ? first : null
})
const bodyRows = computed(() => (headRow.value ? rows.value.slice(1) : rows.value))
const rowStatusWord = (row: BlockNode): string => {
  const rowStatus = diffStatusOf(row)

  return rowStatus && !tagged(rowStatus) ? texts.value.diff.row[rowStatus] : ''
}
/** The visible tag of a row that was added or removed («Ny rad»). */
const rowTag = (row: BlockNode): string => {
  const rowStatus = diffStatusOf(row)

  return tagged(rowStatus) ? texts.value.diff.tag.row[rowStatus] : ''
}
const rowTone = (row: BlockNode): NkStatusChipTone => TAG_TONES[diffStatusOf(row) ?? ''] ?? 'neutral'
/** As many columns as the widest row: an added or removed row spans them all. */
const columnCount = computed(() => Math.max(1, ...rows.value.map((row) => cellsOf(row).reduce((sum, cell) => sum + (cell.attrs?.colspan ?? 1), 0))))
/** An added or removed row as one line: its cells joined (the lab's «Ny rad · …»). */
const rowText = (row: BlockNode): string => cellsOf(row).map((cell) => inlineText(cell.content).trim()).filter((text) => text !== '').join(' · ')

/* ---------- process maps ---------- */

const steps = computed<ProcessStep[]>(() => props.block.attrs?.steps ?? [])
</script>

<template>
  <!-- Paragraph: an empty one (the editor's last line) is left out. -->
  <p v-if="block.type === 'paragraph' && inline.length > 0" :class="statusClass">
    <span v-if="statusWord" class="d-sr-only">{{ statusWord }}</span>
    <ProcedureInline :content="inline" />
  </p>

  <component :is="headingTag" v-else-if="block.type === 'heading'" :id="anchorId" :class="['procedure-doc__heading', statusClass]">
    <span v-if="statusWord" class="d-sr-only">{{ statusWord }}</span>
    <ProcedureInline :content="inline" />
  </component>

  <ul v-else-if="block.type === 'bulletList'" :class="statusClass">
    <ProcedureBlock v-for="(child, index) in children" :key="child.attrs?.id ?? index" :block="child" />
  </ul>

  <ol v-else-if="block.type === 'orderedList'" :class="statusClass" :start="block.attrs?.start ?? 1">
    <ProcedureBlock v-for="(child, index) in children" :key="child.attrs?.id ?? index" :block="child" />
  </ol>

  <li v-else-if="block.type === 'listItem'" :class="statusClass">
    <NkStatusChip v-if="itemTag" class="procedure-doc__nested-tag" :label="itemTag" size="sm" :tone="TAG_TONES[status ?? ''] ?? 'neutral'" />
    <span v-if="statusWord" class="d-sr-only">{{ statusWord }}</span>
    <ProcedureBlock v-for="(child, index) in children" :key="child.attrs?.id ?? index" :block="child" />
  </li>

  <aside v-else-if="block.type === 'callout'" :class="['procedure-callout', `procedure-callout--${tone}`, statusClass]">
    <v-icon aria-hidden="true" class="procedure-callout__icon" :icon="toneIcon" size="20" />
    <div class="procedure-callout__body">
      <span class="procedure-callout__label">{{ texts.callout.tones[tone] }}</span>
      <ProcedureBlock v-for="(child, index) in children" :key="child.attrs?.id ?? index" :block="child" />
    </div>
  </aside>

  <figure v-else-if="block.type === 'procedureImage'" :class="['procedure-figure', statusClass]">
    <!-- A picture that was replaced: the old one next to the new one. -->
    <div v-if="previousImage" class="procedure-figure__compare">
      <div>
        <span class="procedure-figure__tag">{{ texts.diff.before }}</span>
        <img v-if="previousImage.url" :alt="previous?.alt ?? ''" class="procedure-figure__image" :height="previousImage.height ?? undefined" loading="lazy" :src="previousImage.url" :width="previousImage.width ?? undefined" />
      </div>
      <div>
        <span class="procedure-figure__tag">{{ texts.diff.now }}</span>
        <img v-if="image?.url" :alt="block.attrs?.alt ?? ''" class="procedure-figure__image" :height="image.height ?? undefined" loading="lazy" :src="image.url" :width="image.width ?? undefined" />
      </div>
    </div>
    <img v-else-if="image?.url" :alt="block.attrs?.alt ?? ''" class="procedure-figure__image" :height="image.height ?? undefined" loading="lazy" :src="image.url" :width="image.width ?? undefined" />
    <div v-else class="procedure-figure__missing">
      <v-icon aria-hidden="true" icon="mdi-image-off-outline" size="22" />
      <span>{{ texts.image.missing }}</span>
    </div>
    <figcaption v-if="block.attrs?.caption || captionChanged" class="procedure-figure__caption">
      <template v-if="captionChanged">
        <del v-if="previous?.caption" class="procedure-doc__del"><span class="d-sr-only">{{ texts.diff.removedText }}</span>{{ previous.caption }}</del>
        <ins v-if="block.attrs?.caption" class="procedure-doc__ins"><span class="d-sr-only">{{ texts.diff.addedText }}</span>{{ block.attrs.caption }}</ins>
      </template>
      <template v-else>{{ block.attrs?.caption }}</template>
    </figcaption>
  </figure>

  <!-- A table scrolls sideways on its own on a narrow screen; the page never does. -->
  <div v-else-if="block.type === 'table'" :aria-label="texts.table.label" :class="['procedure-table', statusClass]" role="region" tabindex="0">
    <table>
      <thead v-if="headRow">
        <tr :class="diffStatusOf(headRow) ? `is-${diffStatusOf(headRow)}` : null">
          <th v-for="(cell, index) in cellsOf(headRow)" :key="index" :class="diffStatusOf(cell) ? `is-${diffStatusOf(cell)}` : null" :colspan="cell.attrs?.colspan ?? 1" :rowspan="cell.attrs?.rowspan ?? 1" scope="col">
            <ProcedureBlock v-for="(child, childIndex) in cell.content ?? []" :key="childIndex" :block="child as BlockNode" />
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(row, rowIndex) in bodyRows" :key="row.attrs?.id ?? rowIndex" :class="diffStatusOf(row) ? `is-${diffStatusOf(row)}` : null">
          <!-- An added or removed row: one cell across the table with its tag and its cells as one line. -->
          <td v-if="rowTag(row)" class="procedure-table__whole-row" :colspan="columnCount">
            <NkStatusChip class="procedure-doc__nested-tag" :label="rowTag(row)" size="sm" :tone="rowTone(row)" />
            <ins v-if="diffStatusOf(row) === 'added'" class="procedure-doc__ins">{{ rowText(row) }}</ins>
            <del v-else class="procedure-doc__del">{{ rowText(row) }}</del>
          </td>
          <component
            v-else
            :is="cell.type === 'tableHeader' ? 'th' : 'td'"
            v-for="(cell, index) in cellsOf(row)"
            :key="index"
            :class="diffStatusOf(cell) ? `is-${diffStatusOf(cell)}` : null"
            :colspan="cell.attrs?.colspan ?? 1"
            :rowspan="cell.attrs?.rowspan ?? 1"
            :scope="cell.type === 'tableHeader' ? 'row' : undefined"
          >
            <span v-if="index === 0 && rowStatusWord(row)" class="d-sr-only">{{ rowStatusWord(row) }}</span>
            <ProcedureBlock v-for="(child, childIndex) in cell.content ?? []" :key="childIndex" :block="child as BlockNode" />
          </component>
        </tr>
      </tbody>
    </table>
  </div>

  <ProcedureProcessMap v-else-if="block.type === 'processMap'" :class="statusClass" :map-id="block.attrs?.id ?? ''" :steps="steps" />
</template>
