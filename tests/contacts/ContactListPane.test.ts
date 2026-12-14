// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { h, nextTick } from 'vue'
import ContactListPane from '../../src/contacts/ContactListPane.vue'
import type { Contact } from '../../src/contacts/contacts'
import { contactTexts } from '../../src/contacts/contactTexts'
import { contact, installBrowserStubs, mountComponent, unmountAll } from './support'

// The contact list (SIGN-2048, moved from Sign) is the register as rows, in
// every app. What is guarded: the rows show what a contact is from its fields,
// the owner is told what the person did (the server searches, filters and
// pages), and what only one app has stays in that app's slots.

const texts = contactTexts('en')

beforeAll(installBrowserStubs)
afterEach(unmountAll)

const contacts: Contact[] = [
  contact('c2', { name: 'Berg Rør AS', kind: 'company', roles: ['SUBCONTRACTOR'], rating: 4, contact_name: 'Ola Berg' }),
  contact('c1', { name: 'Anne Dahl', roles: ['CUSTOMER'], email: 'anne@example.test', phone_number: '+4790000000' }),
  contact('c3', { name: 'Bjørn Lie', roles: [] }),
]

const meta = { total: 40, page: 2, perPage: 25, lastPage: 2, hasNextPage: false, hasPreviousPage: true }

const mountList = (props: Record<string, unknown> = {}, slots: Record<string, (props: never) => unknown> = {}) =>
  mountComponent(
    ContactListPane,
    { locale: 'en', contacts, meta, loading: false, search: '', canCreate: true, ...props },
    ['update:search', 'filter', 'select', 'create', 'page', 'toggleSort'],
    slots,
  )

const rowTitles = (host: HTMLElement): string[] => [...host.querySelectorAll('.contact-item-title')].map((node) => node.textContent ?? '')

