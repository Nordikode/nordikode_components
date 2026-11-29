<script setup lang="ts">
import { computed } from 'vue'
import NkStatusChip from '../components/NkStatusChip.vue'
import { PROJECT_LIST_COLUMNS, type ProjectListColumn, type ProjectListRow } from './projectList'
import { projectListTexts, type ProjectListTextOverrides } from './projectListTexts'

/**
 * The project list as a table on wide screens (SIGN-1889, shared since
 * SIGN-2048): for those who have many projects and want to see them close
 * together. The project's name is the link to the project; the whole row can
 * be clicked too.
 */
const props = defineProps<{
  rows: ProjectListRow[]
  /**
   * The columns after the project's title. They are always shown in the
   * order of `PROJECT_LIST_COLUMNS`; the app chooses which (the value column
   * only for those who may see the economy, SIGN-1087).
   */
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

const t = computed(() => projectListTexts(props.locale, props.texts))

const shown = computed(() => PROJECT_LIST_COLUMNS.filter((column) => props.columns.includes(column)))
</script>

<template>
  <div class="nk-project-table-wrap">
    <table class="nk-project-table" data-testid="project-list-table">
      <thead>
        <tr>
          <th scope="col">{{ t.columns.project }}</th>
          <th
            v-for="column in shown"
            :key="column"
            :class="[`nk-project-table-col--${column}`, { 'nk-project-table-num': column === 'value' }]"
            scope="col"
          >
            {{ t.columns[column] }}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in props.rows" :key="row.id" class="nk-project-table-row" data-testid="project-table-row" @click="emit('select', row.id)">
          <th class="nk-project-table-project" scope="row">
            <button
              class="nk-project-table-title"
              :class="{ 'nk-project-table-title--placeholder': row.titlePlaceholder }"
              type="button"
              @click.stop="emit('select', row.id)"
            >
              {{ row.title }}
            </button>
            <button
              v-if="row.unread"
              :aria-label="row.unread.title"
              class="nk-project-table-unread"
              data-testid="project-table-unread"
              :title="row.unread.title"
              type="button"
              @click.stop="emit('open-unread', row.id)"
            >
              {{ row.unread.count }}
            </button>
          </th>
          <template v-for="column in shown" :key="column">
            <td v-if="column === 'customer'">{{ row.customer }}</td>
            <td v-else-if="column === 'address'" class="nk-project-table-muted">{{ row.address }}</td>
            <td v-else-if="column === 'status'">
              <span class="nk-project-table-chips">
                <NkStatusChip
                  v-for="(chip, index) in row.chips"
                  :key="index"
                  :data-testid="chip.testId"
                  :label="chip.label"
                  size="sm"
                  :tone="chip.tone"
                />
              </span>
            </td>
            <td v-else-if="column === 'lastActivity'" class="nk-project-table-muted nk-project-table-nowrap">{{ row.lastActivity }}</td>
            <td v-else-if="column === 'assignee'" class="nk-project-table-muted" :title="row.assignee?.name">{{ row.assignee?.label }}</td>
            <td v-else-if="column === 'value'" class="nk-project-table-num">{{ row.value }}</td>
          </template>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.nk-project-table-wrap {
  padding: calc(var(--nk-space-unit) * 2) calc(var(--nk-space-unit) * 3) calc(var(--nk-space-unit) * 3);
}

.nk-project-table {
  background: rgb(var(--v-theme-surface));
  border: 1px solid var(--nk-surface-border);
  border-collapse: separate;
  border-radius: var(--nk-radius-md);
  border-spacing: 0;
  font-size: 0.85rem;
  overflow: hidden;
  table-layout: fixed;
  width: 100%;
}

.nk-project-table th,
.nk-project-table td {
  border-bottom: 1px solid var(--nk-surface-border);
  overflow: hidden;
  padding: calc(var(--nk-space-unit) * 1.5) var(--nk-space-unit);
  text-align: left;
  text-overflow: ellipsis;
  vertical-align: middle;
  white-space: nowrap;
}

/* The rows have more air than the column head, so the projects are easy to tell apart. */
.nk-project-table tbody th,
.nk-project-table tbody td {
  padding-bottom: calc(var(--nk-space-unit) * 2.25);
  padding-top: calc(var(--nk-space-unit) * 2.25);
}

.nk-project-table th:first-child,
.nk-project-table td:first-child {
  padding-left: calc(var(--nk-space-unit) * 2);
}

.nk-project-table th:last-child,
.nk-project-table td:last-child {
  padding-right: calc(var(--nk-space-unit) * 2);
}

.nk-project-table tbody tr:last-child th,
.nk-project-table tbody tr:last-child td {
  border-bottom: 0;
}

.nk-project-table thead th {
  background: rgb(var(--v-theme-surface-soft));
  color: var(--nk-text-secondary);
  font-size: 0.7rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

/* The columns from the lab: the project gets the room that is left, customer
   and address a share, and the rest are wide enough for their content. Each
   column carries its own width, so an app that leaves a column out keeps the
   widths of the others. */
.nk-project-table thead th.nk-project-table-col--customer { width: 16%; }
.nk-project-table thead th.nk-project-table-col--address { width: 20%; }
.nk-project-table thead th.nk-project-table-col--status { width: 180px; }
.nk-project-table thead th.nk-project-table-col--lastActivity { width: 150px; }
.nk-project-table thead th.nk-project-table-col--assignee { width: 130px; }
.nk-project-table thead th.nk-project-table-col--value { width: 140px; }

.nk-project-table-row {
  cursor: pointer;
}

.nk-project-table-row:hover th,
.nk-project-table-row:hover td {
  background: rgb(var(--v-theme-surface-soft));
}

.nk-project-table-project {
  font-weight: 400;
}

.nk-project-table-title {
  background: none;
  border: 0;
  color: inherit;
  cursor: pointer;
  font: inherit;
  font-weight: 700;
  max-width: 100%;
  overflow: hidden;
  padding: 0;
  text-align: left;
  text-overflow: ellipsis;
  vertical-align: middle;
  white-space: nowrap;
}

.nk-project-table-title--placeholder {
  color: var(--nk-text-secondary);
  font-weight: 600;
}

.nk-project-table-title:focus-visible,
.nk-project-table-unread:focus-visible {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: 2px;
}

.nk-project-table-unread {
  background: var(--nk-attention);
  border: 0;
  border-radius: var(--nk-radius-pill);
  color: var(--nk-on-attention);
  cursor: pointer;
  font: inherit;
  font-size: 0.7rem;
  font-variant-numeric: tabular-nums;
  font-weight: 700;
  line-height: 1.5;
  margin-left: 6px;
  padding: 1px 7px;
  vertical-align: middle;
}

.nk-project-table-chips {
  display: inline-flex;
  gap: 6px;
}

.nk-project-table-muted {
  color: var(--nk-text-secondary);
}

.nk-project-table-nowrap {
  white-space: nowrap;
}

.nk-project-table-num {
  font-variant-numeric: tabular-nums;
  text-align: right !important;
}
</style>
