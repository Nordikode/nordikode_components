import { describe, expect, it } from 'vitest'

import { nkProductThemes } from '../src/tokens'

// Hvert produkt har sin egen palett (skillen `design-system`, «Hvert produkt
// har sin egen palett»): to temaer deler aldri handlingsfarge eller rail. Et
// nytt produkt som sprer et annet produkts tema uten egne farger, stopper her
// i stedet for å bli oppdaget i en gjennomgang.

const themes = Object.entries(nkProductThemes)

// Plattformappene (company, account, developer) har ingen rail: de navigerer
// med SectionNav, og rail-rollene i platformTheme er arvet og ubrukt.
const withRail = themes.filter(([key]) => key !== 'platform')

function duplicates(entries: Array<[string, string]>): string[] {
  const owners = new Map<string, string>()
  const found: string[] = []

  for (const [key, value] of entries) {
    const color = value.toLowerCase()
    const owner = owners.get(color)

    if (owner) found.push(`${owner} og ${key} deler ${color}`)
    else owners.set(color, key)
  }

  return found
}

describe('hvert produkt har sin egen palett', () => {
  for (const mode of ['light', 'dark'] as const) {
    it(`ingen temaer deler handlingsfarge (primary, ${mode})`, () => {
      expect(duplicates(themes.map(([key, theme]) => [key, theme[mode].primary]))).toEqual([])
    })

    it(`ingen produkter deler rail (surfaceRail, ${mode})`, () => {
      expect(duplicates(withRail.map(([key, theme]) => [key, theme[mode].surfaceRail]))).toEqual([])
    })
  }
})