describe('ContactListPane', () => {
  it('groups the page by first letter, and shows kind and roles from the contact\'s fields', () => {
    const list = mountList()

    expect([...list.host.querySelectorAll('.letter-head')].map((node) => node.textContent)).toEqual(['A', 'B'])
    expect(rowTitles(list.host)).toEqual(['Anne Dahl', 'Berg Rør AS', 'Bjørn Lie'])

    const [anne, berg] = [...list.host.querySelectorAll<HTMLElement>('.contact-item')]

    expect(anne?.querySelector('.contact-item-kind')?.textContent).toBe(texts.kind.person)
    expect(anne?.querySelector('.contact-role-chip')?.textContent?.trim()).toBe(texts.roles.customer)
    expect(anne?.querySelector('.contact-item-sub')?.textContent).toBe('anne@example.test · +4790000000')
    expect(berg?.querySelector('.contact-item-kind')?.textContent).toBe(texts.kind.company)
    // The rating is the subcontractor's.
    expect(berg?.querySelector('.contact-item-rating')?.textContent?.trim()).toBe('4')
    expect(list.host.querySelector('.panel-count')?.textContent).toBe(texts.list.countOf.replace('{count}', '3').replace('{total}', '40'))
  })

  it('keeps the server\'s order without letter heads when the page is ranked, and gives the owner its columns and sort', () => {
    const list = mountList(
      { ranked: true, contacts: [contact('b', { name: 'Berg' }), contact('a', { name: 'Aas' })] },
      {
        sort: () => h('button', { 'data-testid': 'owner-sort' }, 'Won'),
        'list-head': () => h('div', { 'data-testid': 'owner-head' }, 'Columns'),
        'row-columns': ({ contact: row }: { contact: Contact }) => h('span', { 'data-testid': 'owner-column' }, row.id),
      } as never,
    )

    expect(Array.from(list.host.querySelectorAll('.contact-item-title')).map((title) => title.textContent)).toEqual(['Berg', 'Aas'])
    expect(list.host.querySelector('.letter-head')).toBeNull()
    // The A–Z button turns an alphabetical page; a ranked one has none.
    expect(Array.from(list.host.querySelectorAll('.panel-sort-group > button')).map((button) => button.getAttribute('data-testid'))).toEqual(['owner-sort'])
    expect(list.host.querySelector('[data-testid="owner-head"]')).not.toBeNull()
    expect(Array.from(list.host.querySelectorAll('[data-testid="owner-column"]')).map((cell) => cell.textContent)).toEqual(['b', 'a'])
  })

  it('puts the owner\'s column heads on the line of the contacts\' head, also when there is no section head (SIGN-2231)', async () => {
    const columnsHead = () => h('span', { 'data-testid': 'owner-columns-head' }, 'Last contact')
    const list = mountList({ combined: true }, { 'list-head': () => h('p', { 'data-testid': 'owner-note' }, 'Ranked'), 'columns-head': columnsHead } as never)

    const head = list.host.querySelector('.contact-items-head')
    expect(head?.parentElement?.classList.contains('contact-items')).toBe(true)
    expect([...(head?.children ?? [])].map((node) => node.className || node.getAttribute('data-testid'))).toEqual(['section-head', 'owner-columns-head'])
    expect(head?.querySelector('.section-head')?.textContent).toBe(texts.list.sectionContacts)
    // What stands above the rows stays above the list.
    expect(list.host.querySelector('.contact-items [data-testid="owner-note"]')).toBeNull()
    expect(list.host.querySelector('[data-testid="owner-note"]')).not.toBeNull()

    list.props.combined = false
    await nextTick()
    expect(list.host.querySelector('.section-head')).toBeNull()
    expect(list.host.querySelector('.contact-items-head [data-testid="owner-columns-head"]')).not.toBeNull()

    // No contacts, no head.
    list.props.contacts = []
    await nextTick()
    expect(list.host.querySelector('.contact-items-head')).toBeNull()
  })

  it('has no head row without a section head or column heads', () => {
    const list = mountList()

    expect(list.host.querySelector('.contact-items-head')).toBeNull()
  })

  it('turns the order inside the page, and tells the owner what the person did', async () => {
    const list = mountList({ sortAscending: false })

    expect(rowTitles(list.host)).toEqual(['Bjørn Lie', 'Berg Rør AS', 'Anne Dahl'])

    list.host.querySelector<HTMLElement>('.panel-sort')?.click()
    list.host.querySelectorAll<HTMLElement>('.contact-item')[0]?.click()
    list.host.querySelector<HTMLElement>(`[aria-label="${texts.list.previousPage}"]`)?.click()
    ;[...list.host.querySelectorAll<HTMLElement>('button')].find((button) => button.textContent?.trim() === texts.list.newContact)?.click()
    await nextTick()

    expect(list.emitted('toggleSort')).toHaveLength(1)
    expect(list.emitted('select')).toEqual([['c3']])
    expect(list.emitted('page')).toEqual([[-1]])
    expect(list.emitted('create')).toHaveLength(1)
    expect((list.host.querySelector(`[aria-label="${texts.list.nextPage}"]`) as HTMLButtonElement).disabled).toBe(true)
  })

  it('shows the filters it is handed, marks the one that is on, and says which was pressed', async () => {
    const list = mountList({
      filters: [
        { value: 'all', label: 'All' },
        { value: 'customers', label: 'Customers' },
      ],
      activeFilter: 'customers',
    })
    const chips = [...list.host.querySelectorAll<HTMLElement>('.nk-list-pane__collapsible .v-chip')]

    expect(chips.map((chip) => chip.textContent?.trim())).toEqual(['All', 'Customers'])
    expect(chips[1]?.classList.contains('panel-filter--active')).toBe(true)

    chips[0]?.click()
    await nextTick()
    expect(list.emitted('filter')).toEqual([['all']])
  })

  it('styles the chip of the filter that is on itself, from tokens — no app has a rule for it (SIGN-2048)', () => {
    // The test environment does not apply stylesheets, so the rule is read where it is written.
    const source = (file: string): string => readFileSync(join(process.cwd(), 'src', file), 'utf8')
    const rulesOf = (file: string): Map<string, string[]> => {
      const styles = [...source(file).matchAll(/<style scoped>([\s\S]*?)<\/style>/g)].map((match) => match[1]).join('\n')
      const css = styles.replace(/\/\*[\s\S]*?\*\//g, '')

      return new Map(
        [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => [
          selector!.trim().replace(/\s+/g, ' '),
          body!.split(';').map((declaration) => declaration.trim().replace(/\s+/g, ' ')).filter(Boolean).sort(),
        ]),
      )
    }

    const rules = rulesOf('contacts/ContactListPane.vue')
    const chip = rules.get('.v-chip.panel-filter--active')
    const underlay = rules.get('.v-chip.panel-filter--active :deep(.v-chip__underlay)')

    // The look Sign has had in its own stylesheet (SIGN-690): the marking surface with ink text.
    expect(chip).toEqual(['background: var(--nk-surface-soft-accent)', 'color: var(--nk-text-primary)', 'font-weight: 600'])
    expect(underlay).toEqual(['display: none'])

    // The same as the project list's chip, which is the same pattern.
    const projectRules = rulesOf('project-list/ProjectListPane.vue')

    expect(chip).toEqual(projectRules.get('.v-chip.nk-project-filter--active'))
    expect(underlay).toEqual(projectRules.get('.v-chip.nk-project-filter--active :deep(.v-chip__underlay)'))

    // The rule is scoped to the list, and the chip it is written for is the list's own.
    const list = mountList({ filters: [{ value: 'all', label: 'All' }], activeFilter: 'all' })
    const active = list.host.querySelector<HTMLElement>('.v-chip.panel-filter--active')
    const scope = [...(list.host.querySelector('.contact-items')?.attributes ?? [])].find((attribute) => attribute.name.startsWith('data-v-'))

    expect(scope).toBeDefined()
    expect(active?.hasAttribute(scope!.name)).toBe(true)
  })

  it('has no chip row without filters, and no «New contact» without the right to create', () => {
    const list = mountList({ canCreate: false })

    expect(list.host.querySelector('.nk-list-pane__collapsible')).toBeNull()
    expect(list.host.textContent).not.toContain(texts.list.newContact)
  })

  it('says the register is empty, or that the search gave nothing', async () => {
    const list = mountList({ contacts: [], meta: null })

    expect(list.host.querySelector('.panel-state')?.textContent).toBe(texts.list.scopes.all.empty)

    list.props.search = 'zzz'
    await nextTick()
    expect(list.host.querySelector('.panel-state')?.textContent).toBe(texts.list.scopes.all.noMatches)

    list.props.emptyText = 'No customers match your search.'
    await nextTick()
    expect(list.host.querySelector('.panel-state')?.textContent).toBe('No customers match your search.')
  })

  it('keeps what one app adds in that app\'s slots: row marks, more rows, more actions', () => {
    const list = mountList(
      { combined: true, extraCount: 1 },
      {
        actions: (() => h('button', { class: 'own-action' }, 'Import')) as never,
        'row-meta': (({ contact: row }: { contact: Contact }) => (row.id === 'c1' ? h('span', { class: 'own-mark' }, '2 projects') : null)) as never,
        'extra-list': (() => h('button', { class: 'own-row' }, 'A colleague')) as never,
      },
    )

    expect(list.host.querySelector('.nk-list-pane__actions .own-action')).not.toBeNull()
    expect(list.host.querySelectorAll('.own-mark')).toHaveLength(1)
    expect(list.host.querySelector('.contact-items .own-row')).not.toBeNull()
    // With the owner's rows in the list, the contacts get a head of their own.
    expect(list.host.querySelector('.section-head')?.textContent).toBe(texts.list.sectionContacts)
  })

  it('with the owner\'s rows in the list, it is empty only when both are', async () => {
    const list = mountList({ contacts: [], meta: null, combined: true, extraCount: 2 })

    expect(list.host.querySelector('.panel-state')).toBeNull()

    list.props.extraCount = 0
    await nextTick()
    expect(list.host.querySelector('.panel-state')?.textContent).toBe(texts.list.scopes.all.empty)
  })

  it('hides the contacts and their count when the owner shows only its own rows', () => {
    const list = mountList({ showContacts: false })

    expect(list.host.querySelector('.panel-count-row')).toBeNull()
    expect(list.host.querySelectorAll('.contact-item')).toHaveLength(0)
  })
})
