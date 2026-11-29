import type { NkStatusChipTone } from './index'

/**
 * `@nordikode/components/project-list` (SIGN-2048): ONE project list — cards
 * with a picture, a table and narrow rows under one list head — for every
 * app that shows the company's projects (Sign, Sketch). The apps own their
 * data; a product's own vocabulary comes in as `chips` and through slots.
 *
 * This file is maintained by hand, like `index.d.ts` and `floor-plan.d.ts`:
 * the build does not write it. It is checked, though — `npm run type-check`
 * fails when the values declared here are not the ones `src/project-list`
 * exports (`src/project-list/declarations.check.ts`). A type changed in the
 * source is changed here in the same pull request.
 */

/* ---------- The rows and the rules (src/project-list/projectList.ts) ---------- */

/** A chip on the project — the product's own vocabulary (Sign: the project status, «Eksempel»). */
export interface ProjectListChip {
  label: string
  tone: NkStatusChipTone
  /** Set as `data-testid` on the chip. */
  testId?: string
}

/** The picture on the project card: a signed, short-lived link straight to the storage (SIGN-1214), and what it shows. */
export interface ProjectListCover {
  url: string
  kind: 'photo' | 'video' | 'street_view'
}

/**
 * What one row or card in the project list shows. The app works it out once,
 * so the cards, the table and the rows show the same title, customer and
 * marks — only the shape differs.
 */
export interface ProjectListRow {
  id: string
  title: string
  /** The title is a reserve (customer name, project number), not the project's own. */
  titlePlaceholder: boolean
  /** The customer's name; empty when the project has none (or the title already carries it). */
  customer: string
  address: string
  /** The product's own chips. An app without any gives an empty list. */
  chips: ProjectListChip[]
  /** Last activity as relative time in the user's language; empty without a timestamp. */
  lastActivity: string
  assignee: { name: string; label: string } | null
  /** A formatted amount; shown only with the `value` column. */
  value: string
  /** The count mark on the project (Sign: unread messages). A click on it says `open-unread`. */
  unread: { count: number; title: string } | null
  cover: ProjectListCover | null
  /** The row needs someone's eye: a stripe on the row in the narrow list. */
  attention?: boolean
  /** What the stripe means, for screen readers. */
  attentionLabel?: string
  /** Free tags, shown in the narrow list. */
  tags?: string[]
}

/** The columns of the table, in the order they are shown. The project's title is always first. */
export declare const PROJECT_LIST_COLUMNS: readonly ["customer", "address", "status", "lastActivity", "assignee", "value"]
export type ProjectListColumn = (typeof PROJECT_LIST_COLUMNS)[number]

/**
 * How the list is shown is the person's own choice and follows the account
 * as a UI preference (SIGN-1889): cards with a picture (the default, also
 * for a new user) or a list — a table on wide screens, rows on narrow ones.
 */
export declare const PROJECT_LIST_VIEWS: readonly ["cards", "list"]
export type ProjectListView = (typeof PROJECT_LIST_VIEWS)[number]
export declare const PROJECT_LIST_VIEW_DEFAULT: ProjectListView
export declare const isProjectListView: (value: unknown) => value is ProjectListView

/** One choice in the sort menu. The app owns the choices and their texts. */
export interface ProjectListSortOption {
  value: string
  title: string
  subtitle?: string
}

/** One filter chip under the search field. The app owns the filters and their texts. */
export interface ProjectListFilterOption {
  value: string
  label: string
}

/**
 * The projects with the latest activity first. Stable: projects with the
 * same instant, and projects without one (last), keep the server's order.
 */
export declare const sortProjectsByActivity: <T>(projects: readonly T[], activityAt: (project: T) => string | null | undefined) => T[]

/**
 * Whether the search text is found in what the project is known by (title,
 * address, customer, tags …). An empty search matches everything.
 */
export declare const projectMatchesSearch: (fields: ReadonlyArray<string | null | undefined>, search: string) => boolean

/**
 * «2 d. siden» / «2 days ago»: how long since something happened, written
 * the way the user's language writes it. Days, else hours, else minutes.
 * Empty for an instant that does not exist.
 */
export declare const formatProjectRelativeTime: (isoDate: string | null | undefined, locale: string) => string

/**
 * The project's address the way the project service reads it (SIGN-1926):
 * the project's own address, otherwise the one the customer gave in the
 * intake. Takes the project's metadata as the API gives it (a JSON text) or
 * already parsed.
 */
export declare const projectAddressFrom: (metadata: unknown) => string

/* ---------- The texts (src/project-list/projectListTexts.ts) ---------- */

/** The texts of the project list — one file per language in the package. */
export interface ProjectListTexts {
  /** The view switch by the search field. */
  views: { label: string; cards: string; list: string }
  /** The name of the sort menu, for screen readers. */
  sortMenu: string
  /** The column heads of the table. `project` is the title column. */
  columns: Record<'project' | ProjectListColumn, string>
  /** The pin on a card whose picture is the street view of the address. */
  streetView: string
  /** The address line on a card without an address. */
  noAddress: string
  noMatchesTitle: string
  noMatchesDescription: string
  /** The button that takes away the search and the filter. */
  reset: string
}

/** Texts an app replaces with its own wording; whatever is left out comes from the package. */
export type ProjectListTextOverrides = Partial<Omit<ProjectListTexts, 'views' | 'columns'>> & {
  views?: Partial<ProjectListTexts['views']>
  columns?: Partial<ProjectListTexts['columns']>
}

/** The texts in the user's language, with the source language as the reserve and the app's own wording on top. */
export declare const projectListTexts: (locale?: string | null, overrides?: ProjectListTextOverrides | null) => ProjectListTexts

/* ---------- The components ---------- */

