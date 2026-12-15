import { signTheme } from './sign'
import type { NkProductTheme } from '../types'

// SIGN-2089 (2026-12-06): paletten for Nordikode Proof. Hvert produkt har sin
// egen farge (regelen står i skillen `design-system`, «Hvert produkt har sin egen palett»):
// Proof er lime — en av de fire kulørene i merkevaren (`nkBrandAccents`), og
// den som var ledig sammen med gold (Plan). Sign har berry, Time oransje,
// Sketch teal og plattformappene periwinkle. Nøytraler, statusfamilier (lime,
// gold, mauve, kopper), markering og AI-tint er felles med Sign og arves
// derfra, på samme måte som sketchTheme gjør; bare handlings-, rail- og
// tittelrollene er egne.
//
//   olive  #5b7423  handling i lys modus (hvit etikett 5,3:1) og railen i begge moduser —
//                   mørk lime, den samme som Sign bruker som fyll i lys modus
//   lime   #bfd75b  handling i mørk modus (tar-etikett 10,8:1) — lime tåler ikke hvit
//                   etikett (1,6:1) og måler 1,6:1 som tekst på hvit
//   tar    #0d1c26  blekk og titler
//
// Lime er også fullført-familien (`success`): i Proof er en fylt lime eller
// olive flate en handling, og status bæres av brikker med tekst og ikon —
// aldri av fargen alene.
//
// Fargene venter på UX sitt vedtak, som alle nye palettverdier. Alle par er
// målt (WCAG 2.1): tallene står ved hver verdi, og
// `tests/themeContrast.test.ts` regner dem på nytt fra verdiene. Verdier
// merket «avledet» finnes ikke som egen palettfarge.
export const proofTheme: NkProductTheme = {
  product: 'proof',
  vuetifyThemeName: 'NordikodeProof',
  light: {
    ...signTheme.light,
    surfaceRail: '#5b7423', // olive — flat rail, ingen gradient (som Sign)
    railStart: '#5b7423',
    railEnd: '#5b7423',
    railIcon: 'rgba(246, 242, 234, 0.8)', // krem 80 % — 3,7:1 på olive
    railIconStrong: '#f6f2ea', // krem — 4,7:1 på olive
    onSurfacePanelLink: '#d9e79d', // avledet: lime lysnet 40 % — 7,0:1 på panel
    textTitle: '#0d1c26', // tar — 17,3:1 på kort
    primary: '#5b7423', // olive — hvit etikett 5,3:1
    primaryHover: '#4d631e', // avledet: olive mørknet 15 % — 6,7:1
    primaryPress: '#425419', // avledet: olive mørknet 28 % — 8,4:1
    onPrimary: '#ffffff',
    link: '#5b7423', // 5,3:1 på hvit, 4,8:1 på side, 4,5:1 på valgt rad
    linkHover: '#4d631e',
    frame: '#7c904f', // avledet: hvit 20 % over olive — aktiv rail-knapp, 1,5:1 mot railen; krem ikon 3,2:1
    onFrame: '#f6f2ea',
    primarySoft: '#e5e9dc', // olive 16 %
    onPrimarySoft: '#44571a', // avledet: olive mørknet 25 % — 6,5:1 på primarySoft
  },
  dark: {
    ...signTheme.dark,
    surfaceRail: '#5b7423', // olive — samme rail i begge moduser (som Sign)
    railStart: '#5b7423',
    railEnd: '#5b7423',
    railIcon: 'rgba(246, 242, 234, 0.8)', // som light — 3,7:1 på olive
    railIconStrong: '#f6f2ea',
    onSurfacePanelLink: '#d9e79d', // avledet: lime lysnet 40 % — 7,0:1 på panel
    textTitle: '#ecf3ce', // avledet: lime lysnet 70 % — 16,4:1 på kort
    primary: '#bfd75b', // lime — tar-etikett 10,8:1; som tekst 11,7:1 på kort
    primaryHover: '#cfe184', // avledet: lysere, etiketten er mørk — 12,2:1
    primaryPress: '#acc252', // avledet — 8,8:1
    onPrimary: '#0d1c26',
    link: '#bfd75b', // 11,7:1 på kort, 12,6:1 på side, 10,0:1 på markering
    linkHover: '#cfe184',
    frame: '#7c904f', // avledet: hvit 20 % over olive — som light; krem ikon 3,2:1
    onFrame: '#f6f2ea',
    primarySoft: '#26300f', // lime dyp
    onPrimarySoft: '#c9dd75', // avledet: lime lysnet — 9,3:1 på primarySoft
  },
}
