<script setup lang="ts">
import { computed, useSlots } from 'vue'
import { useDisplay } from 'vuetify'
import NkEmptyState from '../components/NkEmptyState.vue'
import NkListPane from '../components/NkListPane.vue'
import {
  PROJECT_LIST_VIEW_DEFAULT,
  PROJECT_LIST_VIEWS,
  type ProjectListColumn,
  type ProjectListFilterOption,
  type ProjectListRow,
  type ProjectListSortOption,
  type ProjectListView,
} from './projectList'
import ProjectListCards from './ProjectListCards.vue'
import ProjectListRows from './ProjectListRows.vue'
import ProjectListTable from './ProjectListTable.vue'
import { projectListTexts, type ProjectListTextOverrides } from './projectListTexts'

/**
 * The project list (SIGN-2048): ONE list for every app that shows the
 * company's projects, so a project looks the same in Sign and in Sketch.
 * Built on `NkListPane` (the title and the actions, the search with the sort
 * menu and the view switch beside it, the filter chips under it) as a page of
 * its own in full width (`list-first`): the list is hidden — but stays
 * mounted — while a project is open (`detailOpen`).
 *
 * The list is shown as cards with a picture, or as a list: a table from
 * `md` up, rows below. Which one is the person's own choice (`view`); the
 * app stores it.
 *
 * The app owns the data and every choice: it gives the rows it wants shown
 * (already searched, filtered and sorted), the columns, the filters and the
 * sort choices, and hears what the person did. The component owns the
 * geometry, the tones and the texts that are the same in every app.
 *
 * Slots: `#actions` («Ny …»), `#toolbar` (replaces the filter chips),
 * `#body` (replaces the whole list: loading, error, no access), `#empty`
 * (the company has no projects), `#no-matches`, `#row-badges="{ row }"`,
 * `#row-lines="{ row }"` and `#row-footer="{ row }"` (the product's own
 * content in the narrow rows) and `#footer`.
 */
const props = withDefaults(
  defineProps<{
    title: string
    /** The user's language; the texts that are the same in every app come from the package. */
    locale?: string | null
    /** The app's own wording for some of those texts. */
    texts?: ProjectListTextOverrides | null
    /** The projects to show — already searched, filtered and in order. */
    rows: ProjectListRow[]
    /** Cards or list; the owner stores the choice. */
    view?: ProjectListView
    /** The columns of the table (after the title). */
    columns: readonly ProjectListColumn[]
    /** The search text (`v-model:search`). Without `searchPlaceholder` there is no search field. */
    search?: string
    searchPlaceholder?: string
    /** Extra attributes for the search field, laid over `NK_SEARCH_FIELD_ATTRS`. */
    searchFieldAttrs?: Record<string, unknown>
    /** The sort choices. The menu is shown only with two or more. */
    sorts?: readonly ProjectListSortOption[]
    sort?: string
    /** The name of the sort button, with the chosen order in it («Sorter prosjekter · Sist aktivitet øverst»). */
    sortLabel?: string
    /** The filter chips under the search field. */
    filters?: readonly ProjectListFilterOption[]
    filter?: string
    /** The row marked as chosen in the narrow rows. */
    selectedId?: string
    /** A project is open: the list is hidden, but stays mounted. */
    detailOpen?: boolean
    /** The company has no projects at all (as opposed to none after search or filter). */
    empty?: boolean
  }>(),
  {
    locale: undefined,
    texts: undefined,
    view: undefined,
    search: '',
    searchPlaceholder: '',
    searchFieldAttrs: () => ({}),
    sorts: () => [],
    sort: undefined,
    sortLabel: '',
    filters: () => [],
    filter: undefined,
    selectedId: undefined,
    detailOpen: false,
    empty: false,
  },
)

const emit = defineEmits<{
  select: [id: string]
  /** A click on the count mark of a project. */
  'open-unread': [id: string]
  'update:search': [value: string]
  'update:view': [view: ProjectListView]
  'update:sort': [sort: string]
  'update:filter': [filter: string]
  /** «Nullstill filter» in the no-match state: the owner takes away the search and the filter. */
  reset: []
}>()

const slots = useSlots()

