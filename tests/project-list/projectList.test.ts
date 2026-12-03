import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  PROJECT_LIST_COLUMNS,
  PROJECT_LIST_VIEW_DEFAULT,
  PROJECT_LIST_VIEWS,
  formatProjectRelativeTime,
  isProjectListView,
  projectAddressFrom,
  projectMatchesSearch,
  sortProjectsByActivity,
} from '../../src/project-list/projectList'
import { projectListTexts } from '../../src/project-list/projectListTexts'

// The rules every app with a project list shares (SIGN-2048): the view
// choice, the plain activity order, the search, the relative time and the
// address. They are moved from Sign, where they were Sign's own, and Sketch
// had a copy of three of them.

describe('the view of the project list', () => {
  it('is cards for a new user', () => {
    expect(PROJECT_LIST_VIEW_DEFAULT).toBe('cards')
    expect(PROJECT_LIST_VIEWS).toEqual(['cards', 'list'])
  })

  it('accepts only known views from a stored preference', () => {
    expect(isProjectListView('cards')).toBe(true)
    expect(isProjectListView('list')).toBe(true)
    expect(isProjectListView('grid')).toBe(false)
    expect(isProjectListView(null)).toBe(false)
    expect(isProjectListView(['cards'])).toBe(false)
  })
})

describe('sortProjectsByActivity', () => {
  const project = (id: string, at: string | null) => ({ id, at })
  const ids = (projects: Array<{ id: string }>): string[] => projects.map((entry) => entry.id)

  it('puts the latest activity first', () => {
    const sorted = sortProjectsByActivity(
      [project('old', '2026-08-01T10:00:00Z'), project('new', '2026-08-03T10:00:00Z'), project('mid', '2026-08-02T10:00:00Z')],
      (entry) => entry.at,
    )

    expect(ids(sorted)).toEqual(['new', 'mid', 'old'])
  })

  it('keeps the server order for equal instants and puts projects without one last', () => {
    const sorted = sortProjectsByActivity(
      [project('none-1', null), project('a', '2026-08-01T10:00:00Z'), project('b', '2026-08-01T10:00:00Z'), project('bad', 'not a date'), project('none-2', undefined as never)],
      (entry) => entry.at,
    )

    expect(ids(sorted)).toEqual(['a', 'b', 'none-1', 'bad', 'none-2'])
  })

  it('does not change the list it was given', () => {
    const projects = [project('old', '2026-08-01T10:00:00Z'), project('new', '2026-08-03T10:00:00Z')]

    sortProjectsByActivity(projects, (entry) => entry.at)

    expect(ids(projects)).toEqual(['old', 'new'])
  })
})

describe('projectMatchesSearch', () => {
  const fields = ['Totalrenovering av bad', 'Fjellveien 12, Bergen', 'Ingrid Solheim', null, undefined]

  it('finds the text in any of the fields, whatever the case', () => {
    expect(projectMatchesSearch(fields, 'fjellveien')).toBe(true)
    expect(projectMatchesSearch(fields, '  SOLHEIM ')).toBe(true)
    expect(projectMatchesSearch(fields, 'kjøkken')).toBe(false)
  })

  it('matches everything for an empty search', () => {
    expect(projectMatchesSearch(fields, '')).toBe(true)
    expect(projectMatchesSearch([], '   ')).toBe(true)
  })
})

describe('formatProjectRelativeTime', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('writes days, else hours, else minutes, the way the language writes them', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-08-10T12:00:00Z'))

    expect(formatProjectRelativeTime('2026-08-08T12:00:00Z', 'en')).toBe(new Intl.RelativeTimeFormat('en-GB', { numeric: 'always', style: 'short' }).format(-2, 'day'))
    expect(formatProjectRelativeTime('2026-08-08T12:00:00Z', 'no')).toMatch(/2 d/)
    expect(formatProjectRelativeTime('2026-08-10T09:00:00Z', 'no')).toMatch(/3 t/)
    expect(formatProjectRelativeTime('2026-08-10T11:55:00Z', 'en')).toMatch(/5 min/)
    expect(formatProjectRelativeTime('2026-08-10T12:00:00Z', 'en')).toMatch(/0 min/)
  })

  it('is empty for an instant that does not exist', () => {
    expect(formatProjectRelativeTime(null, 'no')).toBe('')
    expect(formatProjectRelativeTime(undefined, 'no')).toBe('')
    expect(formatProjectRelativeTime('', 'no')).toBe('')
    expect(formatProjectRelativeTime('not a date', 'no')).toBe('')
  })
})

