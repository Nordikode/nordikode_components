<script setup lang="ts">
import { Comment, Fragment, Text, computed, useSlots, type VNode } from 'vue'
import NkStatusChip from '../components/NkStatusChip.vue'
import type { ProjectListColumn, ProjectListRow } from './projectList'
import { projectListTexts, type ProjectListTextOverrides } from './projectListTexts'

/**
 * The project list as rows on narrow screens (SIGN-270, shared since
 * SIGN-2048): one card per project with air between, on a soft background.
 * The row shows the title, the customer, the chips and marks and who is
 * responsible. What a product adds of its own comes through the slots:
 * `#row-badges` (marks after the count), `#row-lines` (lines under the
 * chips) and `#row-footer` (the text at the bottom left). An app that gives
 * no `#row-lines` gets the address there, and one that gives no `#row-footer`
 * gets the last activity — an app that gives the slot owns the place, also
 * for the rows where its slot shows nothing.
 */
const props = defineProps<{
  rows: ProjectListRow[]
  /** The row marked as chosen. */
  selectedId?: string
  /** The app's columns: the value, the address and the last activity are shown only when their column is asked for. */
  columns: readonly ProjectListColumn[]
  /** The user's language; the texts come from the package. */
  locale?: string | null
  /** The app's own wording for some of the texts. */
  texts?: ProjectListTextOverrides | null
}>()

const emit = defineEmits<{
  select: [id: string]
  'open-unread': [id: string]
}>()

const slots = useSlots()

const t = computed(() => projectListTexts(props.locale, props.texts))

const has = (column: ProjectListColumn): boolean => props.columns.includes(column)

// A slot that renders nothing for a row (every `v-if` in it is false) must
// not leave an empty line with its own margin in the row.
const isEmpty = (nodes: VNode[]): boolean =>
  nodes.every((node) => {
    if (node.type === Comment) {
      return true
    }

    if (node.type === Text) {
      return String(node.children ?? '').trim() === ''
    }

    return node.type === Fragment && Array.isArray(node.children) && isEmpty(node.children as VNode[])
  })

const slotHasContent = (name: 'row-badges' | 'row-footer', row: ProjectListRow): boolean => {
  const slot = slots[name]

  return slot !== undefined && !isEmpty(slot({ row }))
}

const showMarks = (row: ProjectListRow): boolean =>
  row.chips.length > 0 || (row.tags?.length ?? 0) > 0 || row.unread !== null || slotHasContent('row-badges', row)

const showFooter = (row: ProjectListRow): boolean => {
  if (row.assignee !== null) {
    return true
  }

  return slots['row-footer'] !== undefined ? slotHasContent('row-footer', row) : has('lastActivity') && row.lastActivity !== ''
}
</script>

<template>
  <button
    v-for="row in props.rows"
    :key="row.id"
    class="nk-project-item"
    :class="{
      'nk-project-item--selected': row.id === props.selectedId,
      'nk-project-item--attention': row.attention,
    }"
    data-testid="project-item"
    type="button"
    @click="emit('select', row.id)"
  >
    <div class="nk-project-item-row">
      <span class="nk-project-item-title" :class="{ 'nk-project-item-title--placeholder': row.titlePlaceholder }">
        <span v-if="row.attention && row.attentionLabel" class="d-sr-only">
          {{ row.attentionLabel }}
        </span>
        {{ row.title }}
      </span>
      <span v-if="has('value')" class="nk-project-item-value">{{ row.value }}</span>
    </div>

    <div v-if="row.customer" class="nk-project-item-customer">
      {{ row.customer }}
    </div>

    <div v-if="showMarks(row)" class="nk-project-item-tags">
      <NkStatusChip
        v-for="(chip, index) in row.chips"
        :key="index"
        :data-testid="chip.testId"
        :label="chip.label"
        size="sm"
        :tone="chip.tone"
      />
      <v-chip v-for="tag in row.tags ?? []" :key="tag" class="nk-project-item-tag" size="x-small" variant="tonal">
        {{ tag }}
      </v-chip>
      <!-- The count: a filled speech bubble with the number inside. A click
           on the bubble goes straight to what it counts (SIGN-1630); the rest
           of the row opens the project. -->
      <span
        v-if="row.unread"
        role="button"
        tabindex="0"
        class="nk-project-item-badge nk-project-item-badge--unread"
        data-testid="project-item-unread"
        :aria-label="row.unread.title"
        :title="row.unread.title"
        @click.stop="emit('open-unread', row.id)"
        @keydown.enter.stop.prevent="emit('open-unread', row.id)"
        @keydown.space.stop.prevent="emit('open-unread', row.id)"
      >
        <svg aria-hidden="true" class="nk-project-item-badge-bubble" viewBox="4 4 17 17.5">
          <path d="M6 4h13a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H10l-6 4.5V6a2 2 0 0 1 2-2z" fill="currentColor" />
        </svg>
        <span class="nk-project-item-badge-count">{{ row.unread.count }}</span>
      </span>
      <slot name="row-badges" :row="row" />
    </div>

    <!-- The app's own lines, or — only for an app that gives none — the address. Never both: a slot that
         shows nothing for a row must not bring the address back (Vue would, with fallback content). -->
    <slot v-if="$slots['row-lines']" name="row-lines" :row="row" />
    <div v-else-if="has('address') && row.address" class="nk-project-item-customer">
      {{ row.address }}
    </div>

    <div v-if="showFooter(row)" class="nk-project-item-footer">
      <slot v-if="$slots['row-footer']" name="row-footer" :row="row" />
      <div v-else-if="has('lastActivity') && row.lastActivity" class="nk-project-item-meta">
        <span>{{ row.lastActivity }}</span>
      </div>

      <v-chip
        v-if="row.assignee"
        class="nk-project-item-assignee"
        prepend-icon="mdi-account-outline"
        size="x-small"
        :title="row.assignee.name || t.columns.assignee"
        variant="tonal"
      >
        {{ row.assignee.label }}
      </v-chip>
    </div>
  </button>
