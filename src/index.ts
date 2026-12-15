// Menyer og nedtrekkslister (SIGN-2237): menystilen fra Sign gjelder hver
// `v-menu` med en liste og listen i `v-select`/`v-autocomplete`/`v-combobox`
// i alle Vuetify-appene. Den ligger i `style.css`, som appene alt laster.
import './components/menus.css'
// Avkrysningsbokser og radioknapper (SIGN-2238): luft ved boksen, boksen ved
// tittelen og jevn avstand mellom radiovalg i alle Vuetify-appene. Også i
// `style.css`.
import './components/selectionControls.css'

export { default as IdentityAvatar } from './components/IdentityAvatar.vue'
export { default as NkConfirmDialog } from './components/NkConfirmDialog.vue'
export { default as NkContactPickerDialog } from './components/NkContactPickerDialog.vue'
export { default as NkConversation } from './components/NkConversation.vue'
export { default as NkConversationListItem } from './components/NkConversationListItem.vue'
export { default as NkDialog } from './components/NkDialog.vue'
export { default as NkEmptyState } from './components/NkEmptyState.vue'
export { default as NkSkeleton } from './components/NkSkeleton.vue'
export { default as NkSortMenu } from './components/NkSortMenu.vue'
export { default as NkListPane } from './components/NkListPane.vue'
export { default as NkMessageComposer } from './components/NkMessageComposer.vue'
export { default as NkSheet } from './components/NkSheet.vue'
export { default as NkStatusChip } from './components/NkStatusChip.vue'
export { default as NkTemplateField } from './components/NkTemplateField.vue'
export { default as NkTradeSelect } from './components/NkTradeSelect.vue'
export { default as PhoneNumberInput } from './components/PhoneNumberInput.vue'

export type { SharedLocale } from './types/SharedLocale'
export type { NkSortMenuOption } from './types/NkSortMenu'
export type { NkStatusChipTone } from './types/NkStatusChipTone'
export type { NkStatusChipSize } from './types/NkStatusChipSize'
export type { NkEmptyStateSize } from './types/NkEmptyStateSize'
export type { NkConfirmDialogTone } from './types/NkConfirmDialogTone'
export type { NkContactPickerFilter, NkContactPickerItem, NkContactPickerLabels, NkContactPickerView } from './types/NkContactPicker'
export type { NkConversationAttachment } from './types/NkConversationAttachment'
export type { NkConversationEntry } from './types/NkConversationEntry'
export type { NkConversationLabels } from './types/NkConversationLabels'
export type { NkListPaneLabels } from './types/NkListPaneLabels'
export type { NkMessageComposerAttachments } from './types/NkMessageComposerAttachments'
export type { NkMessageComposerLabels } from './types/NkMessageComposerLabels'
export type { NkTemplateFieldLabels } from './types/NkTemplateFieldLabels'
export type { NkPlatformTradeOption, NkTradeCreateInput, NkTradeDelivery, NkTradeOption } from './types/NkTrade'
export type { NkTradeSelectLabels } from './types/NkTradeSelectLabels'
export type { NkTemplatePlaceholder } from './types/NkTemplatePlaceholder'

export * from './tokens'

export { mdiRegistryIconSet } from './icons/mdiRegistrySet'
export { NK_SEARCH_FIELD_ATTRS } from './forms/searchFieldAttrs'
export type { MdiRegistry } from './icons/mdiRegistrySet'

export { installStaleChunkReload, isStaleChunkError } from './staleChunkReload'
export type { StaleChunkRouter } from './staleChunkReload'

export { configureLocales, formatMinorAmount, formatMoney, formatMoneyRange, supportedCurrencyCodes, toBcp47 } from './money'
export type { FormatMoneyOptions, LocaleRegistryEntry } from './money'

export { formatConversationDay, formatConversationListTime, formatConversationTime, formatFileSize, groupConversationEntries } from './conversation'
export type { NkConversationDay } from './conversation'

export { initialsOf } from './initials'

export { missingTemplatePlaceholders, parseTemplate, templatePlaceholderKeys, templateToken } from './template'
export type { NkTemplateSegment } from './template'

