// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { h, nextTick } from 'vue'
import ContactForm from '../../src/contacts/ContactForm.vue'
import type { ContactInput } from '../../src/contacts/contacts'
import { contactTexts } from '../../src/contacts/contactTexts'
import type { NkAddressLookup } from '../../src/types/NkAddressLookup'
import { buttonByText, contact, fieldByLabel, installBrowserStubs, mountComponent, settle, type, unmountAll } from './support'

// The contact form (SIGN-2048, moved from Sign) is the one form for a new
// contact and for changing one, in every app. What is guarded: it starts from
// the contact, hands the owner exactly the input the register takes, lets
// the person switch only the roles the app allows, and never loses what was
// typed because the contact changed underneath.

const texts = contactTexts('en')

beforeAll(installBrowserStubs)
afterEach(unmountAll)

const submitted = (mounted: ReturnType<typeof mountComponent>): ContactInput => mounted.emitted('submit')[0]?.[0] as ContactInput

const mountForm = (props: Record<string, unknown> = {}, slots: Record<string, (props: never) => unknown> = {}) =>
  mountComponent(ContactForm, { locale: 'en', ...props }, ['submit', 'cancel', 'update:dirty', 'update:valid'], slots)

describe('ContactForm', () => {
  it('starts a new contact as a person without roles, and only the name is required (SIGN-2291)', async () => {
    const form = mountForm()

    buttonByText(form.host, texts.common.save)?.click()
    await settle()
    expect(form.emitted('submit')).toEqual([])
    expect(form.emitted('update:valid').at(-1)).toEqual([false])

    await type(fieldByLabel(form.host, texts.fields.name), 'Kari Hansen')
    expect(form.emitted('update:valid').at(-1)).toEqual([true])

    await type(fieldByLabel(form.host, texts.fields.email), 'kari@example.test')
    buttonByText(form.host, texts.common.save)?.click()
    await settle()

    expect(submitted(form)).toEqual({
      name: 'Kari Hansen',
      kind: 'person',
      roles: [],
      email: 'kari@example.test',
      phone_number: null,
      org_number: null,
      website: null,
      company_name: null,
      address: null,
      postal_code: null,
      city: null,
      notes: null,
      tags: [],
      contact_persons: [],
    })
  })

  it('is laid out in sections with a heading each, and every section is a surface of its own on a page', () => {
    const flat = mountForm()

    for (const section of Object.values(texts.form.sections)) {
      expect(flat.host.textContent).toContain(section.title)
    }

    expect(flat.host.querySelector('.contact-form--flat')).not.toBeNull()
    expect(flat.host.querySelectorAll('h3.contact-form-title').length).toBe(5)

    const cards = mountForm({ surface: 'cards', headingTag: 'h2' })

    expect(cards.host.querySelector('.contact-form--cards')).not.toBeNull()
    expect(cards.host.querySelectorAll('h2.contact-form-title').length).toBe(5)
  })

  it('neither shows nor sends the contact persons when the owner keeps them somewhere else', async () => {
    const form = mountForm({
      hideContactPersons: true,
      contact: contact('c1', {
        kind: 'company',
        name: 'Hansen Bygg AS',
        contact_persons: [{ name: 'Ola Nordmann', role: null, phone_number: null, email: null }],
      }),
    })

    expect(form.host.textContent).not.toContain(texts.form.sections.persons.title)
    expect(form.host.textContent).not.toContain(texts.fields.addContactPerson)

    buttonByText(form.host, texts.common.save)?.click()
    await settle()

    // Not sent at all: a save of the form never touches the persons the contact has.
    expect('contact_persons' in submitted(form)).toBe(false)
  })

  it('has no field for the contact person of a company: a prefilled contact name is the first contact person (SIGN-2073)', async () => {
    const form = mountForm({ initialRoles: ['VENDOR'], initialValues: { name: 'Byggkompaniet AS', contact_name: 'Ola Nordmann' } })

    expect(fieldByLabel(form.host, texts.fields.contactName)).toBeNull()

    buttonByText(form.host, texts.common.save)?.click()
    await settle()

    const input = submitted(form)

    // The register keeps the name in step with the list: the form sends the list.
    expect('contact_name' in input).toBe(false)
    expect(input.contact_persons).toEqual([{ name: 'Ola Nordmann', role: null, phone_number: null, email: null }])
  })

  it('starts from the roles and the prefill it is handed: a supplier is a company', () => {
    const form = mountForm({ initialRoles: ['VENDOR'], initialValues: { name: 'Byggkompaniet AS', org_number: '999888777' } })

    expect((fieldByLabel(form.host, texts.fields.companyName) as HTMLInputElement).value).toBe('Byggkompaniet AS')
    expect((fieldByLabel(form.host, texts.fields.orgNumber) as HTMLInputElement).value).toBe('999888777')
    expect(buttonByText(form.host, texts.roles.vendor)?.getAttribute('aria-pressed')).toBe('true')
  })

  it('changes a contact: the fields hold what it has, a company may stand with only a name, and the country is left alone', async () => {
    const form = mountForm({
      contact: contact('c1', {
        kind: 'company',
        roles: ['CUSTOMER'],
        name: 'Fjordbygg AS',
        contact_name: 'Ola Nordmann',
        address: 'Storgata 12',
        postal_code: '0155',
        city: 'Oslo',
        country: 'NO',
        tags: ['hytte'],
        contact_persons: [{ name: 'Per', role: null, phone_number: null, email: 'per@fjordbygg.test' }],
      }),
    })

    expect(form.exposed().dirty).toBe(false)
    await type(fieldByLabel(form.host, texts.fields.companyName), 'Fjordbygg Entreprenør AS')
    expect(form.emitted('update:dirty').at(-1)).toEqual([true])

    ;(form.exposed().submit as () => void)()
    await settle()

    const input = submitted(form)

    expect(input).toMatchObject({
      name: 'Fjordbygg Entreprenør AS',
      kind: 'company',
      roles: ['CUSTOMER'],
      address: 'Storgata 12',
      postal_code: '0155',
      city: 'Oslo',
      tags: ['hytte'],
      contact_persons: [{ name: 'Per', role: null, phone_number: null, email: 'per@fjordbygg.test' }],
    })
    // The form has no country field: it never sends one it was not told, so a save cannot clear it.
    expect('country' in input).toBe(false)
    // Fields in the owner's slot (trades, rating) are the owner's to add.
    expect('trades' in input).toBe(false)
  })

  it('lets the person switch only the roles the app allows, and shows the others the contact has as they are', async () => {
    const form = mountForm({
      contact: contact('c1', { kind: 'company', name: 'Rørfix AS', roles: ['SUBCONTRACTOR'] }),
      editableRoles: ['CUSTOMER'],
    })

    const customer = buttonByText(form.host, texts.roles.customer)
    const subcontractor = buttonByText(form.host, texts.roles.subcontractor)

    // The supplier role is neither the contact's nor the app's to switch: it is not offered.
    expect(buttonByText(form.host, texts.roles.vendor)).toBeNull()
    expect(subcontractor?.getAttribute('role')).toBeNull()

    subcontractor?.click()
    customer?.click()
    await nextTick()
    ;(form.exposed().submit as () => void)()
    await settle()

    expect(submitted(form).roles).toEqual(['SUBCONTRACTOR', 'CUSTOMER'])
  })

  it('gives the owner the roles in the form for its own fields', async () => {
    const seen: string[][] = []
    const form = mountForm(
      { initialRoles: ['SUBCONTRACTOR'] },
      {
        'role-fields': (({ roles, hasRole }: { roles: string[]; hasRole: (role: string) => boolean }) => {
          seen.push([...roles])

          return hasRole('SUBCONTRACTOR') ? h('div', { class: 'owner-fields' }, 'Trades') : null
        }) as never,
      },
    )

    expect(form.host.querySelector('.owner-fields')?.textContent).toBe('Trades')

    buttonByText(form.host, texts.roles.subcontractor)?.click()
    await nextTick()
    expect(form.host.querySelector('.owner-fields')).toBeNull()
    expect(seen.at(-1)).toEqual([])
  })

  it('fills postal code, city and the country from a picked address', async () => {
    const lookup: NkAddressLookup = {
      suggest: async () => ({ available: true, attribution: null, suggestions: [{ placeId: 'p1', primary: 'Storgatan 5', secondary: 'Göteborg' }] }),
      resolve: async () => ({ address: 'Storgatan 5', postalCode: '411 24', city: 'Göteborg', countryCode: 'SE', singleLine: 'Storgatan 5, 411 24 Göteborg' }),
    }
    const form = mountForm({ addressLookup: lookup, initialValues: { name: 'Kund AB', kind: 'company' } })
    const address = fieldByLabel(form.host, texts.fields.address) as HTMLInputElement

    address.focus()
    address.dispatchEvent(new Event('focus'))
    await type(address, 'Storgatan')
    await new Promise((resolve) => setTimeout(resolve, 350))
    await settle()
    document.body.querySelector<HTMLElement>('.nk-address-field__item')?.click()
    await settle()
    ;(form.exposed().submit as () => void)()
    await settle()

    expect(submitted(form)).toMatchObject({ address: 'Storgatan 5', postal_code: '411 24', city: 'Göteborg', country: 'SE' })
  })

  it('keeps what the person typed when the contact changes underneath, until it is reset', async () => {
    const form = mountForm({ contact: contact('c1', { name: 'Kari Hansen', email: 'kari@example.test' }) })

    await type(fieldByLabel(form.host, texts.fields.name), 'Kari H. Hansen')
    form.props.contact = contact('c1', { name: 'Kari Olsen', email: 'kari@example.test' })
    await nextTick()
    expect((fieldByLabel(form.host, texts.fields.name) as HTMLInputElement).value).toBe('Kari H. Hansen')

    ;(form.exposed().reset as () => void)()
    await nextTick()
    expect((fieldByLabel(form.host, texts.fields.name) as HTMLInputElement).value).toBe('Kari Olsen')
    expect(form.exposed().dirty).toBe(false)
  })

  it('an empty address field looks empty: the label rests in the field, as in the fields beside it', async () => {
    const form = mountForm()
    const addressField = fieldByLabel(form.host, texts.fields.address)?.closest('.v-field')
    const cityField = fieldByLabel(form.host, texts.fields.city)?.closest('.v-field')

    expect(cityField?.classList.contains('v-field--dirty')).toBe(false)
    expect(addressField?.classList.contains('v-field--dirty')).toBe(false)
    expect(addressField?.classList.contains('v-field--active')).toBe(false)

    // A contact without an address starts the same way, and saves no address.
    const edit = mountForm({ contact: contact('c1', { name: 'Kari Hansen', email: 'kari@example.test', address: null }) })

    expect(fieldByLabel(edit.host, texts.fields.address)?.closest('.v-field')?.classList.contains('v-field--dirty')).toBe(false)
    ;(edit.exposed().submit as () => void)()
    await settle()
    expect(submitted(edit).address).toBeNull()
  })

  it('drops contact person rows without a name, and leaves its own buttons out when the owner has a save bar', async () => {
    const form = mountForm({ hideActions: true, initialValues: { name: 'Firma AS', kind: 'company' } })

    expect(buttonByText(form.host, texts.common.save)).toBeNull()

    buttonByText(form.host, texts.fields.addContactPerson)?.click()
    await nextTick()
    ;(form.exposed().submit as () => void)()
    await settle()

    expect(submitted(form).contact_persons).toEqual([])
  })

  it('does not hand over anything while a save is under way', async () => {
    const form = mountForm({ saving: true, initialValues: { name: 'Firma AS', kind: 'company' } })

    ;(form.exposed().submit as () => void)()
    await settle()

    expect(form.emitted('submit')).toEqual([])
  })
})
