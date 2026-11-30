/**
 * The address lookup behind `NkAddressField` (SIGN-2048). The field knows
 * nothing about where suggestions come from: the app hands it an object with
 * these two calls (`createAddressLookup()` in `@nordikode/app-core` asks the
 * platform). Free text is always valid, so a lookup that cannot answer never
 * stops the person from typing an address.
 */
export interface NkAddressSuggestion {
  /** The provider's id of the place; goes into `resolve`. Never stored. */
  placeId: string
  /** The first line: street and number. */
  primary: string
  /** The second line: city, and the country when it is another than the company's. */
  secondary: string | null
}

export interface NkAddressSuggestions {
  /** False when the lookup cannot be used right now: the field is then a plain text field. */
  available: boolean
  /** The text the provider requires next to its suggestions. Shown as it is, never translated. */
  attribution: string | null
  suggestions: NkAddressSuggestion[]
}

/** The parts of the address behind one suggestion. */
export interface NkAddressDetails {
  /** The street line, the way the country writes it. */
  address: string | null
  postalCode: string | null
  city: string | null
  /** ISO 3166-1 alpha-2. */
  countryCode: string | null
  /** The whole address on one line, the way a project stores it. */
  singleLine: string | null
}

export interface NkAddressLookup {
  /**
   * Suggestions for what the person has typed. `sessionToken` is the same for
   * every call in one typing session. `countryCode` is sent only when the
   * person chose a country: the results are then limited to it.
   */
  suggest(query: string, sessionToken: string, countryCode?: string | null): Promise<NkAddressSuggestions>
  /** The address behind the suggestion the person picked; ends the typing session. Null when it is unknown. */
  resolve(placeId: string, sessionToken: string): Promise<NkAddressDetails | null>
}

/** The texts `NkAddressField` takes from the app's i18n. Both are optional. */
export interface NkAddressFieldLabels {
  /** The name of the suggestion list for screen readers, e.g. «Address suggestions». */
  suggestions?: string
  /** Shown in the list when the lookup answered with nothing, e.g. «No addresses found». Without it the list stays closed. */
  noMatches?: string
}
