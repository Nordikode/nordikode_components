import { captureVideoFrame, type CapturedPhoto } from './cameraStream'
import { analyzePhotoPixels, PHOTO_QUALITY_THRESHOLDS, type PhotoQuality } from './photoQuality'

/**
 * Stillbilder fra et videoopptak (SIGN-1893, felles siden SIGN-2195). Mens kunden filmer, ser
 * telefonen på kamerabildet noen ganger i sekundet og tar vare på det
 * skarpeste bildet i hvert lille tidsvindu. Når opptaket stoppes, velges
 * noen få av dem: skarpe, og ulike hverandre. De lastes opp og vurderes
 * som vanlige bilder, så samtalen har noe å se på med en gang — uten å
 * vente på at videoen er lastet opp.
 *
 * Bildene hentes fra den samme kamerastrømmen opptaket tas fra, mens det
 * pågår. Å spole i en ferdig opptaksfil er upålitelig i nettleseren
 * (opptakerens filer mangler ofte lengde og søkepunkter).
 */

/** Så mange stillbilder velges fra ett opptak, når det finnes nok ulike. */
export const VIDEO_STILL_TARGET = 4

/** Et opptak på 15 sekunder eller mer skal alltid gi minst så mange. */
export const VIDEO_STILL_MINIMUM = 3

/** Så ofte telefonen ser på kamerabildet under opptaket. */
export const VIDEO_STILL_SAMPLE_INTERVAL_MS = 500

/** Ett bilde tas vare på per vindu, så bildene sprer seg over opptaket. */
export const VIDEO_STILL_WINDOW_MS = 2_500

/**
 * To bilder regnes som ulike når lysheten i rutenettet deres skiller seg
 * med minst dette i snitt (0–255). Satt forsiktig; kalibreres i den
 * interne testrunden sammen med grensene i telefonens bildesjekk.
 */
export const VIDEO_STILL_MIN_DIFFERENCE = 10

/** Lengste side kamerabildet måles på under opptak — lett nok til å gå ofte. */
const FRAME_ANALYSIS_DIMENSION = 256

/** Rutenettet et bilde sammenlignes på (8 × 8 snittlysheter). */
const SIGNATURE_GRID = 8

/**
 * Stillbildene bærer opptakets navn: `video-…-still-3.jpg`. Navnet følger
 * bildet til prosjektet, så flaten kjenner et stillbilde igjen også etter
 * at siden er lastet på nytt — et stillbilde kan ikke «tas på nytt», og
 * skal aldri få det spørsmålet.
 */
export const videoStillName = (recordingName: string, index: number): string => `${recordingName}-still-${index}.jpg`

export const isVideoStillName = (fileName: unknown): boolean =>
  typeof fileName === 'string' && /^video-.+-still-\d+\.jpe?g$/i.test(fileName)

export interface StillCandidate<T = unknown> {
  /** Tiden inn i opptaket, i millisekunder. */
  timeMs: number
  quality: PhotoQuality
  /** Snittlyshet per rute — et grovt avtrykk av hva bildet viser. */
  signature: number[]
  payload: T
}

export interface FrameMeasure {
  quality: PhotoQuality
  signature: number[]
}

/** Snittlysheten i hver rute av et RGBA-bilde: et avtrykk til å sammenligne bilder med. */
export const frameSignature = (data: ArrayLike<number>, width: number, height: number): number[] => {
  const sums = new Array<number>(SIGNATURE_GRID * SIGNATURE_GRID).fill(0)
  const counts = new Array<number>(SIGNATURE_GRID * SIGNATURE_GRID).fill(0)

  if (width <= 0 || height <= 0 || data.length < width * height * 4) {
    return sums
  }

  for (let y = 0; y < height; y += 1) {
    const row = Math.min(SIGNATURE_GRID - 1, Math.floor((y * SIGNATURE_GRID) / height))

    for (let x = 0; x < width; x += 1) {
      const cell = row * SIGNATURE_GRID + Math.min(SIGNATURE_GRID - 1, Math.floor((x * SIGNATURE_GRID) / width))
      const offset = (y * width + x) * 4

      sums[cell] += 0.299 * data[offset] + 0.587 * data[offset + 1] + 0.114 * data[offset + 2]
      counts[cell] += 1
    }
  }

  return sums.map((sum, index) => (counts[index] > 0 ? sum / counts[index] : 0))
}

/** Snittforskjellen mellom to avtrykk (0 = like, 255 = svart mot hvitt). */
export const signatureDifference = (a: readonly number[], b: readonly number[]): number => {
  const length = Math.min(a.length, b.length)

  if (length === 0) {
    return 0
  }

  let sum = 0

  for (let index = 0; index < length; index += 1) {
    sum += Math.abs(a[index] - b[index])
  }

  return sum / length
}

const hasUsableLight = (quality: PhotoQuality): boolean =>
  quality.brightness >= PHOTO_QUALITY_THRESHOLDS.minBrightness
  && quality.brightness <= PHOTO_QUALITY_THRESHOLDS.maxBrightness

