// Håndvedlikeholdte deklarasjoner for `@nordikode/components/tokens`
// (samme mønster som index.d.ts). Hold i sync med src/tokens/.
import type { ThemeDefinition } from 'vuetify'

export interface NkScheme {
  page: string
  surface: string
  surfaceSoft: string
  surfaceSoftAccent: string
  surfaceRail: string
  railStart: string
  railEnd: string
  railIcon: string
  railIconStrong: string
  surfaceBorder: string
  surfaceGlass: string
  surfaceSubtle: string
  surfaceInverse: string
  onSurfaceInverse: string
  onSurfaceInverseMuted: string
  onSurfaceInverseAccent: string
  surfacePanel: string
  onSurfacePanel: string
  onSurfacePanelMuted: string
  onSurfacePanelAccent: string
  onSurfacePanelWarning: string
  onSurfacePanelLink: string
  textPrimary: string
  textSecondary: string
  textTitle: string
  primary: string
  primaryHover: string
  primaryPress: string
  onPrimary: string
  link: string
  linkHover: string
  secondary: string
  onSecondary: string
  info: string
  onInfo: string
  attention: string
  onAttention: string
  frame: string
  onFrame: string
  success: string
  onSuccess: string
  warning: string
  onWarning: string
  error: string
  onError: string
  primarySoft: string
  onPrimarySoft: string
  infoSoft: string
  onInfoSoft: string
  aiSoft: string
  onAiSoft: string
  successSoft: string
  onSuccessSoft: string
  inflightSoft: string
  onInflightSoft: string
  mutedSoft: string
  onMutedSoft: string
  warningSoft: string
  onWarningSoft: string
  errorSoft: string
  onErrorSoft: string
  shadowSoft: string
  shadowStrong: string
  borderColor: string
  borderOpacity: number
  mediumEmphasisOpacity: number
}

/** Lys-bare tokens for kundevendte dokumenter («papir», SIGN-610) — ingen mørk variant. */
export interface NkDocumentScheme {
  paper: string
  paperSoft: string
  border: string
  borderSoft: string
  ink: string
  inkSoft: string
  inkMuted: string
  title: string
  band: string
  onBand: string
  onBandMuted: string
  accent: string
  onAccent: string
  accentSoft: string
  onAccentSoft: string
  accentBorder: string
  attention: string
  onAttention: string
  attentionSoft: string
  onAttentionSoft: string
  attentionBorder: string
  success: string
  onSuccess: string
  successSoft: string
  onSuccessSoft: string
  shadow: string
}

export interface NkProductTheme {
  product: string
  vuetifyThemeName: string
  light: NkScheme
  dark: NkScheme
}

export declare const nkRadius: { readonly sm: string; readonly md: string; readonly lg: string; readonly pill: string }
export declare const nkSpaceUnit: string
export declare const nkSpacing: { cardPadding: string; sectionGap: string; inlineGap: string; fabReserve: string }
export declare const nkTypography: { rootSize: string; heading: string; body: string; bodyCompact: string; label: string; button: string }
export declare const nkFontFamily: string
export declare const nkFontMono: string
export declare const nkFontHref: string
export declare const nkStatusLight: { readonly success: string; readonly warning: string; readonly error: string }
export declare const nkStatusDark: { readonly success: string; readonly warning: string; readonly error: string }
export declare const nkBrandAccents: {
  readonly periwinkle: string
  readonly lime: string
  readonly berry: string
  readonly gold: string
}

export declare const nkOpacity: {
  readonly borderLight: number
  readonly borderDark: number
  readonly mediumEmphasisLight: number
  readonly mediumEmphasisDark: number
}

export declare function toVuetifyTheme(scheme: NkScheme, dark: boolean): ThemeDefinition
export declare function buildVuetifyThemes(theme: NkProductTheme): Record<string, ThemeDefinition>
export type NkVuetifyComponentDefaults = Record<string, unknown>
export declare const NK_FIELD_AUTOCOMPLETE: 'off'
export declare function nkFieldDefaults(): Record<string, NkVuetifyComponentDefaults>
export declare function cssVariables(scheme: NkScheme): Record<string, string>
export declare function documentCssVariables(scheme?: NkDocumentScheme): Record<string, string>
export interface NkStaticTokens {
  radius: { sm: string; md: string; lg: string; pill: string }
  spaceUnit: string
  spacing: { cardPadding: string; sectionGap: string; inlineGap: string; fabReserve: string }
  typography: { rootSize: string; heading: string; body: string; bodyCompact: string; label: string; button: string }
  fontFamily: string
  fontMono: string
  /** Plattformens aksentfarger (SIGN-1781) — gløder og merkevare, aldri flatefyll. */
  accents: { periwinkle: string; lime: string; berry: string; gold: string }
}
export declare function defaultStaticTokens(): NkStaticTokens
export declare function cssStaticVariables(statics?: NkStaticTokens): Record<string, string>
export declare function productCss(theme: NkProductTheme, statics?: NkStaticTokens): string
export declare function tailwindThemeVariables(scheme: NkScheme): Record<string, string>
export declare function tailwindStaticVariables(statics?: NkStaticTokens): Record<string, string>
export declare function tailwindThemeCss(theme: NkProductTheme, statics?: NkStaticTokens): string

export declare const documentScheme: NkDocumentScheme
export declare const signTheme: NkProductTheme
export declare const timeTheme: NkProductTheme
/** Paletten for Nordikode Sketch (SIGN-2039): Signs nøytraler med teal som handling og rail. */
export declare const sketchTheme: NkProductTheme
/** Paletten for Nordikode Proof (SIGN-2089): Signs nøytraler med lime (olive i lys modus) som handling og rail. */
export declare const proofTheme: NkProductTheme
export declare const backofficeTheme: NkProductTheme
/** Nordikode-paletten for plattformappene company, account og developer (SIGN-657). */
export declare const platformTheme: NkProductTheme
export declare const nkProductThemes: Record<string, NkProductTheme>
