import { signTheme } from './sign'
import type { NkProductTheme } from '../types'

// SIGN-2117 (2026-12-06): paletten for Nordikode Plan. Plan er et eget produkt
// ved siden av Sign, Time og Sketch og må kunne kjennes igjen på fargen:
// handling, lenke og rail er fiolett der Sign har berry, Time oransje, Sketch
// teal og plattformappene Nordikode-blått. Nøytraler, statusfamilier (lime,
// gold, mauve, kopper), markering og AI-tint er felles med Sign og arves
// derfra, på samme måte som sketchTheme gjør; bare handlings-, rail- og
// tittelrollene er egne.
//
//   violet        #6541a8  handling i lys modus (hvit etikett 7,3:1) og railen i begge moduser
//   light violet  #b39bea  handling i mørk modus (tar-etikett 7,3:1) — violet selv måler
//                          2,6:1 som tekst på nesten svart
//   tar           #0d1c26  blekk og titler (som Sketch og plattformappene)
//
// Fargetonen (261°) ligger i det ledige rommet mellom periwinkle 220° og
// berry 338°, og langt fra Time oransje 26°, teal 183° og statusfamiliene
// lime 72° og gold 45°. Mauve (dempet status) har lav metning og brukes bare
// som tint, så den forveksles ikke med en mettet handlingsfarge.
//
// Fargene er et forslag avledet i SIGN-2117 og venter på UX sitt vedtak, som
// alle nye palettverdier. Alle par er målt (WCAG 2.1): tallene står ved hver
// verdi, og `tests/themeContrast.test.ts` regner dem på nytt fra verdiene.
// Verdier merket «avledet» finnes ikke som egen palettfarge.
export const planTheme: NkProductTheme = {
  product: 'plan',
  vuetifyThemeName: 'NordikodePlan',
  light: {
    ...signTheme.light,
    surfaceRail: '#6541a8', // violet — flat rail, ingen gradient (som Sign)
    railStart: '#6541a8',
    railEnd: '#6541a8',
    railIcon: 'rgba(246, 242, 234, 0.8)', // krem 80 % — 4,8:1 på violet
    railIconStrong: '#f6f2ea', // krem — 6,5:1 på violet
    onSurfacePanelLink: '#d5c8f3', // avledet: light violet lysnet (= onPrimarySoft mørk) — 5,9:1 på panel
    textTitle: '#0d1c26', // tar — 17,3:1 på kort
    primary: '#6541a8', // violet — hvit etikett 7,3:1
    primaryHover: '#56378f', // avledet: violet mørknet 15 % — 9,0:1
    primaryPress: '#492f79', // avledet: violet mørknet 28 % — 10,7:1
    onPrimary: '#ffffff',
    link: '#6541a8', // 7,3:1 på hvit, 6,6:1 på side, 6,2:1 på valgt rad
    linkHover: '#56378f',
    frame: '#8467b9', // avledet: hvit 20 % over violet — aktiv rail-knapp, 1,6:1 mot railen; krem ikon 4,1:1
    onFrame: '#f6f2ea',
    primarySoft: '#e6e1f1', // violet 16 %
    onPrimarySoft: '#4c317e', // avledet: violet mørknet 25 % — 8,0:1 på primarySoft
  },
  dark: {
    ...signTheme.dark,
    surfaceRail: '#6541a8', // violet — samme rail i begge moduser (som Sign)
    railStart: '#6541a8',
    railEnd: '#6541a8',
    railIcon: 'rgba(246, 242, 234, 0.8)', // som light — 4,8:1 på violet
    railIconStrong: '#f6f2ea',
    onSurfacePanelLink: '#d5c8f3', // avledet: light violet lysnet (= onPrimarySoft) — 5,9:1 på panel
    textTitle: '#e8e1f9', // avledet: light violet lysnet — 14,8:1 på kort
    primary: '#b39bea', // light violet — tar-etikett 7,3:1; som tekst 7,9:1 på kort
    primaryHover: '#c6b4ef', // avledet: lysere, etiketten er mørk — 9,2:1
    primaryPress: '#a18cd3', // avledet — 6,0:1
    onPrimary: '#0d1c26',
    link: '#b39bea', // 7,9:1 på kort, 8,5:1 på side, 6,7:1 på markering
    linkHover: '#c6b4ef',
    frame: '#8467b9', // avledet: hvit 20 % over violet — som light; krem ikon 4,1:1
    onFrame: '#f6f2ea',
    primarySoft: '#282042', // violet dyp
    onPrimarySoft: '#d5c8f3', // avledet: light violet lysnet — 9,7:1 på primarySoft
  },
}
