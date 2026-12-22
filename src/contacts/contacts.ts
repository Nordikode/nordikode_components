import type { NkContactPickerItem, NkContactPickerView } from '../types/NkContactPicker'
import { contactTexts } from './contactTexts'

/**
 * One contact (SIGN-779): a company or a person the business has a
 * relationship with. Customer, subcontractor and supplier are roles on the
 * contact — never registers of their own. The shape is the contact as core's
 * GraphQL returns it (`Contact`), written by hand so every app shares it;
 * `@nordikode/app-core/contacts` holds the operations that fetch it.
 */
export type ContactRole = 'CUSTOMER' | 'SUBCONTRACTOR' | 'VENDOR'
export type ContactKind = 'person' | 'company'

/** One of a company's other contact persons (`contact_persons`). */
export interface ContactPerson {
  name: string
  role: string | null
  phone_number: string | null
  email: string | null
}

export interface Contact {
  id: string
  /** `person` or `company`. */
  kind: string
  roles: ContactRole[]
  name: string
  company_name: string | null
  org_number: string | null
  website: string | null
  contact_name: string | null
  phone_number: string | null
  email: string | null
  address: string | null
  postal_code: string | null
  city: string | null
  notes: string | null
  tags: string[]
  contact_persons: ContactPerson[]
  /** Subcontractor trades (free-form tags). */
  trades: string[]
  /** Subcontractor rating, 1–5. */
  rating: number | null
  jobs_count: number
  source_key: string | null
  /** Who made the contact: `manual` or `source`. */
  origin: string
  /** ISO 3166-1 alpha-2. */
  country: string | null
  created_at: string | null
  updated_at: string | null
}

export interface ContactPersonInput {
  name: string
  role?: string | null
  phone_number?: string | null
  email?: string | null
}

/** What `createContact` takes. A person needs an e-mail or a phone number. */
export interface ContactInput {
  name: string
  kind?: string | null
  roles?: ContactRole[] | null
  email?: string | null
  phone_number?: string | null
  org_number?: string | null
  website?: string | null
  company_name?: string | null
  contact_name?: string | null
  address?: string | null
  postal_code?: string | null
  city?: string | null
  /** ISO 3166-1 alpha-2. */
  country?: string | null
  notes?: string | null
  tags?: string[] | null
  trades?: string[] | null
  rating?: number | null
  contact_persons?: ContactPersonInput[] | null
}

/** What `updateContact` takes: only the fields that are sent are changed. */
export type ContactUpdateInput = Omit<Partial<ContactInput>, 'name'> & { name?: string | null }

export interface ContactPageMeta {
  total: number
  page: number
  perPage: number
  lastPage: number
  hasNextPage: boolean
  hasPreviousPage: boolean
}

export interface ContactPage {
  items: Contact[]
  meta: ContactPageMeta
}

export interface ContactNote {
  id: string
  contact_id: string
  author_user_id: string | null
  author_name: string
  body: string
  created_at: string | null
}

/** Contacts the register takes for the same one (same organisation number or e-mail). */
export interface ContactDuplicateGroup {
  key: string
  contacts: Contact[]
}

/** The hits of the duplicate check before «New contact» saves (SIGN-784). */
export interface ContactMatchResult {
  /** Same e-mail, phone or organisation number — it IS the same contact. */
  exact: Contact[]
  /** Only the name is alike — a warning with a choice. */
  similar: Contact[]
}

/**
 * Who something sent to the contact goes to (SIGN-1485): the contact's own
 * channel (the main contact, `person` = null) or one of the contact persons.
 */
export interface ContactRecipient {
  person: ContactPerson | null
  name: string | null
  role: string | null
  email: string | null
  phone: string | null
}

/**
 * The recipients a contact has: its own channel first (when it has one), then the contact persons.
 *
 * A company's contact name is its primary contact person (SIGN-2073). A
 * primary person without an e-mail or phone of their own is reached on the
 * company's channel, so that channel carries their name and they are not
 * listed twice; one with their own channels stands as a recipient of their
 * own, and the company's channel is the company's.
 */
