/**
 * The texts of the floor plan components (SIGN-2041) come from files, one
 * per language, named after the language code — in the same way as the
 * support session and e-mail verification texts in `src/web`. The code has
 * no list of languages: the files are the list. A new language is a new
 * file. A language without a file gets the source language.
 *
 * The two readers are shared with the package's other text sets (SIGN-2048)
 * and live in `src/texts/textFiles.ts`.
 */
export { textsByLocale, textsFor } from '../texts/textFiles'

/** Puts the values into the placeholders of a text (`{room}`). A placeholder without a value is left as it is. */
export const fillFloorPlanText = (template: string, values: Record<string, string | number>): string =>
  template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match))
