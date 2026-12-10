import { describe, expect, it, vi } from 'vitest'
import {
  createVideoStillSampler,
  frameSignature,
  isVideoStillName,
  pickStills,
  signatureDifference,
  VIDEO_STILL_MINIMUM,
  VIDEO_STILL_TARGET,
  VIDEO_STILL_WINDOW_MS,
  videoStillName,
  type FrameMeasure,
  type StillCandidate,
} from '../../src/camera/videoStills'

// Stillbilder fra et videoopptak (SIGN-1893): telefonen plukker skarpe,
// ulike bilder fra kamerabildet mens opptaket går. Ingen kamera her —
// målingen og bildeuttaket er stubbet.

const flat = (value: number) => new Array<number>(64).fill(value)

const candidate = (
  timeMs: number,
  sharpness: number,
  signature: number[],
  brightness = 128,
): StillCandidate<string> => ({
  timeMs,
  quality: { verdict: 'ok', sharpness, brightness },
  signature,
  payload: `frame-${timeMs}`,
})

const rgba = (width: number, height: number, luma: (x: number, y: number) => number) => {
  const data = new Uint8ClampedArray(width * height * 4)

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = (y * width + x) * 4
      const value = luma(x, y)
      data[offset] = value
      data[offset + 1] = value
      data[offset + 2] = value
      data[offset + 3] = 255
    }
  }

  return data
}

describe('frameSignature og signatureDifference', () => {
  it('gir like avtrykk for like bilder og stor forskjell for ulike', () => {
    const dark = frameSignature(rgba(32, 32, () => 20), 32, 32)
    const light = frameSignature(rgba(32, 32, () => 220), 32, 32)
    const halves = frameSignature(rgba(32, 32, (x) => (x < 16 ? 20 : 220)), 32, 32)

    expect(dark).toHaveLength(64)
    expect(signatureDifference(dark, dark)).toBe(0)
    expect(signatureDifference(dark, light)).toBeCloseTo(200, 0)
    // Halve bildet er likt det mørke, halve det lyse.
    expect(signatureDifference(dark, halves)).toBeCloseTo(100, 0)
  })

  it('tåler et tomt bilde', () => {
    expect(frameSignature(new Uint8ClampedArray(0), 0, 0)).toHaveLength(64)
    expect(signatureDifference([], [])).toBe(0)
  })
})

describe('pickStills', () => {
  it('velger de skarpeste bildene som er ulike hverandre, i den rekkefølgen de ble filmet', () => {
    const picked = pickStills([
      candidate(1_000, 300, flat(40)),
      candidate(3_500, 900, flat(42)), // nesten likt det første, men skarpere
      candidate(6_000, 500, flat(120)),
      candidate(8_500, 100, flat(200)),
      candidate(11_000, 700, flat(80)),
      candidate(13_500, 650, flat(160)),
    ])

    expect(picked).toHaveLength(VIDEO_STILL_TARGET)
    expect(picked.map((still) => still.timeMs)).toEqual([3_500, 6_000, 11_000, 13_500])
  })

  it('fyller på til minst tre når bildene ligner hverandre', () => {
    const picked = pickStills([
      candidate(1_000, 300, flat(100)),
      candidate(3_500, 500, flat(101)),
      candidate(6_000, 400, flat(102)),
      candidate(8_500, 200, flat(103)),
    ])

    expect(picked).toHaveLength(VIDEO_STILL_MINIMUM)
    // De tre skarpeste, i tidsrekkefølge.
    expect(picked.map((still) => still.timeMs)).toEqual([1_000, 3_500, 6_000])
  })

  it('velger mørke og utbrente bilder bare når det ikke finnes andre', () => {
    const picked = pickStills([
      candidate(1_000, 900, flat(5), 10), // nesten svart, men «skarpest»
      candidate(3_500, 300, flat(60)),
      candidate(6_000, 280, flat(120)),
      candidate(8_500, 260, flat(180)),
    ])

    expect(picked.map((still) => still.timeMs)).toEqual([3_500, 6_000, 8_500])

    const onlyDark = pickStills([
      candidate(1_000, 90, flat(5), 10),
      candidate(3_500, 80, flat(6), 12),
    ])

    expect(onlyDark).toHaveLength(2)
  })

  it('gir det som finnes når opptaket var for kort til tre', () => {
    expect(pickStills([candidate(500, 300, flat(40))])).toHaveLength(1)
    expect(pickStills([])).toEqual([])
  })
})

