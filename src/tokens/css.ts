import { nkFontFamily, nkFontMono, nkRadius, nkSpaceUnit, nkSpacing, nkTypography, nkBrandAccents } from './base'
import { documentScheme } from './document'
import type { NkDocumentScheme, NkProductTheme, NkScheme } from './types'

// Kanoniske CSS-variabelnavn.
//
// NB — navneendring fra appenes gamle style.css (fase 1-beslutning):
// gamle `--nk-bg-base` betydde kortflate i sign/time men sidebakgrunn i
// portal/backoffice. De utvetydige avløserne er:
//   --nk-surface  (kort/flate; gamle --nk-bg-base i sign/time)
//   --nk-page     (sidebakgrunn; gamle --nk-bg-page i sign/time og
//                  gamle --nk-bg-base i portal/backoffice)
// Ingen legacy-alias genereres — appene bytter navn ved adopsjon (fase 3/5).

/** CSS-variabler for ett scheme (uten radius/spacing, som er modus-uavhengige). */
export function cssVariables(scheme: NkScheme): Record<string, string> {
  return {
    '--nk-page': scheme.page,
    '--nk-surface': scheme.surface,
    '--nk-surface-soft': scheme.surfaceSoft,
    '--nk-surface-soft-accent': scheme.surfaceSoftAccent,
    '--nk-surface-rail': scheme.surfaceRail,
    '--nk-rail-start': scheme.railStart,
    '--nk-rail-end': scheme.railEnd,
    '--nk-rail-icon': scheme.railIcon,
    '--nk-rail-icon-strong': scheme.railIconStrong,
    '--nk-surface-border': scheme.surfaceBorder,
    '--nk-surface-glass': scheme.surfaceGlass,
    '--nk-surface-subtle': scheme.surfaceSubtle,
    '--nk-surface-inverse': scheme.surfaceInverse,
    '--nk-on-surface-inverse': scheme.onSurfaceInverse,
    '--nk-on-surface-inverse-muted': scheme.onSurfaceInverseMuted,
    '--nk-on-surface-inverse-accent': scheme.onSurfaceInverseAccent,
    '--nk-surface-panel': scheme.surfacePanel,
    '--nk-on-surface-panel': scheme.onSurfacePanel,
    '--nk-on-surface-panel-muted': scheme.onSurfacePanelMuted,
    '--nk-on-surface-panel-accent': scheme.onSurfacePanelAccent,
    '--nk-on-surface-panel-warning': scheme.onSurfacePanelWarning,
    '--nk-on-surface-panel-link': scheme.onSurfacePanelLink,
    '--nk-text-primary': scheme.textPrimary,
    '--nk-text-secondary': scheme.textSecondary,
    '--nk-text-title': scheme.textTitle,
    '--nk-action-primary': scheme.primary,
    '--nk-action-primary-hover': scheme.primaryHover,
    '--nk-action-primary-press': scheme.primaryPress,
    '--nk-on-action-primary': scheme.onPrimary,
    '--nk-link': scheme.link,
    '--nk-link-hover': scheme.linkHover,
    '--nk-secondary': scheme.secondary,
    '--nk-on-secondary': scheme.onSecondary,
    '--nk-info': scheme.info,
    '--nk-on-info': scheme.onInfo,
    '--nk-attention': scheme.attention,
    '--nk-on-attention': scheme.onAttention,
    '--nk-frame': scheme.frame,
    '--nk-on-frame': scheme.onFrame,
    '--nk-success': scheme.success,
    '--nk-on-success': scheme.onSuccess,
    '--nk-warning': scheme.warning,
    '--nk-on-warning': scheme.onWarning,
    '--nk-error': scheme.error,
    '--nk-on-error': scheme.onError,
    '--nk-action-primary-soft': scheme.primarySoft,
    '--nk-on-action-primary-soft': scheme.onPrimarySoft,
    '--nk-info-soft': scheme.infoSoft,
    '--nk-on-info-soft': scheme.onInfoSoft,
    '--nk-ai-soft': scheme.aiSoft,
    '--nk-on-ai-soft': scheme.onAiSoft,
    '--nk-success-soft': scheme.successSoft,
    '--nk-on-success-soft': scheme.onSuccessSoft,
    '--nk-inflight-soft': scheme.inflightSoft,
    '--nk-on-inflight-soft': scheme.onInflightSoft,
    '--nk-muted-soft': scheme.mutedSoft,
    '--nk-on-muted-soft': scheme.onMutedSoft,
    '--nk-prefill-soft': scheme.prefillSoft,
    '--nk-on-prefill-soft': scheme.onPrefillSoft,
    '--nk-warning-soft': scheme.warningSoft,
    '--nk-on-warning-soft': scheme.onWarningSoft,
    '--nk-error-soft': scheme.errorSoft,
    '--nk-on-error-soft': scheme.onErrorSoft,
    '--nk-shadow-soft': scheme.shadowSoft,
    '--nk-shadow-strong': scheme.shadowStrong,
  }
}

