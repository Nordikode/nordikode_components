import type { NkAddressLookup, NkContactPickerItem, NkContactPickerView } from './index'

/**
 * `@nordikode/components/contacts` (SIGN-2048): the contact register's
 * building blocks — the list, the form, the cards, quick create and the
 * contact field — for every app that has contacts (Sign, Sketch). The apps
 * own their data; `@nordikode/app-core/contacts` has the data layer and the
 * connected picker.
 *
 * This file is maintained by hand, like `index.d.ts` and `floor-plan.d.ts`:
 * the build does not write it. It is checked, though — `npm run type-check`
 * fails when the values declared here are not the ones `src/contacts`
 * exports (`src/contacts/declarations.check.ts`). A type changed in the
 * source is changed here in the same pull request.
 */

/* ---------- The contact and its rules (src/contacts/contacts.ts) ---------- */

/**
 * One contact (SIGN-779): a company or a person the business has a
 * relationship with. Customer, subcontractor and supplier are roles on the
 * contact — never registers of their own. The shape is the contact as core's
 * GraphQL returns it (`Contact`), written by hand so every app shares it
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
export type ContactUpdateInput = Omit<Partial<ContactInput>, 'name'> & {
  name?: string | null
}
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
/** The recipients a contact has: its own channel first (when it has one), then the contact persons. */
export declare const contactRecipients: (contact: Contact) => ContactRecipient[]
/** The recipient for a chosen company: the chosen person, else the first recipient with an e-mail. */
export declare const defaultRecipient: (contact: Contact, person?: ContactPerson | null) => ContactRecipient | null
/** The roles in a fixed order — chips, filters and tabs follow it. */
export declare const CONTACT_ROLES: readonly ContactRole[]
export declare const contactHasRole: (contact: Pick<Contact, "roles">, role: ContactRole) => boolean
/** The role's word in the singular («Customer», «Subcontractor», «Supplier») in the user's language. */
export declare const contactRoleLabel: (role: ContactRole, locale?: string | null) => string
/**
 * The chip class per role — one neutral tone per role from the theme, never
 * a hex value. Customer is the highlight (tar tint), subcontractor is muted
 * (mauve), supplier is in flight (copper tint). None of them is an action.
 */
export declare const contactRoleChipClass: (role: ContactRole) => string
/**
 * The company domain from the contact's e-mail address, to show on the
 * company card. Free addresses give no company domain. The domain is used as
 * text only: it is never sent to a third party to fetch an icon (SIGN-1252).
 */
export declare const companyEmailDomain: (email?: string | null) => string | null
/** «Street, postal code city» from the contact's address fields; empty when it has none. */
export declare const contactAddressLine: (contact: Pick<Contact, "address" | "postal_code" | "city"> | null | undefined) => string
export declare const CONTACT_PICKER_VIEWS: readonly NkContactPickerView[]
export declare const CONTACT_PICKER_VIEW_DEFAULT: NkContactPickerView
export declare const isContactPickerView: (value: unknown) => value is NkContactPickerView
/** The texts the picker uses for the role it picks for: «customer», «supplier», «subcontractor» or just «contact». */
export type ContactPickerScope = 'customer' | 'vendor' | 'subcontractor' | 'contact'
export declare const contactPickerScope: (role: ContactRole | null | undefined) => ContactPickerScope
/**
 * The preview of a contact in the picker: the same few facts for every role —
 * name, person or company, roles, contact person, phone, e-mail and place.
 */
export declare const contactPickerItem: (contact: Contact, locale?: string | null, group?: string | null) => NkContactPickerItem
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
export declare const initialContactKind: (prefill: Partial<ContactInput> | null | undefined, roles: readonly ContactRole[]) => ContactKind

/* ---------- The texts (src/contacts/contactTexts.ts) ---------- */

/**
 * The texts of the contact components (SIGN-2048): one file per language in
 * `texts/`, named after the language code — the same way as the floor plan's
 * texts. The code has no list of languages: the files are the list, and a
 * language without a file gets the source language. A text with a
 * placeholder (`{name}`, `{count}`) is filled with `fillContactText`.
 */
