/**
 * `@nordikode/components/contacts` (SIGN-2048): the contact register's
 * building blocks — the list, the form, the cards, quick create and the
 * contact field — for every app that has contacts. They moved here from
 * Sign, so Sign and Sketch show one register the same way.
 *
 * The components show what they are handed and say what the person did; the
 * app owns the data. `@nordikode/app-core/contacts` has the data layer (the
 * operations, the store, the search) and the connected picker.
 */
export { default as ContactDetailsCard } from './ContactDetailsCard.vue'
export { default as ContactForm } from './ContactForm.vue'
export { default as ContactListPane } from './ContactListPane.vue'
export { default as ContactPersonsCard } from './ContactPersonsCard.vue'
export { default as ContactPersonsPanel } from './ContactPersonsPanel.vue'
export { default as ContactPickerField } from './ContactPickerField.vue'
export { default as ContactQuickCreateForm } from './ContactQuickCreateForm.vue'
export { default as ContactRoleChip } from './ContactRoleChip.vue'
export { default as ContactSuggestField } from './ContactSuggestField.vue'

export {
  CONTACT_PICKER_VIEWS,
  CONTACT_PICKER_VIEW_DEFAULT,
  CONTACT_ROLES,
  companyEmailDomain,
  contactAddressLine,
  contactHasRole,
  contactPickerItem,
  contactPickerScope,
  contactRecipients,
  contactRoleChipClass,
  contactRoleLabel,
  defaultRecipient,
  initialContactKind,
  isContactPickerView,
} from './contacts'
export type {
  Contact,
  ContactDuplicateGroup,
  ContactInput,
  ContactKind,
  ContactMatchResult,
  ContactNote,
  ContactPage,
  ContactPageMeta,
  ContactPerson,
  ContactPersonForm,
  ContactPersonInput,
  ContactPickerScope,
  ContactQuickCreateState,
  ContactRecipient,
  ContactRole,
  ContactSuggestChoice,
  ContactSuggestGroup,
  ContactSuggestItem,
  ContactUpdateInput,
} from './contacts'

export { contactTextLocales, contactTexts, fillContactText } from './contactTexts'
export type { ContactFormSectionTexts, ContactListScopeTexts, ContactTexts } from './contactTexts'