/**
 * CSS-variabler for kundevendte dokumenter (`--nk-doc-*`, SIGN-610). Papiret
 * er lyst i begge moduser, så settet genereres én gang i `:root` og har
 * ingen `.nk-dark`-variant.
 */
export function documentCssVariables(scheme: NkDocumentScheme = documentScheme): Record<string, string> {
  return {
    '--nk-doc-paper': scheme.paper,
    '--nk-doc-paper-soft': scheme.paperSoft,
    '--nk-doc-border': scheme.border,
    '--nk-doc-border-soft': scheme.borderSoft,
    '--nk-doc-ink': scheme.ink,
    '--nk-doc-ink-soft': scheme.inkSoft,
    '--nk-doc-ink-muted': scheme.inkMuted,
    '--nk-doc-title': scheme.title,
    '--nk-doc-band': scheme.band,
    '--nk-doc-on-band': scheme.onBand,
    '--nk-doc-on-band-muted': scheme.onBandMuted,
    '--nk-doc-accent': scheme.accent,
    '--nk-doc-on-accent': scheme.onAccent,
    '--nk-doc-accent-soft': scheme.accentSoft,
    '--nk-doc-on-accent-soft': scheme.onAccentSoft,
    '--nk-doc-accent-border': scheme.accentBorder,
    '--nk-doc-attention': scheme.attention,
    '--nk-doc-on-attention': scheme.onAttention,
    '--nk-doc-attention-soft': scheme.attentionSoft,
    '--nk-doc-on-attention-soft': scheme.onAttentionSoft,
    '--nk-doc-attention-border': scheme.attentionBorder,
    '--nk-doc-success': scheme.success,
    '--nk-doc-on-success': scheme.onSuccess,
    '--nk-doc-success-soft': scheme.successSoft,
    '--nk-doc-on-success-soft': scheme.onSuccessSoft,
    '--nk-doc-shadow': scheme.shadow,
  }
}

/** Modus-uavhengige base-tokens (radius, spacing, font) — felles for alle produkter. */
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

/** Dagens base-verdier som redigerbart objekt (f.eks. for theme lab). */
export function defaultStaticTokens(): NkStaticTokens {
  return {
    radius: { ...nkRadius },
    spaceUnit: nkSpaceUnit,
    spacing: { ...nkSpacing },
    typography: { ...nkTypography },
    fontFamily: nkFontFamily,
    fontMono: nkFontMono,
    accents: { ...nkBrandAccents },
  }
}

/** Modus-uavhengige variabler (radius, spacing, font). */
export function cssStaticVariables(statics: NkStaticTokens = defaultStaticTokens()): Record<string, string> {
  return {
    '--nk-radius-sm': statics.radius.sm,
    '--nk-radius-md': statics.radius.md,
    '--nk-radius-lg': statics.radius.lg,
    '--nk-radius-pill': statics.radius.pill,
    '--nk-accent-periwinkle': statics.accents.periwinkle,
    '--nk-accent-lime': statics.accents.lime,
    '--nk-accent-berry': statics.accents.berry,
    '--nk-accent-gold': statics.accents.gold,
    '--nk-space-unit': statics.spaceUnit,
    '--nk-pad-card': statics.spacing.cardPadding,
    '--nk-gap-section': statics.spacing.sectionGap,
    '--nk-gap-inline': statics.spacing.inlineGap,
    '--nk-fab-reserve': statics.spacing.fabReserve ?? nkSpacing.fabReserve,
    '--nk-font-root': statics.typography.rootSize,
    '--nk-text-heading': statics.typography.heading,
    '--nk-text-body': statics.typography.body,
    '--nk-text-body-compact': statics.typography.bodyCompact ?? nkTypography.bodyCompact,
    '--nk-text-label': statics.typography.label,
    '--nk-text-button': statics.typography.button,
    '--nk-font-family': statics.fontFamily,
    '--nk-font-mono': statics.fontMono ?? nkFontMono,
  }
}

