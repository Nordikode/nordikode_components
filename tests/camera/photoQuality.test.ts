import { describe, expect, it } from 'vitest'
import {
  PHOTO_QUALITY_THRESHOLDS,
  analyzePhotoPixels,
  needsDeviceRetake,
} from '../../src/camera/photoQuality'

// Telefonens egen bildesjekk (SIGN-1892): skarphet og lys regnes ut i
// nettleseren idet bildet tas, så kunden får svar før noe er lastet opp.
// Testene bygger bildene selv, piksel for piksel — ingen filer, ingen canvas.

const WIDTH = 64
const HEIGHT = 64

/** Et RGBA-bilde der hver piksel får gråtonen `shade(x, y)`. */
const image = (shade: (x: number, y: number) => number): Uint8ClampedArray => {
  const data = new Uint8ClampedArray(WIDTH * HEIGHT * 4)

  for (let y = 0; y < HEIGHT; y += 1) {
    for (let x = 0; x < WIDTH; x += 1) {
      const offset = (y * WIDTH + x) * 4
      const value = shade(x, y)
      data[offset] = value
      data[offset + 1] = value
      data[offset + 2] = value
      data[offset + 3] = 255
    }
  }

  return data
}

// Fliser: harde kanter annenhver fjerde piksel.
const tiles = (dark: number, light: number) => image((x, y) => ((Math.floor(x / 4) + Math.floor(y / 4)) % 2 ? dark : light))

describe('analyzePhotoPixels', () => {
  it('godtar et skarpt bilde med vanlig lys', () => {
    const quality = analyzePhotoPixels(tiles(70, 190), WIDTH, HEIGHT)

    expect(quality.verdict).toBe('ok')
    expect(quality.sharpness).toBeGreaterThan(PHOTO_QUALITY_THRESHOLDS.minSharpness)
    expect(needsDeviceRetake(quality)).toBe(false)
  })

  it('kaller et bilde uten kanter uskarpt', () => {
    // En jevn overgang fra mørkt til lyst: ingen harde kanter noe sted.
    const quality = analyzePhotoPixels(image((x) => 90 + x), WIDTH, HEIGHT)

    expect(quality.verdict).toBe('blurry')
    expect(quality.sharpness).toBeLessThan(PHOTO_QUALITY_THRESHOLDS.minSharpness)
    expect(needsDeviceRetake(quality)).toBe(true)
  })

  it('kaller et nesten svart bilde mørkt, også når det har kanter', () => {
    const quality = analyzePhotoPixels(tiles(2, 40), WIDTH, HEIGHT)

    expect(quality.verdict).toBe('dark')
    expect(quality.brightness).toBeLessThan(PHOTO_QUALITY_THRESHOLDS.minBrightness)
  })

  it('kaller et utbrent bilde for lyst', () => {
    expect(analyzePhotoPixels(tiles(236, 255), WIDTH, HEIGHT).verdict).toBe('bright')
  })

  it('feller ingen dom over et bilde som ikke lar seg lese', () => {
    expect(analyzePhotoPixels(new Uint8ClampedArray(0), 0, 0).verdict).toBe('ok')
    expect(needsDeviceRetake(null)).toBe(false)
  })
})
