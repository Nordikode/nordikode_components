// @vitest-environment happy-dom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import ContactSuggestField from '../../src/contacts/ContactSuggestField.vue'
import type { ContactSuggestGroup } from '../../src/contacts/contacts'
import { contactTexts } from '../../src/contacts/contactTexts'
import { installBrowserStubs, mountComponent, unmountAll, type Mounted } from './support'

// The contact field the person types in (SIGN-2291). What is guarded: the
// owner is told what is typed and searches itself, a row that is picked is
// handed over as the row, a name that is not listed can be added as new —
// never one that is listed — a name left in the field is handed over, and a
// contact that is not in the register yet says so and lets the person say
// person or company.

const texts = contactTexts('en')

const groups: ContactSuggestGroup[] = [
  { key: 'files', title: 'Mentioned in the files', items: [{ key: 'p1', name: 'Solsiden Housing', kind: 'company', subline: 'post@solsiden.test' }] },
  { key: 'register', title: texts.suggest.inRegister, items: [{ key: 'c1', name: 'Ingrid Solberg', kind: 'person', subline: '412 34 567' }] },
]

beforeAll(installBrowserStubs)

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  unmountAll()
  vi.useRealTimers()
})

const settle = async (): Promise<void> => {
  for (let round = 0; round < 6; round += 1) {
    await Promise.resolve()
    await nextTick()
  }
}

const mountField = (props: Record<string, unknown> = {}): Mounted => {
  const field = mountComponent(
    ContactSuggestField,
    { locale: 'en', label: 'Customer (optional)', name: 'project-customer', preferRole: 'CUSTOMER', ...props },
    ['update:search', 'pick', 'create', 'commit', 'clear', 'update:kind'],
  )

  return field
}

const input = (field: Mounted): HTMLInputElement => field.host.querySelector('input') as HTMLInputElement

/** Types the way a person does; the owner answers by handing the text back. */
const type = async (field: Mounted, text: string): Promise<void> => {
  const element = input(field)

  element.focus()
  element.dispatchEvent(new Event('focus'))
  element.value = text
  element.dispatchEvent(new Event('input', { bubbles: true }))
  await nextTick()
  field.props.search = text
  await settle()
}

/** Opens the list of a field that was mounted with a text in it. */
const open = async (field: Mounted): Promise<void> => {
  const element = input(field)

  element.focus()
  element.dispatchEvent(new Event('focus'))
  element.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
  await settle()
}

const rows = (): HTMLElement[] => [...document.body.querySelectorAll<HTMLElement>('[data-testid="contact-suggest-row"]')]
const createRow = (): HTMLElement | null => document.body.querySelector<HTMLElement>('[data-testid="contact-suggest-create"]')