describe('videoStillName', () => {
  it('lar stillbildet bære opptakets navn, så flaten kjenner det igjen', () => {
    const name = videoStillName('video-1731400000000-1', 3)

    expect(name).toBe('video-1731400000000-1-still-3.jpg')
    expect(isVideoStillName(name)).toBe(true)
    expect(isVideoStillName('camera-1731400000000-1.jpg')).toBe(false)
    expect(isVideoStillName('video-1731400000000-1.mp4')).toBe(false)
    expect(isVideoStillName(null)).toBe(false)
  })
})

describe('createVideoStillSampler', () => {
  const video = {} as HTMLVideoElement

  // Hver måling gir et nytt motiv (kunden går rundt), med oppgitt skarphet.
  const sampler = (sharpness: (call: number) => number) => {
    let call = 0
    const measure = vi.fn((): FrameMeasure => {
      call += 1

      return {
        quality: { verdict: 'ok', sharpness: sharpness(call), brightness: 128 },
        signature: flat((call * 23) % 255),
      }
    })
    const capture = vi.fn(async (_video: HTMLVideoElement, name: string) => ({
      file: new File([`frame-${call}`], name, { type: 'image/jpeg' }),
      quality: null,
      width: 1440,
      height: 1920,
    }))

    return {
      measure,
      capture,
      sampler: createVideoStillSampler({
        name: (index) => videoStillName('video-1-1', index),
        measure,
        capture,
      }),
    }
  }

  it('plukker minst tre stillbilder fra et opptak på 15–20 sekunder', async () => {
    for (const seconds of [15, 20]) {
      const { sampler: stills } = sampler((call) => 100 + (call % 5) * 40)

      for (let timeMs = 0; timeMs < seconds * 1000; timeMs += 500) {
        await stills.sample(video, timeMs)
      }

      const picked = await stills.finish()

      expect(picked.length).toBeGreaterThanOrEqual(VIDEO_STILL_MINIMUM)
      expect(picked.length).toBeLessThanOrEqual(VIDEO_STILL_TARGET)
      expect(picked.map((still) => still.file.name)).toEqual(
        picked.map((_, index) => `video-1-1-still-${index + 1}.jpg`),
      )
      expect(picked.every((still) => still.file.type === 'image/jpeg')).toBe(true)
      // I den rekkefølgen kunden filmet dem.
      expect(picked.map((still) => still.timeMs)).toEqual([...picked.map((still) => still.timeMs)].sort((a, b) => a - b))
    }
  })

  it('tar bare ut et bilde i full størrelse når det slår vinduets beste', async () => {
    // Skarpheten faller gjennom hvert vindu: bare første bilde i hvert vindu tas ut.
    const { sampler: stills, capture } = sampler((call) => 1_000 - ((call - 1) % 5) * 100)

    for (let timeMs = 0; timeMs < 3 * VIDEO_STILL_WINDOW_MS; timeMs += 500) {
      await stills.sample(video, timeMs)
    }

    expect(capture).toHaveBeenCalledTimes(3)
    expect(await stills.finish()).toHaveLength(3)
  })

  it('hopper over et bilde mens forrige fortsatt tas ut, og tåler et kamera uten bilde', async () => {
    let release!: () => void
    const measure = vi.fn((): FrameMeasure | null => ({
      quality: { verdict: 'ok', sharpness: 200, brightness: 128 },
      signature: flat(90),
    }))
    const capture = vi.fn(() => new Promise<null>((resolve) => {
      release = () => resolve(null)
    }))
    const stills = createVideoStillSampler({ name: (index) => `still-${index}.jpg`, measure, capture })

    const first = stills.sample(video, 0)
    void stills.sample(video, 500)
    expect(measure).toHaveBeenCalledTimes(1)

    release()
    await first

    // Bildet lot seg ikke ta ut: ingen stillbilder, ingen feil.
    expect(await stills.finish()).toEqual([])

    measure.mockReturnValue(null)
    await stills.sample(video, 1_000)
    expect(capture).toHaveBeenCalledTimes(1)
  })
})