export interface ContactListScopeTexts {
  /** The filter chip, e.g. «Customers». */
  label: string
  searchPlaceholder: string
  /** The register has none of these yet. */
  empty: string
  /** The search gave nothing. */
  noMatches: string
}
export interface ContactFormSectionTexts {
  title: string
  lead: string
}

export interface ContactTexts {
  roles: {
    customer: string
    subcontractor: string
    vendor: string
    formLabel: string
    formHint: string
  }
  kind: {
    person: string
    company: string
    label: string
  }
  list: {
    title: string
    newContact: string
    /** `{count}`, `{total}`. */
    countOf: string
    sort: string
    sectionContacts: string
    /** `{page}`, `{lastPage}`. */
    pageOf: string
    previousPage: string
    nextPage: string
    scopes: {
      all: ContactListScopeTexts
      customers: ContactListScopeTexts
      suppliers: ContactListScopeTexts
      vendors: ContactListScopeTexts
    }
  }
  fields: {
    name: string
    companyName: string
    contactName: string
    email: string
    phone: string
    switchboard: string
    orgNumber: string
    website: string
    company: string
    address: string
    postalCode: string
    city: string
    tags: string
    notes: string
    contactPersons: string
    personRole: string
    addContactPerson: string
  }
  phone: {
    countryLabel: string
    countryPlaceholder: string
    countryNoResults: string
    invalid: string
  }
  form: {
    addContact: string
    createdToast: string
    updatedToast: string
    deletedToast: string
    saveError: string
    deleteError: string
    /** `{name}`. */
    deleteConfirm: string
    deleteAction: string
    /** The form's sections: a heading and one explaining line each. */
    sections: {
      who: ContactFormSectionTexts
      reach: ContactFormSectionTexts
      address: ContactFormSectionTexts
      more: ContactFormSectionTexts
      persons: ContactFormSectionTexts
    }
  }
  details: {
    title: string
    customerSince: string
    contactSince: string
  }
  persons: {
    primary: string
    call: string
    email: string
    /** `{name}`: the company. */
    lead: string
    addTitle: string
    editTitle: string
    emptyTitle: string
    emptyLead: string
    makePrimary: string
    edit: string
    remove: string
    /** `{name}`: the person. */
    removeConfirm: string
    /** `{company}`. */
    removeMessage: string
    removeAction: string
    saveError: string
    saved: string
    showAll: string
    noChannels: string
    nameHint: string
  }
  quickCreate: {
    name: string
    phone: string
    email: string
    emailInvalid: string
    orgNumber: string
    existsTitle: string
    useExisting: string
    similarTitle: string
    createAnyway: string
    save: string
    createdToast: string
    saveError: string
  }
  picker: {
    searchPlaceholder: string
    empty: string
    /** `{query}`. */
    noMatches: string
    suggested: string
    allContacts: string
    showMore: string
    /** `{role}`. */
    becomesRole: string
    view: string
    viewList: string
    viewCards: string
    selected: string
    change: string
    titleFor: Record<'customer' | 'vendor' | 'subcontractor' | 'contact', string>
    createFor: Record<'customer' | 'vendor' | 'subcontractor' | 'contact', string>
    clearFor: Record<'customer' | 'vendor' | 'subcontractor' | 'contact', string>
  }
  suggest: {
    /** The heading over hits from the register in `ContactSuggestField`. */
    inRegister: string
    /** The name the person typed, in the language's own quote marks (`{name}`). */
    typedName: string
    addAsNewFor: {
      customer: string
      vendor: string
      subcontractor: string
      contact: string
    }
  }
  common: {
    delete: string
    cancel: string
    save: string
    loading: string
    close: string
  }
}
/** The language codes the contact components have texts for. */
export declare const contactTextLocales: () => string[]
/** The texts in the user's language: the language's own file, else the main language's (`pt` for `pt-BR`), else the source language. */
export declare const contactTexts: (locale?: string | null) => ContactTexts
/** Puts the values into the placeholders of a text (`{name}`). A placeholder without a value is left as it is. */
export declare const fillContactText: (template: string, values: Record<string, string | number>) => string

