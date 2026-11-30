// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { h, nextTick } from 'vue'
import ContactDetailsCard from '../../src/contacts/ContactDetailsCard.vue'
import ContactPersonsCard from '../../src/contacts/ContactPersonsCard.vue'
import ContactPickerField from '../../src/contacts/ContactPickerField.vue'
import ContactRoleChip from '../../src/contacts/ContactRoleChip.vue'
import { contactTexts } from '../../src/contacts/contactTexts'
import { buttonByText, contact, installBrowserStubs, mountComponent, unmountAll } from './support'

// The cards and the contact field (SIGN-2048, moved from Sign): they show
// what they are handed and say what the person did — the app owns the data.

const texts = contactTexts('en')

beforeAll(installBrowserStubs)
afterEach(unmountAll)

const facts = (host: HTMLElement): Record<string, string> =>
  Object.fromEntries([...host.querySelectorAll('.detail-item')].map((item) => [item.querySelector('dt')?.textContent ?? '', item.querySelector('dd')?.textContent ?? '']))

describe('ContactDetailsCard', () => {
  it('shows a company with switchboard, organisation number, website and address', () => {
    const card = mountComponent(ContactDetailsCard, {
      locale: 'en',
      contact: contact('c1', {
        kind: 'company',
        name: 'Fjordbygg AS',
        contact_name: 'Ola Nordmann',
        phone_number: '+4755000000',
        org_number: '999888777',
        website: 'fjordbygg.test',
        address: 'Storgata 12',
        postal_code: '5003',
        city: 'Bergen',
      }),
    })

    expect(facts(card.host)).toEqual({
      [texts.fields.contactName]: 'Ola Nordmann',
      [texts.fields.switchboard]: '+4755000000',
      [texts.fields.email]: '—',
      [texts.fields.orgNumber]: '999888777',
      [texts.fields.website]: 'fjordbygg.test',
      [texts.fields.address]: 'Storgata 12, 5003 Bergen',
    })
    expect(card.host.querySelector('.detail-link')?.getAttribute('href')).toBe('https://fjordbygg.test')
    expect(buttonByText(card.host, texts.common.delete)).toBeNull()
  })

  it('says «customer since» for a customer, and leaves the organisation out when the owner shows it elsewhere', () => {
    const card = mountComponent(ContactDetailsCard, {
      locale: 'en',
      hideOrganisation: true,
      contact: contact('c1', { roles: ['CUSTOMER'], org_number: '999888777', website: 'kunde.test', created_at: '2026-03-14T10:00:00Z' }),
    })
    const shown = facts(card.host)

    expect(texts.details.customerSince in shown).toBe(true)
    expect(texts.details.contactSince in shown).toBe(false)
    expect(texts.fields.orgNumber in shown).toBe(false)
    expect(texts.fields.website in shown).toBe(false)
  })

  it('offers «Delete» only when the owner allows it, and leaves the deleting to the owner', async () => {
    const card = mountComponent(ContactDetailsCard, { locale: 'en', canDelete: true, contact: contact('c1') }, ['delete'])

    buttonByText(card.host, texts.common.delete)?.click()
    await nextTick()

    expect(card.emitted('delete')).toHaveLength(1)
  })
})

describe('ContactPersonsCard', () => {
  const persons = [
    { name: 'Per Olsen', role: 'Prosjektleder', phone_number: '+4790000001', email: 'per@firma.test' },
    { name: 'Lise Moe', role: null, phone_number: null, email: 'lise@firma.test' },
  ]

  it('shows a company\'s contact persons with the first as primary, and the owner\'s action before «Call»', () => {
    const card = mountComponent(
      ContactPersonsCard,
      { locale: 'en', contact: contact('c1', { kind: 'company', contact_persons: persons }) },
      [],
      { 'person-actions': (({ person }: { person: { name: string } }) => h('button', { class: 'own-action' }, `Message ${person.name}`)) as never },
    )
    const rows = [...card.host.querySelectorAll<HTMLElement>('.contact-person--card')]

    expect(rows).toHaveLength(2)
    expect(card.host.querySelector('.hub-card-count')?.textContent).toBe('2')
    expect(rows[0]?.textContent).toContain(texts.persons.primary)
    expect(rows[1]?.textContent).not.toContain(texts.persons.primary)
    expect(rows[0]?.querySelector('.contact-person-actions')?.firstElementChild?.classList.contains('own-action')).toBe(true)
    expect(rows[0]?.querySelector(`[aria-label="${texts.persons.call}"]`)).not.toBeNull()
    // No phone, no «Call».
    expect(rows[1]?.querySelector(`[aria-label="${texts.persons.call}"]`)).toBeNull()
    expect(rows[1]?.querySelector(`[aria-label="${texts.persons.email}"]`)).not.toBeNull()
  })

  it('keeps the plain list for a person, and is not there without contact persons', () => {
    const person = mountComponent(ContactPersonsCard, { locale: 'en', contact: contact('c1', { contact_persons: persons }) })

    expect(person.host.querySelectorAll('.contact-person')).toHaveLength(2)
    expect(person.host.querySelector('.contact-person--card')).toBeNull()

    const none = mountComponent(ContactPersonsCard, { locale: 'en', contact: contact('c2', { kind: 'company' }) })

    expect(none.host.querySelector('.hub-card')).toBeNull()
  })
})

