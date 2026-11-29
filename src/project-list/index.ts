/**
 * `@nordikode/components/project-list` (SIGN-2048): ONE project list — cards
 * with a picture, a table and narrow rows under one list head — for every
 * app that shows the company's projects. Projects are shared by the
 * products (Sign, Time, Sketch), so they look the same whichever app the
 * person is in.
 *
 * The apps own their data: the query, what a licence lets them read, the
 * realtime subscription and the mapping to `ProjectListRow`. A product's own
 * vocabulary (Sign's project status) comes in as `chips`, and its own
 * content in the narrow rows through slots. The texts that are the same in
 * every app live here, one file per language.
 */
export { default as ProjectListPane } from './ProjectListPane.vue'
export { default as ProjectListCards } from './ProjectListCards.vue'
export { default as ProjectListTable } from './ProjectListTable.vue'
export { default as ProjectListRows } from './ProjectListRows.vue'

export {
  PROJECT_LIST_COLUMNS,
  PROJECT_LIST_VIEW_DEFAULT,
  PROJECT_LIST_VIEWS,
  formatProjectRelativeTime,
  isProjectListView,
  projectAddressFrom,
  projectMatchesSearch,
  sortProjectsByActivity,
} from './projectList'
export type {
  ProjectListChip,
  ProjectListColumn,
  ProjectListCover,
  ProjectListFilterOption,
  ProjectListRow,
  ProjectListSortOption,
  ProjectListView,
} from './projectList'

export { projectListTexts } from './projectListTexts'
export type { ProjectListTextOverrides, ProjectListTexts } from './projectListTexts'