</template>

<style scoped>
.nk-project-item {
  background: rgb(var(--v-theme-surface));
  border: 1px solid var(--nk-surface-border);
  border-radius: var(--nk-radius-md, 10px);
  cursor: pointer;
  display: block;
  flex-shrink: 0;
  font: inherit;
  padding: 15px 16px;
  /* Anchors absolutely positioned content (the screen reader text of a row
     that needs attention) in the row itself, so it follows the list's
     scrolling instead of stretching the app shell (SIGN-323). */
  position: relative;
  text-align: left;
  width: 100%;
}

/* The attention mark (SIGN-270): a stripe in the row's left edge, in one
   colour. The screen reader text is in the template. */
.nk-project-item--attention {
  border-left: 3px solid var(--nk-attention);
}

.nk-project-item--selected {
  /* A chosen row = the marking surface (cold tar tint) with the same hairline
     as the other rows — the fill alone says «chosen» (SIGN-690). */
  background: var(--nk-surface-soft-accent);
  border-color: var(--nk-surface-border);
}

.nk-project-item:hover:not(.nk-project-item--selected) {
  border-color: var(--nk-text-secondary);
}

.nk-project-item-row {
  align-items: baseline;
  display: flex;
  gap: 12px;
  justify-content: space-between;
}

.nk-project-item-title {
  font-size: 0.95rem;
  font-weight: 700;
}

/* A reserve title (customer name, project number): muted, but not italic —
   it carries information, not an absence. */
.nk-project-item-title--placeholder {
  color: var(--nk-text-secondary);
  font-weight: 600;
}

.nk-project-item-customer {
  color: var(--nk-text-secondary);
  font-size: 0.8rem;
  margin-top: 2px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.nk-project-item-value {
  /* The amount is profit, and that is the job of the lime family — not the
     action colour (SIGN-690). */
  color: var(--nk-success);
  font-size: 0.9rem;
  font-weight: 700;
  white-space: nowrap;
}

.nk-project-item-tags {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
}

/* Tags and categories are «muted» (mauve tint, SIGN-604), not primary tonal. */
.nk-project-item-tag.v-chip {
  background: var(--nk-muted-soft);
  color: var(--nk-on-muted-soft);
}

.nk-project-item-tag.v-chip :deep(.v-chip__underlay) {
  display: none;
}

.nk-project-item-tag {
  font-size: 0.62rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

/* The bottom line: the latest to the left, who is responsible at the bottom right. */
.nk-project-item-footer {
  align-items: center;
  display: flex;
  gap: 8px;
  margin-top: 8px;
  min-width: 0;
}

.nk-project-item-meta {
  flex: 1;
}

.nk-project-item-assignee {
  flex-shrink: 0;
  margin-left: auto;
  max-width: 130px;
}

/* The count: a filled speech bubble in the attention colour, with the number
   inside. The bubble is top-aligned with the chips; the tail sticks out
   below. The viewBox is cropped to the drawing, so the top of the box is the
   top of the bubble. */
.nk-project-item-badge {
  align-self: flex-start;
  color: var(--nk-attention);
  display: inline-flex;
  flex-shrink: 0;
  height: 20px;
  position: relative;
  width: 19px;
}

/* The bubble is a shortcut (SIGN-1630). The hit area is widened invisibly
   around it, so it is easy to hit with a thumb. */
.nk-project-item-badge--unread {
  cursor: pointer;
}

.nk-project-item-badge--unread:focus-visible {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: 2px;
}

.nk-project-item-badge--unread::after {
  content: '';
  inset: -10px -4px;
  position: absolute;
}

.nk-project-item-badge-bubble {
  height: 100%;
  width: 100%;
}

/* Centred in the BODY of the bubble (y 4–17 in the cropped viewBox) — the
   tail at the bottom must not pull the number down. */
.nk-project-item-badge-count {
  color: rgb(var(--v-theme-surface));
  font-size: 0.54rem;
  font-weight: 700;
  left: 50%;
  line-height: 1;
  position: absolute;
  top: 37%;
  transform: translate(-50%, -50%);
}

.nk-project-item-meta {
  align-items: center;
  color: var(--nk-text-secondary);
  display: flex;
  font-size: 0.78rem;
  gap: 6px;
  min-width: 0;
}

.nk-project-item-meta span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
