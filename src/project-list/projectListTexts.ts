/// <reference types="vite/client" />
import { textsByLocale, textsFor } from '../texts/textFiles'
import type { ProjectListColumn } from './projectList'

/** The texts of the project list (SIGN-2048) — one file per language in `texts/`. */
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

const texts = textsByLocale<ProjectListTexts>(import.meta.glob('./texts/*.json', { eager: true, import: 'default' }))

/** The texts in the user's language, with the source language as the reserve and the app's own wording on top. */
export const projectListTexts = (locale?: string | null, overrides?: ProjectListTextOverrides | null): ProjectListTexts => {
  const own = textsFor(texts, locale)

  if (!overrides) {
    return own
  }

  return {
    ...own,
    ...overrides,
    views: { ...own.views, ...overrides.views },
    columns: { ...own.columns, ...overrides.columns },
  }
}