const t = computed(() => projectListTexts(props.locale, props.texts))

// The view (SIGN-1889): cards with a picture is the default, the list is a
// choice. The list is a table where there is room, and rows on mobile.
const activeView = computed<ProjectListView>(() => props.view ?? PROJECT_LIST_VIEW_DEFAULT)
const { smAndDown } = useDisplay()
const bodyView = computed<'cards' | 'table' | 'rows'>(() => {
  if (activeView.value === 'cards') {
    return 'cards'
  }

  return smAndDown.value ? 'rows' : 'table'
})

const VIEW_ICONS: Record<ProjectListView, string> = {
  cards: 'mdi-view-grid-outline',
  list: 'mdi-format-list-bulleted',
}

const hasSortMenu = computed(() => props.sorts.length >= 2)
const activeSort = computed(() => props.sorts.find((sort) => sort.value === props.sort) ?? props.sorts[0])

const hasToolbar = computed(() => Boolean(slots.toolbar) || props.filters.length > 0)
</script>

<template>
  <NkListPane
    class="nk-project-list"
    :detail-open="props.detailOpen"
    heading-tag="h1"
    list-first
    :search="props.search"
    :search-field-attrs="props.searchFieldAttrs"
    :search-placeholder="props.searchPlaceholder"
    :title="props.title"
    @update:search="emit('update:search', $event)"
  >
    <template v-if="$slots.actions" #actions>
      <slot name="actions" />
    </template>

    <template #search-append>
      <!-- The order is the person's choice (SIGN-1832); the owner stores it. -->
      <v-menu v-if="hasSortMenu" location="bottom end">
        <template #activator="{ props: menuProps }">
          <v-btn
            v-bind="menuProps"
            :aria-label="props.sortLabel"
            class="nk-project-sort-btn"
            data-testid="project-list-sort"
            icon="mdi-sort-variant"
            size="small"
            variant="text"
          >
            <v-icon icon="mdi-sort-variant" />
            <v-tooltip activator="parent" location="bottom">{{ activeSort?.title }}</v-tooltip>
          </v-btn>
        </template>
        <v-list :aria-label="t.sortMenu" density="comfortable">
          <v-list-item
            v-for="option in props.sorts"
            :key="option.value"
            :active="option.value === activeSort?.value"
            :aria-selected="option.value === activeSort?.value"
            :data-testid="`project-list-sort-${option.value}`"
            role="option"
            :subtitle="option.subtitle"
            :title="option.title"
            @click="emit('update:sort', option.value)"
          >
            <template #append>
              <v-icon v-if="option.value === activeSort?.value" icon="mdi-check" size="18" />
            </template>
          </v-list-item>
        </v-list>
      </v-menu>

      <!-- Two icons switch between cards with a picture and a list (SIGN-1889). -->
      <div :aria-label="t.views.label" class="nk-project-view-toggle" role="group">
        <button
          v-for="view in PROJECT_LIST_VIEWS"
          :key="view"
          :aria-label="t.views[view]"
          :aria-pressed="view === activeView"
          class="nk-project-view-btn"
          :class="{ 'nk-project-view-btn--active': view === activeView }"
          :data-testid="`project-list-view-${view}`"
          type="button"
          @click="emit('update:view', view)"
        >
          <v-icon aria-hidden="true" :icon="VIEW_ICONS[view]" size="18" />
          <v-tooltip activator="parent" location="bottom">{{ t.views[view] }}</v-tooltip>
        </button>
      </div>
    </template>

    <template v-if="hasToolbar" #toolbar>
      <slot name="toolbar">
        <v-chip
          v-for="option in props.filters"
          :key="option.value"
          :aria-pressed="props.filter === option.value"
          :class="{ 'nk-project-filter--active': props.filter === option.value }"
          :data-testid="`project-list-filter-${option.value}`"
          link
          role="button"
          size="small"
          variant="tonal"
          @click="emit('update:filter', option.value)"
        >
          {{ option.label }}
        </v-chip>
      </slot>
    </template>

    <div
      class="nk-project-items"
      :class="{ 'nk-project-items--wide': !$slots.body && !props.empty && props.rows.length > 0 && bodyView !== 'rows' }"
    >
      <!-- The app's own state instead of the list: loading, an error, no access. -->
      <slot v-if="$slots.body" name="body" />

      <!-- The company has no projects: the app says what to do first. -->
      <slot v-else-if="props.empty" name="empty" />

      <!-- Nothing after search or filter: the compact shared empty state with a reset. -->
      <slot v-else-if="props.rows.length === 0" name="no-matches">
        <NkEmptyState :description="t.noMatchesDescription" icon="mdi-magnify" size="compact" :title="t.noMatchesTitle">
          <template #actions>
            <v-btn data-testid="project-list-reset" prepend-icon="mdi-restore" size="small" variant="tonal" @click="emit('reset')">
              {{ t.reset }}
            </v-btn>
          </template>
        </NkEmptyState>
      </slot>

      <!-- Cards with a picture (the default) or a table (SIGN-1889). -->
      <ProjectListCards
        v-else-if="bodyView === 'cards'"
        :locale="props.locale"
        :rows="props.rows"
        :texts="props.texts"
        @open-unread="emit('open-unread', $event)"
        @select="emit('select', $event)"
      />
      <ProjectListTable
        v-else-if="bodyView === 'table'"
        :columns="props.columns"
        :locale="props.locale"
        :rows="props.rows"
        :texts="props.texts"
        @open-unread="emit('open-unread', $event)"
        @select="emit('select', $event)"
      />

      <!-- The list on mobile: rows. -->
      <ProjectListRows
        v-else
        :columns="props.columns"
        :locale="props.locale"
        :rows="props.rows"
        :selected-id="props.selectedId"
        :texts="props.texts"
        @open-unread="emit('open-unread', $event)"
        @select="emit('select', $event)"
      >
        <template v-if="$slots['row-badges']" #row-badges="{ row }">
          <slot name="row-badges" :row="row" />
        </template>
        <template v-if="$slots['row-lines']" #row-lines="{ row }">
          <slot name="row-lines" :row="row" />
        </template>
        <template v-if="$slots['row-footer']" #row-footer="{ row }">
          <slot name="row-footer" :row="row" />
        </template>
      </ProjectListRows>
    </div>

    <template v-if="$slots.footer" #footer>
      <slot name="footer" />
    </template>
  </NkListPane>