/**
 * Velger stillbildene: de skarpeste først, og bare bilder som er ulike dem
 * som alt er valgt. Finnes det ikke nok ulike, fylles det på med de
 * skarpeste som er igjen, så et opptak med nok bilder alltid gir minst
 * `minimum`. Mørke og utbrente bilder velges bare når det ikke finnes
 * andre. Svaret står i den rekkefølgen kunden filmet dem.
 */
export const pickStills = <T>(
  candidates: readonly StillCandidate<T>[],
  {
    target = VIDEO_STILL_TARGET,
    minimum = VIDEO_STILL_MINIMUM,
    minDifference = VIDEO_STILL_MIN_DIFFERENCE,
  }: { target?: number; minimum?: number; minDifference?: number } = {},
): StillCandidate<T>[] => {
  const bySharpness = (pool: readonly StillCandidate<T>[]) =>
    [...pool].sort((a, b) => b.quality.sharpness - a.quality.sharpness)
  const lit = candidates.filter((candidate) => hasUsableLight(candidate.quality))
  const picked: StillCandidate<T>[] = []

  const take = (pool: readonly StillCandidate<T>[], limit: number, difference: number) => {
    for (const candidate of bySharpness(pool)) {
      if (picked.length >= limit) return
      if (picked.includes(candidate)) continue

      if (picked.every((chosen) => signatureDifference(chosen.signature, candidate.signature) >= difference)) {
        picked.push(candidate)
      }
    }
  }

  // Først de som er ulike nok; så de skarpeste som er igjen, opp til minstetallet.
  take(lit, target, minDifference)
  take(lit, minimum, 0)
  take(candidates, minimum, 0)

  return picked.sort((a, b) => a.timeMs - b.timeMs)
}

/** Måler kamerabildet akkurat nå; `null` når det ikke lar seg lese. */
export const measureVideoFrame = (video: HTMLVideoElement): FrameMeasure | null => {
  const sourceWidth = video.videoWidth
  const sourceHeight = video.videoHeight

  if (!sourceWidth || !sourceHeight || typeof document === 'undefined') {
    return null
  }

  try {
    const scale = Math.min(1, FRAME_ANALYSIS_DIMENSION / Math.max(sourceWidth, sourceHeight))
    const width = Math.max(3, Math.round(sourceWidth * scale))
    const height = Math.max(3, Math.round(sourceHeight * scale))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height

    const context = canvas.getContext('2d', { willReadFrequently: true })

    if (!context) {
      return null
    }

    context.drawImage(video, 0, 0, width, height)
    const { data } = context.getImageData(0, 0, width, height)

    return {
      quality: analyzePhotoPixels(data, width, height),
      signature: frameSignature(data, width, height),
    }
  } catch {
    return null
  }
}

export interface VideoStill {
  file: File
  quality: PhotoQuality
  timeMs: number
}

export interface VideoStillSampler {
  /** Ser på kamerabildet nå, `timeMs` inn i opptaket. */
  sample: (video: HTMLVideoElement, timeMs: number) => Promise<void>
  /** Opptaket er stoppet: de valgte stillbildene, i den rekkefølgen de ble filmet. */
  finish: () => Promise<VideoStill[]>
}

export interface VideoStillSamplerOptions {
  /** Filnavnet til stillbilde nummer `index` (fra 1). */
  name: (index: number) => string
  measure?: (video: HTMLVideoElement) => FrameMeasure | null
  capture?: (video: HTMLVideoElement, name: string) => Promise<CapturedPhoto | null>
  windowMs?: number
}

/**
 * Samler stillbilder mens opptaket går. Hvert vindu beholder det skarpeste
 * bildet det har sett; bare et bilde som slår vinduets beste, tas ut i full
 * størrelse (det koster), så telefonen ikke jobber med bilder ingen bruker.
 */
export const createVideoStillSampler = ({
  name,
  measure = measureVideoFrame,
  capture = captureVideoFrame,
  windowMs = VIDEO_STILL_WINDOW_MS,
}: VideoStillSamplerOptions): VideoStillSampler => {
  const windows = new Map<number, StillCandidate<File>>()
  let inFlight: Promise<void> = Promise.resolve()
  let busy = false

  const consider = async (video: HTMLVideoElement, timeMs: number) => {
    const measured = measure(video)

    if (!measured) return

    const index = Math.floor(Math.max(0, timeMs) / windowMs)
    const best = windows.get(index)

    if (best && best.quality.sharpness >= measured.quality.sharpness) return

    const photo = await capture(video, 'still.jpg')

    if (photo) {
      windows.set(index, { timeMs, quality: measured.quality, signature: measured.signature, payload: photo.file })
    }
  }

  return {
    sample: (video, timeMs) => {
      // Forrige bilde tas fortsatt ut: dette hoppes over heller enn å stå i kø.
      if (busy) return inFlight

      busy = true
      inFlight = consider(video, timeMs)
        .catch(() => {})
        .finally(() => {
          busy = false
        })

      return inFlight
    },
    finish: async () => {
      await inFlight

      return pickStills([...windows.values()]).map((candidate, index) => ({
        file: new File([candidate.payload], name(index + 1), { type: candidate.payload.type || 'image/jpeg' }),
        quality: candidate.quality,
        timeMs: candidate.timeMs,
      }))
    },
  }
}