function block(selector: string, vars: Record<string, string>): string {
  const lines = Object.entries(vars).map(([name, value]) => `  ${name}: ${value};`)
  return `${selector} {\n${lines.join('\n')}\n}`
}

/**
 * Genererer hele CSS-blokken en app trenger i sin style.css:
 * `:root` med light + statiske tokens, og `:root.nk-dark` med mørke
 * motstykker (klassen settes av themePreference i app-core). Begge bærer
 * `color-scheme`, så native kontroller følger klassen og ikke OS-et.
 * Dokument-tokenene (`--nk-doc-*`) ligger i sin egen `:root`-blokk uten
 * mørk variant — papiret er lyst uansett modus.
 */
export function productCss(theme: NkProductTheme, statics: NkStaticTokens = defaultStaticTokens()): string {
  // color-scheme hører til temaklassen (SIGN-433): uten den følger native
  // kontroller og scrollbars OS-preferansen når verten har
  // `<meta name="color-scheme" content="light dark">`, uansett hva brukeren
  // har valgt. Web-lagets `dark`-klasse har samme regel i web/theme.css.
  const light = { 'color-scheme': 'light', ...cssStaticVariables(statics), ...cssVariables(theme.light) }
  const dark = { 'color-scheme': 'dark', ...cssVariables(theme.dark) }
  return [
    `/* Generert fra @nordikode/components tokens — produkt: ${theme.product}. Ikke rediger for hånd. */`,
    block(':root', light),
    block(':root.nk-dark', dark),
    block(':root', documentCssVariables()),
    // Global tekstskala: html-rot + default-knapper. Standardverdiene er
    // identiske med nettleser-/Vuetify-defaults, så blokkene er no-op til
    // noen faktisk endrer typografi-tokens.
    block('html', { 'font-size': 'var(--nk-font-root)' }),
    block('.v-btn--size-default', { 'font-size': 'var(--nk-text-button)' }),
    // Tonal-chips styres av soft-tokens i stedet for Vuetifys faste 12 %-
    // avledning; defaults er blend-ekvivalenter, så dette er no-op til
    // noen redigerer tokens.
    // Underlay-en er absolutt-posisjonert; med solid bakgrunn og opacity 1
    // maler den over statisk posisjonert innhold. Relativ posisjonering
    // løfter innholdet over underlay-en uansett fargevariant.
    block('.v-chip--variant-tonal .v-chip__content', { position: 'relative' }),
    block('.v-chip--variant-tonal.text-primary', { color: 'var(--nk-on-action-primary-soft)' }),
    block('.v-chip--variant-tonal.text-primary .v-chip__underlay', { 'background-color': 'var(--nk-action-primary-soft)', opacity: '1' }),
    block('.v-chip--variant-tonal.text-success', { color: 'var(--nk-on-success-soft)' }),
    block('.v-chip--variant-tonal.text-success .v-chip__underlay', { 'background-color': 'var(--nk-success-soft)', opacity: '1' }),
    block('.v-chip--variant-tonal.text-warning', { color: 'var(--nk-on-warning-soft)' }),
    block('.v-chip--variant-tonal.text-warning .v-chip__underlay', { 'background-color': 'var(--nk-warning-soft)', opacity: '1' }),
    block('.v-chip--variant-tonal.text-error', { color: 'var(--nk-on-error-soft)' }),
    block('.v-chip--variant-tonal.text-error .v-chip__underlay', { 'background-color': 'var(--nk-error-soft)', opacity: '1' }),
  ].join('\n\n')
}