/* ---------- The components ---------- */

type ContactsWithSlots<T, S> = T & {
  new (): {
    $slots: S
  }
}

type ContactRoleChipProps = {
  role: ContactRole
  /** The role is on — off gives an empty, framed chip that can be switched on. */
  active?: boolean
  /** A clickable on/off chip (the form); else display only (the list). */
  toggleable?: boolean
  size?: 'x-small' | 'small'
  disabled?: boolean
  /** The user's language. */
  locale?: string | null
}
export declare const ContactRoleChip: import("vue").DefineComponent<ContactRoleChipProps, {}, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
  toggle: (role: ContactRole) => any
}, string, import("vue").PublicProps, Readonly<ContactRoleChipProps> & Readonly<{
  onToggle?: ((role: ContactRole) => any) | undefined
}>, {}, {}, {}, {}, string, import("vue").ComponentProvideOptions, false, {}, any>

type ContactListPaneProps = {
  /** The user's language. */
  locale?: string | null
  /** The current page — search, role filter and paging are the server's. */
  contacts: Contact[]
  meta: ContactPageMeta | null
  loading: boolean
  search: string
  /** The filter chips under the search, and the one that is on. Without filters there is no chip row. */
  filters?: Array<{
    value: string
    label: string
  }>
  activeFilter?: string
  /** Default: «Search all contacts». */
  searchPlaceholder?: string
  /** What the list says when it is empty. Default: the register's own text, by whether a search is on. */
  emptyText?: string
  canCreate?: boolean
  /** The row marked as chosen. With the list first (SIGN-1888) none is. */
  selectedId?: string
  sortAscending?: boolean
  /** The page is ranked by the server (SIGN-1991): its order stands, without letter heads. */
  ranked?: boolean
  /** A contact is open — the list is hidden but stays mounted. */
  detailOpen?: boolean
  /** False hides the contacts and their count (the owner shows only its own rows). */
  showContacts?: boolean
  /** The list also holds the owner's rows in `#extra-list`. */
  combined?: boolean
  /** How many rows the owner shows in `#extra-list`. */
  extraCount?: number
  headingTag?: 'h1' | 'h2' | 'h3'
}
declare const ContactListPaneSlot11: {}, ContactListPaneSlot66: {
  contact: Contact
}, ContactListPaneSlot82: {}
type ContactListPaneSlots = {} & {
  actions?: (props: typeof ContactListPaneSlot11) => any
} & {
  'row-meta'?: (props: typeof ContactListPaneSlot66) => any
} & {
  'extra-list'?: (props: typeof ContactListPaneSlot82) => any
} & {
  sort?: (props: typeof ContactListPaneSlot11) => any
} & {
  'list-head'?: (props: typeof ContactListPaneSlot11) => any
} & {
  'columns-head'?: (props: typeof ContactListPaneSlot11) => any
} & {
  'row-columns'?: (props: typeof ContactListPaneSlot66) => any
}
declare const ContactListPaneBase: import("vue").DefineComponent<ContactListPaneProps, {}, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
  filter: (value: string) => any
  select: (id: string) => any
  "update:search": (value: string) => any
  create: () => any
  page: (delta: number) => any
  toggleSort: () => any
}, string, import("vue").PublicProps, Readonly<ContactListPaneProps> & Readonly<{
  onFilter?: ((value: string) => any) | undefined
  onSelect?: ((id: string) => any) | undefined
  "onUpdate:search"?: ((value: string) => any) | undefined
  onCreate?: (() => any) | undefined
  onPage?: ((delta: number) => any) | undefined
  onToggleSort?: (() => any) | undefined
}>, {
  filters: Array<{
    value: string
    label: string
  }>
  selectedId: string
  canCreate: boolean
  locale: string | null
  headingTag: "h1" | "h2" | "h3"
  searchPlaceholder: string
  detailOpen: boolean
  emptyText: string
  activeFilter: string
  sortAscending: boolean
  ranked: boolean
  showContacts: boolean
  combined: boolean
  extraCount: number
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, false, {}, any>
export declare const ContactListPane: ContactsWithSlots<typeof ContactListPaneBase, ContactListPaneSlots>

type ContactFormProps = {
  /** The user's language. */
  locale?: string | null
  /** The contact that is changed; null = a new contact. */
  contact?: Contact | null
  /** What a new contact starts with (e.g. the supplier read from a price list). */
  initialValues?: Partial<ContactInput> | null
  /** The roles a new contact starts with (the tab's role). */
  initialRoles?: readonly ContactRole[]
  /** The roles the person may switch on and off here. Default: all. */
  editableRoles?: readonly ContactRole[]
  /** The company's country (ISO 3166-1 alpha-2): the phone fields start with it. Never a constant. */
  defaultCountryCode?: string | null
  /** Address suggestions for the street field. Without it the field is a plain text field. */
  addressLookup?: NkAddressLookup | null
  saving?: boolean
  /** The owner has its own save bar: the form's «Cancel» and «Save» are left out. */
  hideActions?: boolean
  /** `cards`: every section is a surface of its own. `flat` (default): the owner's surface, sections divided by a line. */
  surface?: 'flat' | 'cards'
  /** The owner keeps the contact persons somewhere else: the form neither shows nor sends them. */
  hideContactPersons?: boolean
  /** The level of the section headings, under the owner's own heading. */
  headingTag?: 'h2' | 'h3' | 'h4'
}
declare const ContactFormSlot76: {
  hasRole: (role: ContactRole) => boolean
  roles: ContactRole[]
}
type ContactFormSlots = {} & {
  'role-fields'?: (props: typeof ContactFormSlot76) => any
} & {
  'role-head'?: (props: typeof ContactFormSlot76 & { headingTag: 'h2' | 'h3' | 'h4' }) => any
}
declare const ContactFormBase: import("vue").DefineComponent<ContactFormProps, {
  submit: () => void
  reset: () => void
  valid: import("vue").ComputedRef<boolean>
  dirty: import("vue").ComputedRef<boolean>
}, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
  cancel: () => any
  submit: (input: ContactInput) => any
  "update:dirty": (dirty: boolean) => any
  "update:valid": (valid: boolean) => any
}, string, import("vue").PublicProps, Readonly<ContactFormProps> & Readonly<{
  onCancel?: (() => any) | undefined
  onSubmit?: ((input: ContactInput) => any) | undefined
  "onUpdate:dirty"?: ((dirty: boolean) => any) | undefined
  "onUpdate:valid"?: ((valid: boolean) => any) | undefined
}>, {
  locale: string | null
  defaultCountryCode: string | null
  contact: Contact | null
  initialValues: Partial<ContactInput> | null
  initialRoles: readonly ContactRole[]
  editableRoles: readonly ContactRole[]
  addressLookup: NkAddressLookup | null
  saving: boolean
  hideActions: boolean
  surface: 'flat' | 'cards'
  hideContactPersons: boolean
  headingTag: 'h2' | 'h3' | 'h4'
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, false, {}, any>
export declare const ContactForm: ContactsWithSlots<typeof ContactFormBase, ContactFormSlots>

type ContactDetailsCardProps = {
  /** The user's language. */
  locale?: string | null
  contact: Contact
  canDelete?: boolean
  /** Leaves out organisation number and website (the owner shows them in a card of its own). */
  hideOrganisation?: boolean
}
export declare const ContactDetailsCard: import("vue").DefineComponent<ContactDetailsCardProps, {}, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
  delete: () => any
}, string, import("vue").PublicProps, Readonly<ContactDetailsCardProps> & Readonly<{
  onDelete?: (() => any) | undefined
}>, {
  locale: string | null
  canDelete: boolean
  hideOrganisation: boolean
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, false, {}, any>

type ContactPersonsCardProps = {
  /** The user's language. */
  locale?: string | null
  contact: Contact
}
declare const ContactPersonsCardSlot11: {
  person: import("./contacts").ContactPerson
}
type ContactPersonsCardSlots = {} & {
  'person-actions'?: (props: typeof ContactPersonsCardSlot11) => any
} & {
  'head-action'?: (props: {}) => any
}
declare const ContactPersonsCardBase: import("vue").DefineComponent<ContactPersonsCardProps, {}, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {}, string, import("vue").PublicProps, Readonly<ContactPersonsCardProps> & Readonly<{}>, {
  locale: string | null
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, false, {}, any>
export declare const ContactPersonsCard: ContactsWithSlots<typeof ContactPersonsCardBase, ContactPersonsCardSlots>

type ContactPersonsPanelProps = {
  /** The user's language. */
  locale?: string | null
  contact: Contact
  /** The person may change the contact: the actions are there. */
  canManage?: boolean
  /** Saves the contact with this list of contact persons. Rejects when it could not. */
  save: (persons: ContactPersonInput[]) => Promise<void>
  /** The company's country (ISO 3166-1 alpha-2): the phone field starts with it. Never a constant. */
  defaultCountryCode?: string | null
  headingTag?: 'h2' | 'h3' | 'h4'
}
type ContactPersonsPanelSlots = {} & {
  'person-actions'?: (props: typeof ContactPersonsCardSlot11) => any
}
declare const ContactPersonsPanelBase: import("vue").DefineComponent<ContactPersonsPanelProps, {}, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {}, string, import("vue").PublicProps, Readonly<ContactPersonsPanelProps> & Readonly<{}>, {
  locale: string | null
  defaultCountryCode: string | null
  canManage: boolean
  headingTag: 'h2' | 'h3' | 'h4'
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, false, {}, any>
export declare const ContactPersonsPanel: ContactsWithSlots<typeof ContactPersonsPanelBase, ContactPersonsPanelSlots>

type ContactQuickCreateFormProps = {
  /** The user's language. */
  locale?: string | null
  /** The role the context is about — chosen from the start in the role chips. */
  preferRole?: ContactRole | null
  /** What the form starts with (the name from the search field, the supplier read from a price list …). */
  prefill?: Partial<ContactInput> | null
  /** The heading over the form; left out when the picker already has a title. */
  title?: string | null
  autofocus?: boolean
  /** The roles the person may switch on and off here. Default: all. */
  editableRoles?: readonly ContactRole[]
  /** The company's country (ISO 3166-1 alpha-2): the phone field starts with it. Never a constant. */
  defaultCountryCode?: string | null
  /** The hits of the last duplicate check; null = not checked for what stands in the fields. */
  matches?: ContactMatchResult | null
  checking?: boolean
  saving?: boolean
  /** A draft the owner keeps: asked for each time the form starts, and wins over the prefill. */
  draft?: (() => ContactQuickCreateState | null) | null
  /** The form starts again when this changes (the owner's draft key). */
  resetKey?: string | null
}
export declare const ContactQuickCreateForm: import("vue").DefineComponent<ContactQuickCreateFormProps, {
  reset: () => void
  input: () => ContactInput | null
  valid: import("vue").ComputedRef<boolean>
}, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
  cancel: () => any
  submit: (input: ContactInput) => any
  change: (state: ContactQuickCreateState) => any
  createAnyway: (input: ContactInput) => any
  useExisting: (contact: Contact) => any
  invalidate: () => any
}, string, import("vue").PublicProps, Readonly<ContactQuickCreateFormProps> & Readonly<{
  onCancel?: (() => any) | undefined
  onSubmit?: ((input: ContactInput) => any) | undefined
  onChange?: ((state: ContactQuickCreateState) => any) | undefined
  onCreateAnyway?: ((input: ContactInput) => any) | undefined
  onUseExisting?: ((contact: Contact) => any) | undefined
  onInvalidate?: (() => any) | undefined
}>, {
  title: string | null
  autofocus: boolean
  matches: ContactMatchResult | null
  locale: string | null
  draft: (() => ContactQuickCreateState | null) | null
  defaultCountryCode: string | null
  editableRoles: readonly ContactRole[]
  saving: boolean
  preferRole: ContactRole | null
  prefill: Partial<ContactInput> | null
  checking: boolean
  resetKey: string | null
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, false, {}, any>

type ContactPickerFieldProps = {
  /** The user's language. */
  locale?: string | null
  /** The chosen contact's id. */
  modelValue: string | null
  /** The chosen contact; null while it is fetched (the field then says «Loading…»). */
  contact?: Contact | null
  /** The role the context is about: gives the texts («Select customer»). */
  preferRole?: ContactRole | null
  /** The label over the field. With `density="compact"` it is not shown, but is the field's name. */
  label?: string | null
  hint?: string | null
  density?: 'default' | 'comfortable' | 'compact'
  clearable?: boolean
  disabled?: boolean
}
declare const ContactPickerFieldSlot35: {}
type ContactPickerFieldSlots = {} & {
  default?: (props: typeof ContactPickerFieldSlot35) => any
}
declare const ContactPickerFieldBase: import("vue").DefineComponent<ContactPickerFieldProps, {}, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
  open: () => any
  clear: () => any
}, string, import("vue").PublicProps, Readonly<ContactPickerFieldProps> & Readonly<{
  onOpen?: (() => any) | undefined
  onClear?: (() => any) | undefined
}>, {
  density: "default" | "comfortable" | "compact"
  label: string | null
  disabled: boolean
  clearable: boolean
  hint: string | null
  locale: string | null
  contact: Contact | null
  preferRole: ContactRole | null
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, false, {}, any>
export declare const ContactPickerField: ContactsWithSlots<typeof ContactPickerFieldBase, ContactPickerFieldSlots>

type ContactSuggestFieldProps = {
  /** The user's language. */
  locale?: string | null
  /** The field's label, also over the chosen contact. */
  label: string
  /** The field's name. Required: the browser's own suggestions can only be stopped on a field with a name. */
  name: string
  /** The role the context is about: gives the texts («Add as new customer»). */
  preferRole?: ContactRole | null
  /** The text in the field. */
  search?: string
  /** The rows under the field, heading by heading. Empty groups are not shown. */
  groups?: ContactSuggestGroup[]
  /** What is chosen; null shows the field. */
  chosen?: ContactSuggestChoice | null
  /** The owner can create a contact: a typed name gets the row «Add as new …». */
  allowCreate?: boolean
  /** The owner is searching. */
  loading?: boolean
  /** The product filled the choice in itself: the surface says so until the person changes it. */
  prefilled?: boolean
  disabled?: boolean
  errorMessages?: string | string[]
}
export declare const ContactSuggestField: import("vue").DefineComponent<ContactSuggestFieldProps, {
  focus: () => void | undefined
}, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
  "update:search": (value: string) => any
  pick: (item: ContactSuggestItem) => any
  create: (name: string) => any
  commit: (name: string) => any
  clear: () => any
  "update:kind": (kind: ContactKind) => any
}, string, import("vue").PublicProps, Readonly<ContactSuggestFieldProps> & Readonly<{
  "onUpdate:search"?: ((value: string) => any) | undefined
  onPick?: ((item: ContactSuggestItem) => any) | undefined
  onCreate?: ((name: string) => any) | undefined
  onCommit?: ((name: string) => any) | undefined
  onClear?: (() => any) | undefined
  "onUpdate:kind"?: ((kind: ContactKind) => any) | undefined
}>, {
  search: string
  disabled: boolean
  loading: boolean
  locale: string | null
  preferRole: ContactRole | null
  groups: ContactSuggestGroup[]
  chosen: ContactSuggestChoice | null
  allowCreate: boolean
  prefilled: boolean
  errorMessages: string | string[]
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, false, {}, any>


// Only what is exported above is part of the entry.
export {}