</template>

<style scoped>
.nk-project-sort-btn {
  color: var(--nk-text-secondary);
  flex-shrink: 0;
}

/* The view switch (SIGN-1889): two icons in one soft surface; the chosen one
   stands on the card surface in the action colour. */
.nk-project-view-toggle {
  background: rgb(var(--v-theme-surface-soft));
  border-radius: var(--nk-radius-sm);
  display: flex;
  flex-shrink: 0;
  padding: 2px;
}

.nk-project-view-btn {
  align-items: center;
  background: transparent;
  border: 0;
  border-radius: calc(var(--nk-radius-sm) - 2px);
  color: var(--nk-text-secondary);
  cursor: pointer;
  display: flex;
  height: 30px;
  justify-content: center;
  padding: 0;
  width: 32px;
}

.nk-project-view-btn--active {
  background: rgb(var(--v-theme-surface));
  box-shadow: 0 0 0 1px var(--nk-surface-border);
  color: rgb(var(--v-theme-primary));
}

.nk-project-view-btn:focus-visible {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: 1px;
}

/* The chosen filter stands on the marking surface (cold tar tint) with ink
   text, never filled in the action colour — that colour is for actions
   (SIGN-690). */
.v-chip.nk-project-filter--active {
  background: var(--nk-surface-soft-accent);
  color: var(--nk-text-primary);
  font-weight: 600;
}

.v-chip.nk-project-filter--active :deep(.v-chip__underlay) {
  display: none;
}

/* Every project is a card of its own with air between, on a soft background
   (SIGN-270) — a clearer division between the projects than a dividing line. */
.nk-project-items {
  background: rgb(var(--v-theme-surface-soft));
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px 12px;
}

/* The cards and the table have their own air (SIGN-1889). */
.nk-project-items--wide {
  display: block;
  padding: 0;
}
</style>