describe('ContactSuggestField', () => {
  it('tells the owner what is typed, and lists the owner’s rows heading by heading', async () => {
    const field = mountField({ groups })

    await type(field, 'sol')

    expect(field.emitted('update:search').at(-1)).toEqual(['sol'])
    expect(rows().map((row) => row.textContent)).toEqual([
      expect.stringContaining('Solsiden Housing'),
      expect.stringContaining('Ingrid Solberg'),
    ])
    expect(document.body.textContent).toContain('Mentioned in the files')
    expect(document.body.textContent).toContain(texts.suggest.inRegister)
    expect(rows()[0].textContent).toContain('post@solsiden.test')
  })

  it('hands the owner the row that is picked, and never the text as a name to commit', async () => {
    const field = mountField({ groups })

    await type(field, 'ing')
    rows()[1].click()
    await settle()
    input(field).dispatchEvent(new Event('blur'))
    vi.runAllTimers()

    expect(field.emitted('pick')).toEqual([[groups[1].items[0]]])
    expect(field.emitted('commit')).toEqual([])
  })

  it('offers a typed name as new only when the owner can create and the name is not listed', async () => {
    // The list is virtual and has no height here: the rows a test reads are the ones the field is mounted with.
    const field = mountField({ groups, allowCreate: true, search: 'Kari Hansen' })

    await open(field)
    // The typed name stands in the language's own quote marks.
    expect(createRow()?.textContent).toContain('“Kari Hansen”')
    expect(createRow()?.textContent).toContain(texts.suggest.addAsNewFor.customer)

    createRow()?.click()
    await settle()
    expect(field.emitted('create')).toEqual([['Kari Hansen']])
    expect(field.emitted('pick')).toEqual([])
  })

  it('never offers a name that is listed, or any name when the owner cannot create', async () => {
    // A name that stands in the rows is picked there, not added again.
    const listed = mountField({ groups, allowCreate: true, search: 'ingrid solberg' })

    await open(listed)
    expect(rows()).toHaveLength(2)
    expect(createRow()).toBeNull()
    unmountAll()

    const readOnly = mountField({ groups, allowCreate: false, search: 'Someone Else' })

    await open(readOnly)
    expect(rows()).toHaveLength(2)
    expect(createRow()).toBeNull()
  })

  it('hands over a name the person left in the field without picking a row', async () => {
    const field = mountField({ allowCreate: true })

    await type(field, 'Kari Hansen')
    input(field).blur()
    await settle()
    vi.runAllTimers()

    expect(field.emitted('commit')).toEqual([['Kari Hansen']])
  })

  it('Enter settles the name in the field: it is handed over, and no row is taken', async () => {
    const field = mountField({ groups, allowCreate: true })

    await type(field, 'sol')
    const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
    input(field).dispatchEvent(event)
    await settle()
    vi.runAllTimers()

    // The owner's form is never sent from this field.
    expect(event.defaultPrevented).toBe(true)
    expect(field.emitted('pick')).toEqual([])
    expect(field.emitted('commit')).toEqual([['sol']])
  })

  it('shows the owner’s message under a chosen contact, and holds no room for an empty one', async () => {
    const chosen = { name: 'Ingrid Solberg', kind: 'person' as const }
    const withError = mountField({ chosen, errorMessages: 'Could not save the customer.' })

    expect(withError.host.querySelector('[data-testid="contact-suggest-error"]')?.textContent?.trim()).toBe('Could not save the customer.')
    expect(withError.host.querySelector('[data-testid="contact-suggest-error"]')?.getAttribute('role')).toBe('alert')

    const empty = mountField({ chosen, errorMessages: '' })

    expect(empty.host.querySelector('[data-testid="contact-suggest-error"]')).toBeNull()

    // An empty text is no message in the field either: no details row is drawn for it.
    const field = mountField({ errorMessages: '' })

    expect(field.host.querySelector('.v-input__details')).toBeNull()
  })

  it('shows the chosen contact as a card with «Remove», under the field’s label', async () => {
    const field = mountField({ chosen: { name: 'Ingrid Solberg', kind: 'person', subline: '412 34 567' } })

    const card = field.host.querySelector('[data-testid="contact-suggest-chosen"]') as HTMLElement

    expect(field.host.querySelector('input')).toBeNull()
    expect(field.host.textContent).toContain('Customer (optional)')
    expect(card.textContent).toContain('Ingrid Solberg')
    expect(card.textContent).toContain('412 34 567')
    expect(card.getAttribute('aria-labelledby')).toBe(field.host.querySelector('.contact-suggest-label')?.id)
    expect(field.host.querySelector('[data-testid="contact-suggest-new"]')).toBeNull()
    expect(field.host.querySelector('[role="radiogroup"]')).toBeNull()

    const remove = field.host.querySelector('[data-testid="contact-suggest-clear"]') as HTMLElement

    expect(remove.getAttribute('aria-label')).toBe(texts.picker.clearFor.customer)
    remove.click()
    expect(field.emitted('clear')).toHaveLength(1)
  })

  it('says that a contact is new, and lets the person say person or company', async () => {
    const field = mountField({ chosen: { name: 'Solsiden Housing', kind: 'person', isNew: true } })

    expect(field.host.querySelector('[data-testid="contact-suggest-new"]')?.textContent).toContain(texts.picker.createFor.customer)

    const person = field.host.querySelector('[data-testid="contact-suggest-kind-person"]') as HTMLElement
    const company = field.host.querySelector('[data-testid="contact-suggest-kind-company"]') as HTMLElement

    expect(person.getAttribute('aria-checked')).toBe('true')
    expect(company.getAttribute('aria-checked')).toBe('false')
    expect(company.textContent).toContain(texts.kind.company)

    company.click()
    expect(field.emitted('update:kind')).toEqual([['company']])
  })

  it('gives the card the surface for what the product filled in, only while a contact is chosen', async () => {
    const field = mountField({ prefilled: true, chosen: { name: 'Solsiden Housing', kind: 'company' } })

    expect(field.host.querySelector('.contact-suggest--prefilled')).not.toBeNull()

    field.props.chosen = null
    await settle()
    expect(field.host.querySelector('.contact-suggest--prefilled')).toBeNull()
  })
})