describe('ContactPickerField', () => {
  it('asks for a contact in the words of the role, and tells the owner to open the picker', async () => {
    const field = mountComponent(ContactPickerField, { locale: 'en', modelValue: null, preferRole: 'CUSTOMER', label: 'Customer' }, ['open', 'clear'])
    const trigger = field.host.querySelector<HTMLElement>('[data-testid="contact-picker-trigger"]')

    expect(trigger?.textContent?.trim()).toBe(texts.picker.titleFor.customer)
    expect(trigger?.getAttribute('aria-label')).toBe(`Customer: ${texts.picker.titleFor.customer}`)

    trigger?.click()
    await nextTick()
    expect(field.emitted('open')).toHaveLength(1)
  })

  it('shows the chosen contact, says what it becomes, and lets the person remove it', async () => {
    const field = mountComponent(
      ContactPickerField,
      { locale: 'en', modelValue: 'c1', preferRole: 'CUSTOMER', contact: contact('c1', { name: 'Fjordbygg AS', kind: 'company', roles: ['VENDOR'], email: 'post@fjordbygg.test' }) },
      ['open', 'clear'],
    )

    expect(field.host.querySelector('.contact-picker-name')?.textContent).toBe('Fjordbygg AS')
    expect(field.host.querySelector('.contact-picker-sub')?.textContent).toBe('post@fjordbygg.test')
    expect(field.host.querySelector('.contact-picker-hint')?.textContent?.trim()).toBe(
      texts.picker.becomesRole.replace('{role}', texts.roles.customer.toLowerCase()),
    )

    field.host.querySelector<HTMLElement>('[data-testid="contact-picker-clear"]')?.click()
    await nextTick()
    expect(field.emitted('clear')).toHaveLength(1)
  })

  it('says «Loading…» while the owner fetches the contact, and does nothing when it is disabled', async () => {
    const field = mountComponent(ContactPickerField, { locale: 'en', modelValue: 'c1', contact: null, disabled: true }, ['open', 'clear'])

    expect(field.host.querySelector('.contact-picker-name')?.textContent).toBe(texts.common.loading)
    expect(field.host.querySelector('[data-testid="contact-picker-clear"]')).toBeNull()

    field.host.querySelector<HTMLElement>('[data-testid="contact-picker-trigger"]')?.click()
    await nextTick()
    expect(field.emitted('open')).toEqual([])
  })
})

describe('ContactRoleChip', () => {
  it('is display only in a list, and an on/off button where the owner lets the person switch', async () => {
    const shown = mountComponent(ContactRoleChip, { locale: 'en', role: 'CUSTOMER' }, ['toggle'])

    expect(shown.host.textContent?.trim()).toBe(texts.roles.customer)
    expect(shown.host.querySelector('.v-chip')?.getAttribute('role')).toBeNull()
    shown.host.querySelector<HTMLElement>('.v-chip')?.click()
    expect(shown.emitted('toggle')).toEqual([])

    const toggle = mountComponent(ContactRoleChip, { locale: 'en', role: 'VENDOR', toggleable: true, active: false }, ['toggle'])

    expect(toggle.host.querySelector('.v-chip')?.getAttribute('aria-pressed')).toBe('false')
    toggle.host.querySelector<HTMLElement>('.v-chip')?.click()
    await nextTick()
    expect(toggle.emitted('toggle')).toEqual([['VENDOR']])
  })
})
