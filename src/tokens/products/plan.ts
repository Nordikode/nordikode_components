import { signTheme } from './sign'
import type { NkProductTheme } from '../types'

// SIGN-2117 (2026-12-06): paletten for Nordikode Plan. Hvert produkt har sin
// egen farge (regelen står i skillen `design-system`, «Hvert produkt har sin egen palett»):
// Plan er gold — en av de fire kulørene i merkevaren (`nkBrandAccents`), og
// den som var ledig sammen med lime (Proof). Sign har berry, Time oransje,
// Sketch teal og plattformappene periwinkle. Nøytraler, statusfamilier (lime,
// gold, mauve, kopper), markering og AI-tint er felles med Sign og arves
// derfra, på samme måte som sketchTheme gjør; bare handlings-, rail- og
// tittelrollene er egne.
//
//   gold       #cca427  railen i begge moduser og handling i mørk modus (tar-etikett 7,4:1).
//                       Gold tåler ikke hvit etikett (2,3:1), så alt som står på gold er tar
//   dark gold  #7a6217  handling og lenke i lys modus (hvit etikett 5,9:1) — avledet:
//                       gold mørknet 40 %
//   tar        #0d1c26  blekk, titler og rail-ikoner
//
// Railen er den lyseste av produktenes: gold med tar ikoner, der Sign, Sketch
// og Proof har en mørk rail med krem ikoner. Gold er også «venter på
// noen»-fargen (`attention`) og varselfyllet i mørk modus: i Plan er en fylt
// gold flate en handling, og status bæres av brikker med tekst og ikon —
// aldri av fargen alene.
//
// Fargene venter på UX sitt vedtak, som alle nye palettverdier. Alle par er
// målt (WCAG 2.1): tallene står ved hver verdi, og
// `tests/themeContrast.test.ts` regner dem på nytt fra verdiene. Verdier
// merket «avledet» finnes ikke som egen palettfarge.
export const planTheme: NkProductTheme = {
  product: 'plan',
  vuetifyThemeName: 'NordikodePlan',
  light: {
    ...signTheme.light,
    surfaceRail: '#cca427', // gold — flat rail, ingen gradient (som Sign)
    railStart: '#cca427',
    railEnd: '#cca427',
    railIcon: 'rgba(13, 28, 38, 0.8)', // tar 80 % — 5,2:1 på gold
    railIconStrong: '#0d1c26', // tar — 7,4:1 på gold
    onSurfacePanelLink: '#e6d293', // avledet: gold lysnet 50 % — 6,2:1 på panel
    textTitle: '#0d1c26', // tar — 17,3:1 på kort
    primary: '#7a6217', // dark gold — hvit etikett 5,9:1
    primaryHover: '#685314', // avledet: dark gold mørknet 15 % — 7,4:1
    primaryPress: '#584711', // avledet: dark gold mørknet 28 % — 9,0:1
    onPrimary: '#ffffff',
    link: '#7a6217', // 5,9:1 på hvit, 5,3:1 på side, 5,0:1 på valgt rad
    linkHover: '#685314',
    frame: '#e0c87d', // avledet: hvit 40 % over gold — aktiv rail-knapp, 1,4:1 mot railen; tar ikon 10,5:1
    onFrame: '#0d1c26',
    primarySoft: '#eae6da', // dark gold 16 %
    onPrimarySoft: '#5c4a11', // avledet: dark gold mørknet 25 % — 6,9:1 på primarySoft
  },
  dark: {
    ...signTheme.dark,
    surfaceRail: '#cca427', // gold — samme rail i begge moduser (som Sign)
    railStart: '#cca427',
    railEnd: '#cca427',
    railIcon: 'rgba(13, 28, 38, 0.8)', // som light — 5,2:1 på gold
    railIconStrong: '#0d1c26',
    onSurfacePanelLink: '#e6d293', // avledet: gold lysnet 50 % — 6,2:1 på panel
    textTitle: '#f0e4be', // avledet: gold lysnet 70 % — 14,8:1 på kort
    primary: '#cca427', // gold — tar-etikett 7,4:1; som tekst 8,0:1 på kort
    primaryHover: '#d9bb5d', // avledet: lysere, etiketten er mørk — 9,3:1
    primaryPress: '#b89423', // avledet — 6,0:1
    onPrimary: '#0d1c26',
    link: '#cca427', // 8,0:1 på kort, 8,6:1 på side, 6,8:1 på markering
    linkHover: '#d9bb5d',
    frame: '#e0c87d', // avledet: hvit 40 % over gold — som light; tar ikon 10,5:1
    onFrame: '#0d1c26',
    primarySoft: '#332a10', // gold dyp
    onPrimarySoft: '#dfc056', // avledet: gold lysnet — 8,0:1 på primarySoft
  },
}
