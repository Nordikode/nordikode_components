/**
 * Telefonens egen bildesjekk (SIGN-1892, felles siden SIGN-2195): skarphet
 * og lys regnes ut i nettleseren idet bildet tas, så brukeren får svar med
 * en gang — uten å vente på opplasting eller AI. Sjekken er et grovt mål,
 * ikke en dom: et bilde den er usikker på, kan brukeren alltid beholde.
 *
 *  - Skarphet: variansen i Laplace-filteret over gråtonebildet. Et skarpt
 *    bilde har mange harde kanter (høy varians); et uskarpt eller ristet
 *    bilde har få.
 *  - Lys: snittlysheten. Et nesten svart eller utbrent bilde viser ikke
 *    overflater og detaljer.
 *
 * Grensene er satt forsiktig og skal kalibreres i den interne testrunden:
 * måltallene følger med i målingen per bilde (`intake_photo_checked`).
 */
export type PhotoQualityVerdict = 'ok' | 'blurry' | 'dark' | 'bright'

export interface PhotoQuality {
  verdict: PhotoQualityVerdict
  /** Variansen i Laplace-filteret; lav = uskarpt. */
  sharpness: number
  /** Snittlysheten, 0–255. */
  brightness: number
}

/** Lengste side bildet regnes på: stor nok til at bevegelsesuskarphet synes. */
export const PHOTO_ANALYSIS_DIMENSION = 512

export const PHOTO_QUALITY_THRESHOLDS = {
  minSharpness: 60,
  minBrightness: 45,
  maxBrightness: 238,
} as const

/**
 * Måler et RGBA-bilde (slik `getImageData` gir det). Mørkt og utbrent går
 * foran uskarpt: et bilde uten lys har heller ingen kanter, og da er det
 * lyset kunden kan gjøre noe med.
 */
export const analyzePhotoPixels = (
  data: ArrayLike<number>,
  width: number,
  height: number,
): PhotoQuality => {
  const pixelCount = width * height

  if (pixelCount <= 0 || data.length < pixelCount * 4) {
    return { verdict: 'ok', sharpness: 0, brightness: 0 }
  }

  const luma = new Float32Array(pixelCount)
  let lumaSum = 0

  for (let index = 0; index < pixelCount; index += 1) {
    const offset = index * 4
    const value = 0.299 * data[offset] + 0.587 * data[offset + 1] + 0.114 * data[offset + 2]
    luma[index] = value
    lumaSum += value
  }

  const brightness = lumaSum / pixelCount

  let laplaceSum = 0
  let laplaceSquareSum = 0
  let laplaceCount = 0

  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const index = y * width + x
      const value = luma[index - width] + luma[index + width] + luma[index - 1] + luma[index + 1] - 4 * luma[index]
      laplaceSum += value
      laplaceSquareSum += value * value
      laplaceCount += 1
    }
  }

  const laplaceMean = laplaceCount > 0 ? laplaceSum / laplaceCount : 0
  const sharpness = laplaceCount > 0 ? laplaceSquareSum / laplaceCount - laplaceMean * laplaceMean : 0

  let verdict: PhotoQualityVerdict = 'ok'

  if (brightness < PHOTO_QUALITY_THRESHOLDS.minBrightness) {
    verdict = 'dark'
  } else if (brightness > PHOTO_QUALITY_THRESHOLDS.maxBrightness) {
    verdict = 'bright'
  } else if (sharpness < PHOTO_QUALITY_THRESHOLDS.minSharpness) {
    verdict = 'blurry'
  }

  return {
    verdict,
    sharpness: Math.round(sharpness * 10) / 10,
    brightness: Math.round(brightness * 10) / 10,
  }
}

/**
 * Måler et bilde eller et videobilde. Kilden tegnes ned til
 * `PHOTO_ANALYSIS_DIMENSION` først. Lar bildet seg ikke lese (ingen canvas,
 * et format nettleseren ikke dekoder), gis `null` — da er det ingen sjekk,
 * og bildet går videre som godtatt.
 */
export const analyzePhotoSource = (
  source: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
): PhotoQuality | null => {
  if (sourceWidth <= 0 || sourceHeight <= 0 || typeof document === 'undefined') {
    return null
  }

  try {
    const scale = Math.min(1, PHOTO_ANALYSIS_DIMENSION / Math.max(sourceWidth, sourceHeight))
    const width = Math.max(3, Math.round(sourceWidth * scale))
    const height = Math.max(3, Math.round(sourceHeight * scale))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height

    const context = canvas.getContext('2d', { willReadFrequently: true })

    if (!context) {
      return null
    }

    context.drawImage(source, 0, 0, width, height)

    return analyzePhotoPixels(context.getImageData(0, 0, width, height).data, width, height)
  } catch {
    return null
  }
}

/** Måler en bildefil (reserven uten kamera i siden); `null` når den ikke lar seg dekode. */
export const analyzePhotoFile = async (file: Blob): Promise<PhotoQuality | null> => {
  if (typeof createImageBitmap !== 'function') {
    return null
  }

  try {
    const bitmap = await createImageBitmap(file)

    try {
      return analyzePhotoSource(bitmap, bitmap.width, bitmap.height)
    } finally {
      bitmap.close()
    }
  } catch {
    return null
  }
}

export const needsDeviceRetake = (quality: PhotoQuality | null | undefined): boolean =>
  quality != null && quality.verdict !== 'ok'