export const contactRecipients = (contact: Contact): ContactRecipient[] => {
  const hasOwnChannel = Boolean(contact.email || contact.phone_number)
  const primary = contact.contact_persons[0] ?? null
  const primaryIsTheName = primary !== null && primary.name.trim().toLowerCase() === (contact.contact_name ?? '').trim().toLowerCase()
  const primaryOnOwnChannel = hasOwnChannel && primaryIsTheName && !primary.email && !primary.phone_number
  const own: ContactRecipient[] = hasOwnChannel
    ? [
        {
          person: null,
          name: primaryIsTheName && !primaryOnOwnChannel ? null : contact.contact_name,
          role: primaryOnOwnChannel ? (primary.role ?? null) : null,
          email: contact.email,
          phone: contact.phone_number,
        },
      ]
    : []

  return [
    ...own,
    ...contact.contact_persons.slice(primaryOnOwnChannel ? 1 : 0).map((person) => ({
      person,
      name: person.name,
      role: person.role ?? null,
      email: person.email ?? null,
      phone: person.phone_number ?? null,
    })),
  ]
}

/** The recipient for a chosen company: the chosen person, else the first recipient with an e-mail. */
export const defaultRecipient = (contact: Contact, person: ContactPerson | null = null): ContactRecipient | null => {
  const recipients = contactRecipients(contact)

  if (person) {
    return recipients.find((recipient) => recipient.person === person) ?? null
  }

  return recipients.find((recipient) => recipient.email) ?? recipients[0] ?? null
}

/** The roles in a fixed order — chips, filters and tabs follow it. */
export const CONTACT_ROLES: readonly ContactRole[] = ['CUSTOMER', 'SUBCONTRACTOR', 'VENDOR'] as const

export const contactHasRole = (contact: Pick<Contact, 'roles'>, role: ContactRole): boolean => contact.roles.includes(role)

/** The role's word in the singular («Customer», «Subcontractor», «Supplier») in the user's language. */
export const contactRoleLabel = (role: ContactRole, locale?: string | null): string => {
  const { roles } = contactTexts(locale)

  switch (role) {
    case 'CUSTOMER':
      return roles.customer
    case 'SUBCONTRACTOR':
      return roles.subcontractor
    case 'VENDOR':
      return roles.vendor
  }
}

/**
 * The chip class per role — one neutral tone per role from the theme, never
 * a hex value. Customer is the highlight (tar tint), subcontractor is muted
 * (mauve), supplier is in flight (copper tint). None of them is an action.
 */
export const contactRoleChipClass = (role: ContactRole): string => {
  switch (role) {
    case 'CUSTOMER':
      return 'contact-role-chip--customer'
    case 'SUBCONTRACTOR':
      return 'contact-role-chip--subcontractor'
    case 'VENDOR':
      return 'contact-role-chip--vendor'
  }
}

// Free mail providers are not a company domain.
const FREE_MAIL_DOMAINS = new Set([
  'gmail.com',
  'hotmail.com',
  'hotmail.no',
  'outlook.com',
  'live.com',
  'live.no',
  'icloud.com',
  'me.com',
  'msn.com',
  'yahoo.com',
  'yahoo.no',
  'online.no',
  'proton.me',
  'protonmail.com',
  'example.com',
])

/**
 * The company domain from the contact's e-mail address, to show on the
 * company card. Free addresses give no company domain. The domain is used as
 * text only: it is never sent to a third party to fetch an icon (SIGN-1252).
 */
export const companyEmailDomain = (email?: string | null): string | null => {
  const domain = (email ?? '').split('@')[1]?.trim().toLowerCase()

  if (!domain || FREE_MAIL_DOMAINS.has(domain)) {
    return null
  }

  return domain
}

