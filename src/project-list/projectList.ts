import { toBcp47 } from '../money'
import type { NkSortMenuOption } from '../types/NkSortMenu'
import type { NkStatusChipTone } from '../types/NkStatusChipTone'

/**
 * The project list (SIGN-2048): what one row, card or table line shows, and
 * the small rules every app with a project list shares. Projects are the
 * company's own — the same list in every product — so they are shown with
 * the same components whichever app the person is in.
 *
 * The apps own their data: the query, who may see what, the realtime
 * subscription and the mapping from their API type to `ProjectListRow`. What
 * a product adds of its own (Sign: status, offer validity, follow-up) comes
 * in as `chips` and through the slots of `ProjectListPane`.
 */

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
export const PROJECT_LIST_COLUMNS = ['customer', 'address', 'status', 'lastActivity', 'assignee', 'value'] as const

export type ProjectListColumn = (typeof PROJECT_LIST_COLUMNS)[number]

/**
 * How the list is shown is the person's own choice and follows the account
 * as a UI preference (SIGN-1889): cards with a picture (the default, also
 * for a new user) or a list — a table on wide screens, rows on narrow ones.
 */
export const PROJECT_LIST_VIEWS = ['cards', 'list'] as const

export type ProjectListView = (typeof PROJECT_LIST_VIEWS)[number]

export const PROJECT_LIST_VIEW_DEFAULT: ProjectListView = 'cards'

export const isProjectListView = (value: unknown): value is ProjectListView =>
  typeof value === 'string' && (PROJECT_LIST_VIEWS as readonly string[]).includes(value)

/** One choice in the sort menu. The app owns the choices and their texts. */
export type ProjectListSortOption = NkSortMenuOption

/** One filter chip under the search field. The app owns the filters and their texts. */
export interface ProjectListFilterOption {
  value: string
  label: string
}

const parseTimestamp = (value: string | null | undefined): number | null => {
  if (!value) {
    return null
  }

  const parsed = Date.parse(value)

  return Number.isNaN(parsed) ? null : parsed
}

/**
 * The projects with the latest activity first. Stable: projects with the
 * same instant, and projects without one (last), keep the server's order.
 */
export const sortProjectsByActivity = <T>(projects: readonly T[], activityAt: (project: T) => string | null | undefined): T[] =>
  projects
    .map((project, index) => ({ project, index, at: parseTimestamp(activityAt(project)) }))
    .sort((a, b) => {
      if (a.at === null || b.at === null) {
        if (a.at === b.at) {
          return a.index - b.index
        }

        return a.at === null ? 1 : -1
      }

      return b.at - a.at || a.index - b.index
    })
    .map((entry) => entry.project)

/**
 * Whether the search text is found in what the project is known by (title,
 * address, customer, tags …). `toLowerCase()` and not the locale variant: a
 * search key must give the same answer for everyone. An empty search matches
 * everything.
 */
export const projectMatchesSearch = (fields: ReadonlyArray<string | null | undefined>, search: string): boolean => {
  const query = search.trim().toLowerCase()

  return query === '' || fields.join(' ').toLowerCase().includes(query)
}

/**
 * «2 d. siden» / «2 days ago»: how long since something happened, written
 * the way the user's language writes it. Days, else hours, else minutes.
 * Empty for an instant that does not exist.
 */
export const formatProjectRelativeTime = (isoDate: string | null | undefined, locale: string): string => {
  if (!isoDate) {
    return ''
  }

  const timestamp = Date.parse(isoDate)

  if (Number.isNaN(timestamp)) {
    return ''
  }

  const elapsedMs = timestamp - Date.now()
  // `short` gives «for 1 d. siden» — `narrow` gave a confusing «-1 d.» in Norwegian.
  const formatter = new Intl.RelativeTimeFormat(toBcp47(locale), { numeric: 'always', style: 'short' })
  const units: Array<{ unit: Intl.RelativeTimeFormatUnit; ms: number }> = [
    { unit: 'day', ms: 86_400_000 },
    { unit: 'hour', ms: 3_600_000 },
    { unit: 'minute', ms: 60_000 },
  ]

  for (const { unit, ms } of units) {
    if (Math.abs(elapsedMs) >= ms || unit === 'minute') {
      return formatter.format(Math.round(elapsedMs / ms), unit)
    }
  }

  return ''
}

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')

const metadataObject = (metadata: unknown): Record<string, unknown> => {
  let value = metadata

  if (typeof value === 'string') {
    try {
      value = JSON.parse(value) as unknown
    } catch {
      return {}
    }
  }

  return value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
}

/**
 * The project's address the way the project service reads it (SIGN-1926):
 * the project's own address, otherwise the one the customer gave in the
 * intake. The street view on the card is fetched for this address, so every
 * app must show the same one. Takes the project's metadata as the API gives
 * it (a JSON text) or already parsed.
 */
export const projectAddressFrom = (metadata: unknown): string => {
  const values = metadataObject(metadata)
  const own = text(values.address)

  if (own !== '') {
    return own
  }

  const contact = metadataObject(metadataObject(values.intake).contact)

  return text(contact.address)
}
