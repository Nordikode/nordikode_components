export * from './types'
export * from './base'
export * from './vuetify'
export * from './css'
export * from './tailwind'
export { documentScheme } from './document'
export { signTheme } from './products/sign'
export { timeTheme } from './products/time'
export { sketchTheme } from './products/sketch'
export { planTheme } from './products/plan'
export { backofficeTheme } from './products/backoffice'
export { platformTheme } from './products/platform'

import { backofficeTheme } from './products/backoffice'
import { planTheme } from './products/plan'
import { platformTheme } from './products/platform'
import { signTheme } from './products/sign'
import { sketchTheme } from './products/sketch'
import { timeTheme } from './products/time'
import type { NkProductTheme } from './types'

/** Alle produkttemaer, nøklet på produkt-id. */
export const nkProductThemes: Record<string, NkProductTheme> = {
  sign: signTheme,
  time: timeTheme,
  sketch: sketchTheme,
  plan: planTheme,
  backoffice: backofficeTheme,
  platform: platformTheme,
}