/** «Street, postal code city» from the contact's address fields; empty when it has none. */
export const contactAddressLine = (contact: Pick<Contact, 'address' | 'postal_code' | 'city'> | null | undefined): string => {
  const street = contact?.address ?? ''
  const place = [contact?.postal_code, contact?.city].filter(Boolean).join(' ')

  return [street, place].filter(Boolean).join(', ')
}

// --- The contact picker (SIGN-1913) ----------------------------------------------------

export const CONTACT_PICKER_VIEWS: readonly NkContactPickerView[] = ['list', 'cards'] as const

export const CONTACT_PICKER_VIEW_DEFAULT: NkContactPickerView = 'list'

export const isContactPickerView = (value: unknown): value is NkContactPickerView =>
  typeof value === 'string' && (CONTACT_PICKER_VIEWS as readonly string[]).includes(value)

/** The texts the picker uses for the role it picks for: «customer», «supplier», «subcontractor» or just «contact». */
export type ContactPickerScope = 'customer' | 'vendor' | 'subcontractor' | 'contact'

export const contactPickerScope = (role: ContactRole | null | undefined): ContactPickerScope => {
  switch (role) {
    case 'CUSTOMER':
      return 'customer'
    case 'VENDOR':
      return 'vendor'
    case 'SUBCONTRACTOR':
      return 'subcontractor'
    default:
      return 'contact'
  }
}

/**
 * The preview of a contact in the picker: the same few facts for every role —
 * name, person or company, roles, contact person, phone, e-mail and place.
 */
export const contactPickerItem = (contact: Contact, locale?: string | null, group: string | null = null): NkContactPickerItem => {
  const contactName = (contact.contact_name ?? '').trim()

  return {
    id: contact.id,
    name: contact.name,
    kind: contact.kind === 'company' ? 'company' : 'person',
    tags: CONTACT_ROLES.filter((role) => contactHasRole(contact, role)).map((role) => contactRoleLabel(role, locale)),
    secondary: contactName !== '' && contactName !== contact.name ? contactName : null,
    phone: contact.phone_number || null,
    email: contact.email || null,
    location: (contact.city ?? '').trim() || null,
    group,
  }
}

// --- The contact form --------------------------------------------------------------------

/** One contact person row in the form. */
export interface ContactPersonForm {
  name: string
  role: string
  phone_number: string
  email: string
}

/** What `ContactQuickCreateForm` holds while the person types; an app may keep it as a draft. */
export interface ContactQuickCreateState {
  name: string
  kind: ContactKind
  phone: string
  email: string
  orgNumber: string
  roles: ContactRole[]
}

/** One row in the list under `ContactSuggestField` (SIGN-2291). */
export interface ContactSuggestItem {
  /** Unique within its group. */
  key: string
  name: string
  kind?: ContactKind | null
  /** The quiet line under the name: phone, e-mail, place. */
  subline?: string | null
}

/** The rows under `ContactSuggestField` that stand under one heading. */
export interface ContactSuggestGroup {
  key: string
  /** The heading over the rows; without one the rows stand alone. */
  title?: string | null
  items: ContactSuggestItem[]
}

/** What `ContactSuggestField` shows when a contact is chosen. */
export interface ContactSuggestChoice {
  name: string
  kind: ContactKind
  subline?: string | null
  /** Not in the register yet: the owner creates it when the form is saved. */
  isNew?: boolean
}

/**
 * Person or company for a new contact: what was said, else a company when it
 * has an organisation number or starts as a subcontractor or supplier, else a
 * person. The role is a field on the contact — nothing is read from a name.
 */
export const initialContactKind = (prefill: Partial<ContactInput> | null | undefined, roles: readonly ContactRole[]): ContactKind =>
  prefill?.kind === 'person'
    ? 'person'
    : prefill?.kind === 'company' ||
        (prefill?.org_number ?? '') !== '' ||
        roles.some((role) => role === 'VENDOR' || role === 'SUBCONTRACTOR')
      ? 'company'
      : 'person'
