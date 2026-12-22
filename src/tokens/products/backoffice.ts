import { nkOpacity, nkStatusDark, nkStatusLight } from '../base'
import type { NkProductTheme } from '../types'

// Verdier hentet fra nordikode_backoffice (plugins/vuetify.ts + style.css)
// 2026-08-18.
//
// Bevisst avvik fra dagens app (fase 1-beslutning): success/warning/error i
// light flyttet til felles statuspalett; backoffice hadde
// #2f7d5d/#b07a2f/#b54a4a. (Dark matchet allerede.)
export const backofficeTheme: NkProductTheme = {
  product: 'backoffice',
  vuetifyThemeName: 'NordikodeBackoffice',
  light: {
    page: '#fcf6f6',
    surface: '#ffffff',
    surfaceSoft: '#f7ebec',
    surfaceSoftAccent: '#f2d7db',
    surfaceRail: '#f7ebec', // avledet: = surfaceSoft
    railStart: '#f7ebec', // avledet
    railEnd: '#f2d7db', // avledet
    railIcon: '#d86a76', // avledet: = secondary
    railIconStrong: '#35171b', // avledet: = textPrimary
    surfaceBorder: 'rgba(159, 47, 59, 0.16)',
    surfaceGlass: 'rgba(255, 255, 255, 0.72)',
    surfaceSubtle: 'rgba(255, 255, 255, 0.62)',
    surfaceInverse: '#271a1e', // avledet: = dark.surface (mørkt panel i light)
    onSurfaceInverse: '#f2e4e6', // avledet: = dark.textPrimary — 13,6:1 på inverse
    onSurfaceInverseMuted: '#bfa3a8', // avledet: = dark.textSecondary — 7,2:1
    onSurfaceInverseAccent: '#4cb583', // avledet: = dark.onSuccessSoft — 6,6:1
    surfacePanel: '#5d4549', // avledet: textPrimary (lys) + 20 % hvitt — løftet panel (SIGN-968), lik i begge moduser
    onSurfacePanel: '#f2e4e6', // avledet: = dark.textPrimary — 7,1:1 på panel
    onSurfacePanelMuted: '#ccb7ba', // avledet: dark.textSecondary lysnet — 4,6:1
    onSurfacePanelAccent: '#83cbaa', // avledet: onSuccessSoft lysnet — 4,6:1
    onSurfacePanelWarning: '#ddb669', // avledet: attention lysnet — 4,5:1
    onSurfacePanelLink: '#e5aeb4', // avledet: dark.link lysnet — 4,6:1
    textPrimary: '#35171b',
    textSecondary: '#7b5d62',
    textTitle: '#35171b', // avledet: = textPrimary til produktet adopterer ny palett
    primary: '#9f2f3b',
    primaryHover: '#7d2431',
    primaryPress: '#7d2431', // avledet: = hover til produktet adopterer ny palett
    link: '#9f2f3b', // avledet: = primary til produktet adopterer ny palett
    linkHover: '#7d2431', // avledet
    onPrimary: '#fff9fa',
    secondary: '#d86a76',
    onSecondary: '#ffffff', // avledet: Vuetifys tidligere auto-verdi
    info: '#7d2431',
    onInfo: '#ffffff', // avledet: Vuetifys tidligere auto-verdi
    attention: '#c99a2e', // gul som fyll (oppmerksomhet); felles warning er mørknet til tekstfarge (SIGN-1198)
    onAttention: '#000000', // avledet: svart gir 8,2:1 (hvit 2,6:1) — gul har mørk etikett, slik Sign har på gold
    frame: '#9f2f3b', // avledet: = primary til produktet får egen rammefarge
    onFrame: '#fff9fa', // avledet
    ...nkStatusLight,
    // Myke flater — avledet: eksakt blend-ekvivalent av Vuetifys tonal-
    // rendering (farge på 12 % over kortflaten), så utseendet er uendret.
    // Statusflatene er 12 %-tinten av de opprinnelige statustonene (#1f8a55,
    // #c99a2e, #c0504d) og er uendret; statusteksten er statusfargen selv,
    // som siden SIGN-1198 er mørk nok til å holde 4,5:1 også her.
    primarySoft: '#f3e6e7',
    onPrimarySoft: '#9f2f3b',
    infoSoft: '#efe5e6', // avledet: 12 %-blend av info over surface (som de andre soft-flatene)
    onInfoSoft: '#7d2431', // avledet: = info
    aiSoft: '#efe5e6', // avledet: = infoSoft til produktet adopterer ny palett
    onAiSoft: '#7d2431', // avledet
    successSoft: '#e4f1eb',
    onSuccessSoft: '#176840', // avledet: = success — 5,9:1 på successSoft
    inflightSoft: '#f3e6d8', // avledet: felles kopper-tint (ny palett) til produktet adopterer den
    onInflightSoft: '#7c5322', // avledet: 5,5:1 på inflightSoft
    mutedSoft: '#f7ebec', // avledet: = surfaceSoft til produktet adopterer ny palett
    onMutedSoft: '#35171b', // avledet
    prefillSoft: '#f9f3f3', // avledet: handlingsfargen 6 % over hvit
    onPrefillSoft: '#35171b', // 14.8:1 på prefillSoft
    warningSoft: '#f9f3e6',
    onWarningSoft: '#795c1c', // avledet: = warning — 5,7:1 på warningSoft
    errorSoft: '#f7eaea',
    onErrorSoft: '#9a403e', // avledet: = error — 5,6:1 på errorSoft
    shadowSoft: 'rgba(53, 23, 27, 0.14)',
    shadowStrong: 'rgba(53, 23, 27, 0.2)',
    borderColor: '#35171b', // avledet (ingen variables-blokk i appen)
    borderOpacity: nkOpacity.borderLight,
    mediumEmphasisOpacity: nkOpacity.mediumEmphasisLight,
  },
  dark: {
    page: '#1c1214',
    surface: '#271a1e',
    surfaceSoft: '#2e2024',
    surfaceSoftAccent: '#3a282e',
    surfaceRail: '#2e2024', // avledet
    railStart: '#2e2024', // avledet
    railEnd: '#3a282e', // avledet
    railIcon: '#e08f99', // avledet: = secondary
    railIconStrong: '#f2e4e6', // avledet: = textPrimary
    surfaceBorder: 'rgba(242, 228, 230, 0.14)',
    surfaceGlass: 'rgba(39, 26, 30, 0.72)',
    surfaceSubtle: 'rgba(39, 26, 30, 0.62)',
    surfaceInverse: '#3a282e', // avledet: = surfaceSoftAccent (løftet flate)
    onSurfaceInverse: '#f2e4e6', // avledet: = textPrimary — 11,2:1 på inverse
    onSurfaceInverseMuted: '#bfa3a8', // avledet: = textSecondary — 5,9:1
    onSurfaceInverseAccent: '#4cb583', // avledet: = onSuccessSoft — 5,4:1
    surfacePanel: '#5d4549', // avledet: textPrimary (lys) + 20 % hvitt — løftet panel (SIGN-968), lik i begge moduser
    onSurfacePanel: '#f2e4e6', // avledet: = dark.textPrimary — 7,1:1 på panel
    onSurfacePanelMuted: '#ccb7ba', // avledet: dark.textSecondary lysnet — 4,6:1
    onSurfacePanelAccent: '#83cbaa', // avledet: onSuccessSoft lysnet — 4,6:1
    onSurfacePanelWarning: '#ddb669', // avledet: attention lysnet — 4,5:1
    onSurfacePanelLink: '#e5aeb4', // avledet: dark.link lysnet — 4,6:1
    textPrimary: '#f2e4e6',
    textSecondary: '#bfa3a8',
    textTitle: '#f2e4e6', // avledet: = textPrimary til produktet adopterer ny palett
    primary: '#d4707b',
    primaryHover: '#df8a94',
    primaryPress: '#df8a94', // avledet: = hover til produktet adopterer ny palett
    link: '#d4707b', // avledet: = primary til produktet adopterer ny palett
    linkHover: '#df8a94', // avledet
    onPrimary: '#35171b',
    secondary: '#e08f99',
    onSecondary: '#ffffff', // avledet: Vuetifys tidligere auto-verdi
    info: '#df8a94',
    onInfo: '#000000', // avledet: svart gir 8,2:1 (hvit 2,6:1)
    attention: '#d9ad55', // avledet: = felles warning (dark)
    onAttention: '#000000', // avledet: Vuetifys tidligere auto-verdi
    frame: '#d4707b', // avledet: = primary til produktet får egen rammefarge
    onFrame: '#35171b', // avledet
    ...nkStatusDark,
    // Myke flater — avledet: eksakt blend-ekvivalent av Vuetifys tonal-
    // rendering (farge på 12 % over kortflaten), så utseendet er uendret.
    primarySoft: '#3c2429',
    onPrimarySoft: '#d87e88', // avledet: primary lysnet 10 % mot hvit — 4,9:1 på primarySoft (primary selv 4,3:1)
    infoSoft: '#3d272c', // avledet: 12 %-blend av info over surface
    onInfoSoft: '#df8a94', // avledet: = info
    aiSoft: '#3d272c', // avledet: = infoSoft til produktet adopterer ny palett
    onAiSoft: '#df8a94', // avledet
    successSoft: '#2b2d2a',
    onSuccessSoft: '#4cb583',
    inflightSoft: '#33260f', // avledet: felles kopper-tint mørk (ny palett)
    onInflightSoft: '#dfb073', // avledet: 7,4:1 på inflightSoft
    mutedSoft: '#2e2024', // avledet: = surfaceSoft til produktet adopterer ny palett
    onMutedSoft: '#f2e4e6', // avledet
    prefillSoft: '#382327', // avledet: handlingsfargen 10 % over kortflaten
    onPrefillSoft: '#f2e4e6', // 11.8:1 på prefillSoft
    warningSoft: '#3c2c25',
    onWarningSoft: '#d9ad55',
    errorSoft: '#3c2629',
    onErrorSoft: '#d97b78',
    shadowSoft: 'rgba(0, 0, 0, 0.45)',
    shadowStrong: 'rgba(0, 0, 0, 0.6)',
    borderColor: '#f2e4e6', // avledet
    borderOpacity: nkOpacity.borderDark,
    mediumEmphasisOpacity: nkOpacity.mediumEmphasisDark,
  },
}