type ProjectListWithSlots<T, S> = T & {
  new (): {
    $slots: S
  }
}

type ProjectListRowEmits = {
  select: (id: string) => any
  'open-unread': (id: string) => any
}

type ProjectListRowListeners = Readonly<{
  onSelect?: ((id: string) => any) | undefined
  'onOpen-unread'?: ((id: string) => any) | undefined
}>

type ProjectListPaneProps = {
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
}

type ProjectListPaneSlots = {
  /** «Ny …» and other actions in the title row. */
  actions?: (props: {}) => any
  /** Replaces the filter chips. */
  toolbar?: (props: {}) => any
  /** Replaces the whole list: loading, an error, no access. */
  body?: (props: {}) => any
  /** The company has no projects. */
  empty?: (props: {}) => any
  /** Replaces the shared «no projects match» state. */
  'no-matches'?: (props: {}) => any
  /** Narrow rows: marks after the count mark. */
  'row-badges'?: (props: { row: ProjectListRow }) => any
  /** Narrow rows: lines under the chips (default: the address). */
  'row-lines'?: (props: { row: ProjectListRow }) => any
  /** Narrow rows: the text at the bottom left (default: the last activity). */
  'row-footer'?: (props: { row: ProjectListRow }) => any
  /** Stands fixed under the list. */
  footer?: (props: {}) => any
}

/**
 * The project list: the list head (`NkListPane`, `list-first`) with search,
 * sort menu, view switch and filter chips, and the projects as cards, a
 * table (from `md` up) or rows. The app gives the rows already searched,
 * filtered and in order, and hears `select`, `open-unread`, `update:search`,
 * `update:view`, `update:sort`, `update:filter` and `reset`.
 */
export declare const ProjectListPane: ProjectListWithSlots<
  import("vue").DefineComponent<ProjectListPaneProps, {}, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    select: (id: string) => any
    "update:search": (value: string) => any
    reset: () => any
    "open-unread": (id: string) => any
    "update:view": (view: "list" | "cards") => any
    "update:sort": (sort: string) => any
    "update:filter": (filter: string) => any
  }, string, import("vue").PublicProps, Readonly<ProjectListPaneProps> & Readonly<{
    onSelect?: ((id: string) => any) | undefined
    "onUpdate:search"?: ((value: string) => any) | undefined
    onReset?: (() => any) | undefined
    "onOpen-unread"?: ((id: string) => any) | undefined
    "onUpdate:view"?: ((view: "list" | "cards") => any) | undefined
    "onUpdate:sort"?: ((sort: string) => any) | undefined
    "onUpdate:filter"?: ((filter: string) => any) | undefined
  }>, {
    search: string
    filter: string
    view: ProjectListView
    sort: string
    searchPlaceholder: string
    searchFieldAttrs: Record<string, unknown>
    detailOpen: boolean
    filters: readonly ProjectListFilterOption[]
    texts: ProjectListTextOverrides | null
    locale: string | null
    selectedId: string
    sorts: readonly ProjectListSortOption[]
    sortLabel: string
    empty: boolean
  }, {}, {}, {}, string, import("vue").ComponentProvideOptions, false, {}, any>,
  ProjectListPaneSlots
>

type ProjectListCardsProps = {
  rows: ProjectListRow[]
  /** The user's language; the texts come from the package. */
  locale?: string | null
  /** The app's own wording for some of the texts. */
  texts?: ProjectListTextOverrides | null
}

/** The projects as cards with a picture (the project's own, else the street view with a pin, else a house). */
export declare const ProjectListCards: import("vue").DefineComponent<ProjectListCardsProps, {}, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, ProjectListRowEmits, string, import("vue").PublicProps, Readonly<ProjectListCardsProps> & ProjectListRowListeners, {}, {}, {}, {}, string, import("vue").ComponentProvideOptions, false, {}, any>

type ProjectListTableProps = {
  rows: ProjectListRow[]
  /** The columns after the project's title, always shown in the order of `PROJECT_LIST_COLUMNS`. */
  columns: readonly ProjectListColumn[]
  /** The user's language; the texts come from the package. */
  locale?: string | null
  /** The app's own wording for some of the texts. */
  texts?: ProjectListTextOverrides | null
}

/** The projects as a table for wide screens. */
export declare const ProjectListTable: import("vue").DefineComponent<ProjectListTableProps, {}, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, ProjectListRowEmits, string, import("vue").PublicProps, Readonly<ProjectListTableProps> & ProjectListRowListeners, {}, {}, {}, {}, string, import("vue").ComponentProvideOptions, false, {}, any>

type ProjectListRowsProps = {
  rows: ProjectListRow[]
  /** The row marked as chosen. */
  selectedId?: string
  /** The app's columns: the value, the address and the last activity are shown only when their column is asked for. */
  columns: readonly ProjectListColumn[]
  /** The user's language; the texts come from the package. */
  locale?: string | null
  /** The app's own wording for some of the texts. */
  texts?: ProjectListTextOverrides | null
}

type ProjectListRowsSlots = {
  'row-badges'?: (props: { row: ProjectListRow }) => any
  'row-lines'?: (props: { row: ProjectListRow }) => any
  'row-footer'?: (props: { row: ProjectListRow }) => any
}

/** The projects as rows for narrow screens. Renders the rows only — the surface around them is the pane's. */
export declare const ProjectListRows: ProjectListWithSlots<
  import("vue").DefineComponent<ProjectListRowsProps, {}, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, ProjectListRowEmits, string, import("vue").PublicProps, Readonly<ProjectListRowsProps> & ProjectListRowListeners, {}, {}, {}, {}, string, import("vue").ComponentProvideOptions, false, {}, any>,
  ProjectListRowsSlots
>
