/// <reference types="vite/client" />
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

const SOURCE_LOCALE = 'en'

const texts = new Map<string, ContactTexts>(
  Object.entries(import.meta.glob('./texts/*.json', { eager: true, import: 'default' })).map(([path, file]) => [
    path.replace(/^.*\/([^/]+)\.json$/, '$1').toLowerCase(),
    file as ContactTexts,
  ]),
)

/** The language codes the contact components have texts for. */
export const contactTextLocales = (): string[] => [...texts.keys()].sort()

/** The texts in the user's language: the language's own file, else the main language's (`pt` for `pt-BR`), else the source language. */
export const contactTexts = (locale?: string | null): ContactTexts => {
  const code = (locale ?? '').trim().toLowerCase()

  return texts.get(code) ?? texts.get(code.split('-')[0] ?? '') ?? (texts.get(SOURCE_LOCALE) as ContactTexts)
}

/** Puts the values into the placeholders of a text (`{name}`). A placeholder without a value is left as it is. */
export const fillContactText = (template: string, values: Record<string, string | number>): string =>
  template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match))
