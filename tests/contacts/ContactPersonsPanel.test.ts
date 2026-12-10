// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import ContactPersonsPanel from '../../src/contacts/ContactPersonsPanel.vue'
import type { ContactPersonInput } from '../../src/contacts/contacts'
import { contactTexts } from '../../src/contacts/contactTexts'
import { buttonByText, contact, fieldByLabel, installBrowserStubs, mountComponent, settle, type, unmountAll } from './support'

// The contact persons' own surface (SIGN-1991). What is guarded: the persons
// are shown with the first as primary; one who may change the contact can
// add, edit, make primary and remove — and every change hands the owner the
// WHOLE new list, since a contact person has no id of its own; one who may
// not, gets no actions; and a save that fails keeps the dialog and says so.

const texts = contactTexts('en')

beforeAll(installBrowserStubs)
afterEach(unmountAll)

const PERSONS = [
  { name: 'Ola Nordmann', role: 'Project manager', phone_number: '+4791111111', email: 'ola@example.test' },
  { name: 'Kari Hansen', role: null, phone_number: null, email: 'kari@example.test' },
]

const company = (persons = PERSONS) => contact('c1', { kind: 'company', name: 'Hansen Bygg AS', contact_persons: persons })

const mountPanel = (props: Record<string, unknown> = {}) => {
  const save = vi.fn<(persons: ContactPersonInput[]) => Promise<void>>().mockResolvedValue()

  return { save, ...mountComponent(ContactPersonsPanel, { locale: 'en', contact: company(), canManage: true, save, ...props }) }
}

const byTestId = (testId: string): HTMLElement[] => Array.from(document.body.querySelectorAll<HTMLElement>(`[data-testid="${testId}"]`))

describe('ContactPersonsPanel', () => {
  it('shows the persons with the first as primary, and how each is reached', () => {
    const panel = mountPanel()
    const rows = byTestId('contact-person-row')

    expect(rows).toHaveLength(2)
    expect(rows[0]?.textContent).toContain('Ola Nordmann')
    expect(rows[0]?.textContent).toContain('Project manager')
    expect(rows[0]?.textContent).toContain(texts.persons.primary)
    expect(rows[1]?.textContent).not.toContain(texts.persons.primary)
    expect(rows[0]?.querySelector('a[href="tel:+4791111111"]')).not.toBeNull()
    expect(rows[1]?.querySelector('a[href="mailto:kari@example.test"]')).not.toBeNull()
    expect(panel.host.textContent).toContain('Hansen Bygg AS')
  })

  it('gives one who may not change the contact no actions', () => {
    mountPanel({ canManage: false })

    expect(byTestId('contact-person-add')).toHaveLength(0)
    expect(byTestId('contact-person-edit')).toHaveLength(0)
    expect(byTestId('contact-person-more')).toHaveLength(0)
  })

  it('says so when the company has none, with the way to add the first', async () => {
    const panel = mountPanel({ contact: company([]) })

    expect(panel.host.textContent).toContain(texts.persons.emptyTitle)

    byTestId('contact-person-add')[0]?.click()
    await settle()
    await type(fieldByLabel(document.body, texts.fields.name), '  Per Olsen ')
    await type(fieldByLabel(document.body, texts.fields.personRole), 'Buyer')
    byTestId('contact-person-save')[0]?.click()
    await settle()

    expect(panel.save).toHaveBeenCalledWith([{ name: 'Per Olsen', role: 'Buyer', phone_number: null, email: null }])
  })

  it('hands the owner the whole list when a person is edited, and needs a name', async () => {
    const panel = mountPanel()

    byTestId('contact-person-edit')[1]?.click()
    await settle()

    const name = fieldByLabel(document.body, texts.fields.name)
    expect(name.value).toBe('Kari Hansen')

    await type(name, '')
    expect((byTestId('contact-person-save')[0] as HTMLButtonElement).disabled).toBe(true)

    await type(name, 'Kari Hansen Berg')
    byTestId('contact-person-save')[0]?.click()
    await settle()

    expect(panel.save).toHaveBeenCalledWith([
      { name: 'Ola Nordmann', role: 'Project manager', phone_number: '+4791111111', email: 'ola@example.test' },
      { name: 'Kari Hansen Berg', role: null, phone_number: null, email: 'kari@example.test' },
    ])
  })

  it('makes a person primary by putting it first, and removes one after a question', async () => {
    const panel = mountPanel()

    byTestId('contact-person-more')[1]?.click()
    await settle()
    byTestId('contact-person-primary')[0]?.click()
    await settle()

    expect(panel.save.mock.calls[0]?.[0].map((person) => person.name)).toEqual(['Kari Hansen', 'Ola Nordmann'])

    byTestId('contact-person-more')[0]?.click()
    await settle()
    byTestId('contact-person-remove').at(-1)?.click()
    await settle()

    expect(document.body.textContent).toContain(texts.persons.removeConfirm.replace('{name}', 'Ola Nordmann'))
    expect(panel.save).toHaveBeenCalledTimes(1)

    buttonByText(document.body, texts.persons.removeAction)?.click()
    await settle()

    expect(panel.save.mock.calls[1]?.[0].map((person) => person.name)).toEqual(['Kari Hansen'])
  })

  it('keeps the dialog and says why when the save fails', async () => {
    const panel = mountPanel()
    panel.save.mockRejectedValueOnce(new Error('The e-mail address is not valid.'))

    byTestId('contact-person-edit')[0]?.click()
    await settle()
    byTestId('contact-person-save')[0]?.click()
    await settle()

    expect(byTestId('contact-person-form')).toHaveLength(1)
    expect(document.body.textContent).toContain('The e-mail address is not valid.')
  })
})