describe('projectAddressFrom', () => {
  it('reads the project\'s own address from the metadata, as text or already parsed', () => {
    expect(projectAddressFrom(JSON.stringify({ address: ' Fjellveien 12, Bergen ' }))).toBe('Fjellveien 12, Bergen')
    expect(projectAddressFrom({ address: 'Fjellveien 12, Bergen' })).toBe('Fjellveien 12, Bergen')
  })

  it('falls back to the address the customer gave in the intake', () => {
    const metadata = { address: '  ', intake: { contact: { address: 'Havnegata 3, Oslo' } } }

    expect(projectAddressFrom(metadata)).toBe('Havnegata 3, Oslo')
    expect(projectAddressFrom(JSON.stringify(metadata))).toBe('Havnegata 3, Oslo')
  })

  it('is empty when there is no address, or the metadata is not what it should be', () => {
    expect(projectAddressFrom(null)).toBe('')
    expect(projectAddressFrom(undefined)).toBe('')
    expect(projectAddressFrom('{}')).toBe('')
    expect(projectAddressFrom('not json')).toBe('')
    expect(projectAddressFrom('[1, 2]')).toBe('')
    expect(projectAddressFrom({ address: 12, intake: 'x' })).toBe('')
    expect(projectAddressFrom({ intake: { contact: null } })).toBe('')
  })
})

// The texts live in the package, one file per language. The files are the
// list of languages — no language code is written here, except the source
// language. What is guarded: every language has every text, never empty.

type Texts = { [key: string]: string | Texts }

const files = import.meta.glob<Texts>('../../src/project-list/texts/*.json', { eager: true, import: 'default' })

const SOURCE = 'en'

const code = (path: string): string => path.slice(path.lastIndexOf('/') + 1, -'.json'.length)

const flatten = (texts: Texts, prefix = ''): Record<string, string> =>
  Object.entries(texts).reduce<Record<string, string>>(
    (all, [key, value]) => (typeof value === 'string' ? { ...all, [prefix + key]: value } : { ...all, ...flatten(value, `${prefix}${key}.`) }),
    {},
  )

describe('the texts of the project list', () => {
  const languages = Object.entries(files).map(([path, texts]) => [code(path), texts] as const)
  const source = flatten(languages.find(([locale]) => locale === SOURCE)![1])

  it('has more languages than the source language', () => {
    expect(languages.length).toBeGreaterThan(1)
    expect(languages.map(([locale]) => locale)).toContain(SOURCE)
  })

  it('has every text in every language, never empty', () => {
    for (const [locale, texts] of languages) {
      const own = flatten(texts)

      expect(Object.keys(own).sort(), locale).toEqual(Object.keys(source).sort())

      for (const [key, text] of Object.entries(own)) {
        expect(text.trim(), `${locale}: ${key}`).not.toBe('')
      }
    }
  })

  it('names every column the table can show, in every language', () => {
    for (const [locale] of languages) {
      expect(Object.keys(projectListTexts(locale).columns).sort(), locale).toEqual(['project', ...PROJECT_LIST_COLUMNS].sort())
    }
  })

  it('gives the language\'s own texts, the main language for a regional tag, and the source language as the reserve', () => {
    expect(projectListTexts('no').noAddress).toBe('Ingen adresse')
    expect(projectListTexts('sv-SE').columns.customer).toBe('Kund')
    expect(projectListTexts('xx').noAddress).toBe(projectListTexts(SOURCE).noAddress)
    expect(projectListTexts(null).views.list).toBe(projectListTexts(SOURCE).views.list)
  })

  it('lays the app\'s own wording over the package\'s, text by text', () => {
    const texts = projectListTexts('no', { noMatchesTitle: 'Ingen treff', columns: { assignee: 'Tegner' }, views: { list: 'Tabell' } })

    expect(texts.noMatchesTitle).toBe('Ingen treff')
    expect(texts.columns.assignee).toBe('Tegner')
    expect(texts.columns.customer).toBe('Kunde')
    expect(texts.views.list).toBe('Tabell')
    expect(texts.views.cards).toBe('Kort')
    expect(texts.reset).toBe('Nullstill filter')
  })
})
