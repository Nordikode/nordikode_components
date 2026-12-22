// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import ContactQuickCreateForm from '../../src/contacts/ContactQuickCreateForm.vue'
import type { ContactInput, ContactQuickCreateState } from '../../src/contacts/contacts'
import { contactTexts } from '../../src/contacts/contactTexts'
import { buttonByText, contact, fieldByLabel, installBrowserStubs, mountComponent, settle, type, unmountAll } from './support'

// Quick create (SIGN-784; the form shared in SIGN-2048): the small form that
// lives in the picker. What is guarded: the owner is handed the input to
// check and save, an exact hit can only be used — never created again — and
// what the person typed survives the redraws a picker goes through.

const texts = contactTexts('en')

beforeAll(installBrowserStubs)
afterEach(unmountAll)

const mountForm = (props: Record<string, unknown> = {}) =>
  mountComponent(ContactQuickCreateForm, { locale: 'en', ...props }, ['submit', 'createAnyway', 'useExisting', 'cancel', 'change', 'invalidate'])

describe('ContactQuickCreateForm', () => {
  it('starts with the role the context is about, and a supplier as a company', () => {
    const form = mountForm({ preferRole: 'VENDOR', prefill: { name: 'Byggkompaniet' } })

    expect((fieldByLabel(form.host, texts.fields.companyName) as HTMLInputElement).value).toBe('Byggkompaniet')
    expect(buttonByText(form.host, texts.roles.vendor)?.getAttribute('aria-pressed')).toBe('true')
    expect(fieldByLabel(form.host, texts.quickCreate.orgNumber)).not.toBeNull()
  })

  it('hands the owner the input on «Save», and nothing while the form is not valid', async () => {
    const form = mountForm({ preferRole: 'CUSTOMER', prefill: { name: 'Kari Hansen' } })

    // An e-mail that is typed must be one.
    await type(fieldByLabel(form.host, texts.quickCreate.email), 'kari')
    buttonByText(form.host, texts.quickCreate.save)?.click()
    await settle()
    expect(form.emitted('submit')).toEqual([])
    expect((form.exposed().input as () => ContactInput | null)()).toBeNull()

    await type(fieldByLabel(form.host, texts.quickCreate.email), 'kari@example.test')
    buttonByText(form.host, texts.quickCreate.save)?.click()
    await settle()

    expect(form.emitted('submit')).toEqual([
      [{ name: 'Kari Hansen', kind: 'person', roles: ['CUSTOMER'], email: 'kari@example.test', phone_number: null, org_number: null, website: null, country: null }],
    ])
  })

  it('saves a person with only a name: e-mail and phone are optional (SIGN-2291)', async () => {
    const form = mountForm({ preferRole: 'CUSTOMER', prefill: { name: 'Kari Hansen' } })

    buttonByText(form.host, texts.quickCreate.save)?.click()
    await settle()

    expect(form.emitted('submit')).toEqual([
      [{ name: 'Kari Hansen', kind: 'person', roles: ['CUSTOMER'], email: null, phone_number: null, org_number: null, website: null, country: null }],
    ])
  })

  it('Enter in a field saves the contact and never reaches a form outside the card (SIGN-1833)', async () => {
    const form = mountForm({ prefill: { name: 'Kari Hansen', email: 'kari@example.test' } })
    const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })

    fieldByLabel(form.host, texts.quickCreate.email)?.dispatchEvent(event)
    await settle()

    expect(event.defaultPrevented).toBe(true)
    expect(form.emitted('submit')).toHaveLength(1)
  })

  it('an exact hit can only be used: «Save» is off and there is no «Create anyway»', async () => {
    const existing = contact('c9', { name: 'Kari Hansen', email: 'kari@example.test' })
    const form = mountForm({ prefill: { name: 'Kari Hansen', email: 'kari@example.test' }, matches: { exact: [existing], similar: [] } })

    expect(form.host.textContent).toContain(texts.quickCreate.existsTitle)
    expect(buttonByText(form.host, texts.quickCreate.createAnyway)).toBeNull()
    expect((buttonByText(form.host, texts.quickCreate.save) as HTMLButtonElement).disabled).toBe(true)

    buttonByText(form.host, texts.quickCreate.useExisting)?.click()
    await settle()
    expect(form.emitted('useExisting')).toEqual([[existing]])
  })

  it('a like name is a warning with a choice: «Create anyway» hands over the input', async () => {
    const form = mountForm({
      prefill: { name: 'Kari Hansen', email: 'kari@example.test' },
      matches: { exact: [], similar: [contact('c9', { name: 'Kari Hansen' })] },
    })

    expect(form.host.textContent).toContain(texts.quickCreate.similarTitle)
    buttonByText(form.host, texts.quickCreate.createAnyway)?.click()
    await settle()

    expect(form.emitted('createAnyway')).toHaveLength(1)
    expect((form.emitted('createAnyway')[0]?.[0] as ContactInput).name).toBe('Kari Hansen')
  })

  it('says when the fields the check looked at change, and carries everything typed for a draft', async () => {
    const form = mountForm({ prefill: { name: 'Kari' } })
    const before = form.emitted('invalidate').length

    await type(fieldByLabel(form.host, texts.quickCreate.name), 'Kari Hansen')

    expect(form.emitted('invalidate').length).toBeGreaterThan(before)
    expect(form.emitted('change').at(-1)?.[0]).toMatchObject({ name: 'Kari Hansen', kind: 'person', roles: [] })
  })

  it('a draft wins over the prefill, and a redraw with the same prefill keeps what was typed (SIGN-1863)', async () => {
    const draft: ContactQuickCreateState = { name: 'Påbegynt AS', kind: 'company', phone: '', email: 'post@pabegynt.test', orgNumber: '', roles: ['SUBCONTRACTOR'] }
    const form = mountForm({ prefill: { name: 'Fra søket' }, draft: () => draft })

    expect((fieldByLabel(form.host, texts.fields.companyName) as HTMLInputElement).value).toBe('Påbegynt AS')

    await type(fieldByLabel(form.host, texts.fields.companyName), 'Påbegynt Bygg AS')
    // A new object with the same content is not a new prefill.
    form.props.prefill = { name: 'Fra søket' }
    await nextTick()

    expect((fieldByLabel(form.host, texts.fields.companyName) as HTMLInputElement).value).toBe('Påbegynt Bygg AS')
  })

  it('says what the contact becomes when the context\'s role is switched off', async () => {
    const form = mountForm({ preferRole: 'CUSTOMER', prefill: { name: 'Kari Hansen' } })

    buttonByText(form.host, texts.roles.customer)?.click()
    await nextTick()

    expect(form.host.textContent).toContain(texts.picker.becomesRole.replace('{role}', texts.roles.customer.toLowerCase()))
  })
})
