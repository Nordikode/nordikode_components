import { describe, expect, it } from 'vitest'
import {
  companyEmailDomain,
  contactAddressLine,
  contactPickerItem,
  contactPickerScope,
  contactRecipients,
  contactRoleLabel,
  defaultRecipient,
  initialContactKind,
  isContactPickerView,
} from '../../src/contacts/contacts'
import { contactTexts } from '../../src/contacts/contactTexts'
import { contact } from './support'

// The rules of a contact (SIGN-2048, moved from Sign): what a thing is comes
// from its fields — the kind and the roles — never from a name.

describe('contact rules', () => {
  it('names a role in the language asked for', () => {
    expect(contactRoleLabel('CUSTOMER', 'en')).toBe(contactTexts('en').roles.customer)
    expect(contactRoleLabel('VENDOR', 'zz')).toBe(contactTexts('en').roles.vendor)
  })

  it('starts a new contact as a company when it has an organisation number or a supplier role, else a person', () => {
    expect(initialContactKind(null, [])).toBe('person')
    expect(initialContactKind(null, ['CUSTOMER'])).toBe('person')
    expect(initialContactKind(null, ['VENDOR'])).toBe('company')
    expect(initialContactKind(null, ['SUBCONTRACTOR'])).toBe('company')
    expect(initialContactKind({ org_number: '999888777' }, [])).toBe('company')
    // What was said wins over what the roles suggest.
    expect(initialContactKind({ kind: 'person' }, ['VENDOR'])).toBe('person')
  })

  it('previews a contact for the picker: roles as tags, the contact person, the place', () => {
    const item = contactPickerItem(
      contact('c1', { kind: 'company', name: 'Fjordbygg AS', roles: ['VENDOR', 'CUSTOMER'], contact_name: 'Ola Nordmann', city: ' Bergen ', email: 'post@fjordbygg.test' }),
      'en',
      'All contacts',
    )

    expect(item).toEqual({
      id: 'c1',
      name: 'Fjordbygg AS',
      kind: 'company',
      // The roles follow the fixed order, not the order they were given in.
      tags: [contactTexts('en').roles.customer, contactTexts('en').roles.vendor],
      secondary: 'Ola Nordmann',
      phone: null,
      email: 'post@fjordbygg.test',
      location: 'Bergen',
      group: 'All contacts',
    })
  })

  it('gives the picker its texts by the role it picks for', () => {
    expect(contactPickerScope('CUSTOMER')).toBe('customer')
    expect(contactPickerScope('VENDOR')).toBe('vendor')
    expect(contactPickerScope('SUBCONTRACTOR')).toBe('subcontractor')
    expect(contactPickerScope(null)).toBe('contact')
    expect(isContactPickerView('cards')).toBe(true)
    expect(isContactPickerView('table')).toBe(false)
  })

  it('writes the address on one line, and nothing when there is none', () => {
    expect(contactAddressLine(contact('c1', { address: 'Storgata 12', postal_code: '0155', city: 'Oslo' }))).toBe('Storgata 12, 0155 Oslo')
    expect(contactAddressLine(contact('c1', { city: 'Oslo' }))).toBe('Oslo')
    expect(contactAddressLine(contact('c1'))).toBe('')
    expect(contactAddressLine(null)).toBe('')
  })

  it('lists who something sent to the contact goes to: its own channel first, then the contact persons', () => {
    const company = contact('c1', {
      kind: 'company',
      email: 'post@firma.test',
      contact_name: 'Kari',
      contact_persons: [{ name: 'Per', role: 'Prosjektleder', phone_number: '+4790000000', email: null }],
    })

    expect(contactRecipients(company).map((recipient) => recipient.name)).toEqual(['Kari', 'Per'])
    expect(defaultRecipient(company)?.email).toBe('post@firma.test')
    expect(defaultRecipient(company, company.contact_persons[0])?.name).toBe('Per')
  })

  it('reaches a primary contact person without channels on the company\'s own, and lists one with channels by themselves (SIGN-2073)', () => {
    // The contact name is the primary person. Only a name: the company's channel is theirs, once.
    const onlyName = contact('c1', {
      kind: 'company',
      email: 'post@firma.test',
      contact_name: 'Kari',
      contact_persons: [
        { name: 'Kari', role: 'Daglig leder', phone_number: null, email: null },
        { name: 'Per', role: null, phone_number: '+4790000000', email: null },
      ],
    })

    expect(contactRecipients(onlyName).map((recipient) => [recipient.name, recipient.role, recipient.email, recipient.phone])).toEqual([
      ['Kari', 'Daglig leder', 'post@firma.test', null],
      ['Per', null, null, '+4790000000'],
    ])

    // With channels of their own: a recipient of their own, and the company's channel is the company's.
    const ownChannels = contact('c2', {
      kind: 'company',
      email: 'post@firma.test',
      contact_name: 'Kari',
      contact_persons: [{ name: 'Kari', role: null, phone_number: null, email: 'kari@firma.test' }],
    })

    expect(contactRecipients(ownChannels).map((recipient) => [recipient.name, recipient.email])).toEqual([
      [null, 'post@firma.test'],
      ['Kari', 'kari@firma.test'],
    ])
  })

  it('reads a company domain from an e-mail address, and none from a free mail provider', () => {
    expect(companyEmailDomain('kari@fjordbygg.test')).toBe('fjordbygg.test')
    expect(companyEmailDomain('kari@gmail.com')).toBeNull()
    expect(companyEmailDomain(null)).toBeNull()
  })
})