// Abonnementsflatene (SIGN-1790): delt av firmaappen, app-core og Sign-innstillingene.
export { default as NkSubscriptionCard } from './components/NkSubscriptionCard.vue'
export { default as NkPlanCheckoutForm } from './components/NkPlanCheckoutForm.vue'
export { default as NkOfferPicker } from './components/NkOfferPicker.vue'
export { default as NkSeatStepper } from './components/NkSeatStepper.vue'
export { default as NkQuoteSummary } from './components/NkQuoteSummary.vue'
export { default as NkPaymentElementDialog } from './components/NkPaymentElementDialog.vue'
export { default as NkPaymentMethodList } from './components/NkPaymentMethodList.vue'
export { default as NkInvoiceTable } from './components/NkInvoiceTable.vue'
export type { NkPlanCheckoutPromo } from './components/NkPlanCheckoutForm.vue'
export type {
  NkFormatDate,
  NkFormatMoney,
  NkFormatPercentLabel,
  NkInvoiceRow,
  NkInvoiceTableLabels,
  NkOfferPickerLabels,
  NkPaymentElementDialogLabels,
  NkPaymentMethod,
  NkPaymentMethodListLabels,
  NkPlanCheckoutFormLabels,
  NkSeatStepperLabels,
  NkSubscriptionCardTexts,
} from './types/NkLicensingLabels'
export {
  cadenceChoices,
  commitmentChoices,
  defaultOffer,
  findOffer,
  initialSeats,
  matchingOffer,
  offerForCadence,
  offerForCommitment,
  plansForApp,
} from './licensing/planOffers'
export type {
  NkCatalogPlan,
  NkOfferChoice,
  NkPaymentTerms,
  NkPlanCatalogApp,
  NkPlanChangePreview,
  NkPlanCheckoutQuote,
  NkPlanOffer,
  NkPlanOfferQuote,
  NkPricingModel,
  NkQuote,
  NkQuoteCadence,
  NkQuoteCommitment,
} from './licensing/planOffers'
export { changePreviewLines, changePreviewTerms, checkoutTerms, quoteLines } from './licensing/quoteLines'
export type { NkChangePreviewTermTexts, NkChangePreviewTexts, NkCheckoutTermTexts, NkQuoteLine, NkQuoteLineTexts } from './licensing/quoteLines'
export {
  LIVE_SUBSCRIPTION_STATUSES,
  canCancelSubscription,
  canChangeTerms,
  cancelBlocked,
  hasUnlimitedSeats,
  subscriptionStatusTone,
  trialDaysLeft,
} from './licensing/subscription'
export type { NkSubscriptionPendingChange, NkSubscriptionSeat, NkSubscriptionSummary } from './licensing/subscription'
export { completePaymentIntentAction, getStripe, knownPublishableKey, rememberPublishableKey } from './licensing/stripeClient'
export type { NkStripePaymentActionResult } from './licensing/stripeClient'
export {
  CHECKOUT_RETURN_QUERY,
  RELOAD_FALLBACK_DELAY_MS,
  RELOAD_POLL_DELAYS_MS,
  STRIPE_RETURN_QUERY_KEYS,
  buildCheckoutReturnUrl,
  createReloadPoller,
  readQueryParam,
  readStripeReturn,
  stripQueryParam,
  stripStripeParams,
} from './licensing/checkoutReturn'
export type { NkCheckoutReturnStatus, NkReloadPoller, NkReloadPollerOptions } from './licensing/checkoutReturn'

// Linjediagrammet (SIGN-1873): delt tegning av utvikling over tid; Vuetify-fritt og
// også eksportert fra `./web`.
export { default as NkLineChart } from './web/NkLineChart.vue'
export type { NkLineChartLabels, NkLineChartSeries } from './web/NkLineChart.vue'
export { niceStep, niceTicks } from './web/lineChartScale'

// Widgetrammeverket (SIGN-1850, delt i SIGN-1873): flater satt sammen av widgeter
// brukeren plasserer, gir størrelse og skjuler. Lagring og tekster er appens.
import './widgets/widgets.css'
// Widgetkortet (SIGN-2186): kortet rundt hver widget, felles for Sign og Proof.
import './widgets/widgetCards.css'
export { default as NkWidgetCard } from './widgets/NkWidgetCard.vue'
export { nkIconCustomize } from './widgets/icons'
export { useWidgetLayout } from './widgets/useWidgetLayout'
export type { GridTile } from './widgets/gridLayout'
export type { GridGeometry, PlacedWidget, UseWidgetLayoutOptions, WidgetLayoutController, WidgetZoneDefinition } from './widgets/useWidgetLayout'
export { default as NkWidgetGrid } from './widgets/NkWidgetGrid.vue'
export type { WidgetGridBreakpoint } from './widgets/NkWidgetGrid.vue'
export { default as NkWidgetColumn } from './widgets/NkWidgetColumn.vue'
export { default as NkWidgetEditBar } from './widgets/NkWidgetEditBar.vue'
export { default as NkWidgetTools } from './widgets/NkWidgetTools.vue'
export { defaultLayout, isStoredLayout, resolveLayout, settingsOf as widgetSettingsOf, widgetSpan } from './widgets/layoutModel'
export { WIDGET_ROWS, WIDGET_SIZES } from './widgets/types'
export type {
  GridPosition,
  WidgetDefinition,
  WidgetLabels,
  WidgetLayout,
  WidgetLayoutItem,
  WidgetLayoutStorage,
  WidgetPositions,
  WidgetSettingDefinition,
  WidgetSettingOption,
  WidgetSize,
  WidgetZoneKind,
} from './widgets/types'

// Adressefeltet (SIGN-2048): ett felt med adresseforslag for alle apper. Appen gir
// oppslaget (`createAddressLookup()` i `@nordikode/app-core`); fritekst gjelder alltid.
export { default as NkAddressField } from './components/NkAddressField.vue'
export type {
  NkAddressDetails,
  NkAddressFieldLabels,
  NkAddressLookup,
  NkAddressSuggestion,
  NkAddressSuggestions,
} from './types/NkAddressLookup'
