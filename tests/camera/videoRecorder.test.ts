import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  canRecordVideo,
  formatRecordingTime,
  pickRecorderMimeType,
  recordingContainer,
  startVideoRecording,
  VIDEO_AUDIO_BITS_PER_SECOND,
  VIDEO_BITS_PER_SECOND,
  VIDEO_MAX_SECONDS,
} from '../../src/camera/videoRecorder'

// Videoopptaket i kameraet (SIGN-1893). Nettleserens opptaker er stubbet:
// testene sier hva vi ber den om, og hva vi gjør med det den gir.

type Listener = (event: { data?: Blob }) => void

class FakeRecorder {
  static instances: FakeRecorder[] = []

  static supported: string[] = ['video/webm;codecs=vp9,opus', 'video/webm']

  static rejectOptions = false

  static isTypeSupported = (mimeType: string) => FakeRecorder.supported.includes(mimeType)

  state: 'inactive' | 'recording' = 'inactive'

  mimeType: string

  listeners = new Map<string, Listener[]>()

  constructor(public stream: MediaStream, public options?: MediaRecorderOptions) {
    if (options && FakeRecorder.rejectOptions) {
      throw new DOMException('NotSupportedError')
    }

    this.mimeType = options?.mimeType ?? 'video/mp4'
    FakeRecorder.instances.push(this)
  }

  addEventListener(type: string, listener: Listener) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener])
  }

  emit(type: string, event: { data?: Blob } = {}) {
    this.listeners.get(type)?.forEach((listener) => listener(event))
  }

  start = vi.fn(() => {
    this.state = 'recording'
  })

  stop = vi.fn(() => {
    this.state = 'inactive'
    this.emit('dataavailable', { data: new Blob(['opptak']) })
    this.emit('stop')
  })
}

const audioTrack = () => ({ readyState: 'live', kind: 'audio', stop: vi.fn() }) as unknown as MediaStreamTrack & { stop: ReturnType<typeof vi.fn> }
const cameraStream = (tracks = [{ kind: 'video' }]) => ({ getVideoTracks: () => tracks }) as unknown as MediaStream

describe('videoopptaket', () => {
  let clock = 0

  beforeEach(() => {
    clock = 0
    FakeRecorder.instances = []
    FakeRecorder.supported = ['video/webm;codecs=vp9,opus', 'video/webm']
    FakeRecorder.rejectOptions = false
    vi.stubGlobal('MediaRecorder', FakeRecorder)
    vi.stubGlobal('MediaStream', class {
      constructor(public tracks: unknown[] = []) {}
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  const record = (options: { audio?: ReturnType<typeof audioTrack> | null; onChunk?: (chunk: Blob) => void } = {}) =>
    startVideoRecording({
      stream: cameraStream(),
      audioTrack: options.audio ?? null,
      name: 'video-1-1',
      onChunk: options.onChunk,
      now: () => clock,
    })

  it('ber om MP4 først og WebM når MP4 ikke finnes', () => {
    expect(pickRecorderMimeType((mimeType) => mimeType.startsWith('video/mp4'))).toBe('video/mp4;codecs=avc1.42E01E,mp4a.40.2')
    expect(pickRecorderMimeType((mimeType) => mimeType === 'video/webm')).toBe('video/webm')
    expect(pickRecorderMimeType(() => false)).toBeNull()
    expect(pickRecorderMimeType(() => {
      throw new Error('ukjent')
    })).toBeNull()
  })

  it('gir filen typen uten kodeker, slik serveren og avspilleren trenger', () => {
    expect(recordingContainer('video/mp4;codecs=avc1.42E01E,mp4a.40.2')).toEqual({ mimeType: 'video/mp4', extension: 'mp4' })
    expect(recordingContainer('video/webm;codecs=vp9,opus')).toEqual({ mimeType: 'video/webm', extension: 'webm' })
    expect(recordingContainer('')).toEqual({ mimeType: 'video/webm', extension: 'webm' })
  })

  it('er komprimert fra start: et fullt opptak er godt under opplastingstaket', () => {
    const fullRecordingBytes = (VIDEO_MAX_SECONDS * (VIDEO_BITS_PER_SECOND + VIDEO_AUDIO_BITS_PER_SECOND)) / 8

    expect(VIDEO_MAX_SECONDS).toBe(45)
    // Rundt 14–15 MB: under opplastingstaket på 20 MB (Sign, Proof) med god
    // margin for en nettleser som tar litt i overkant av bitraten.
    expect(fullRecordingBytes).toBeLessThan(20 * 1024 * 1024 * 0.75)
  })

  it('tar opp kamerabildet med lyd og gir en videofil', async () => {
    const audio = audioTrack()
    const recording = record({ audio })

    expect(recording).not.toBeNull()
    expect(recording?.hasAudio).toBe(true)

    const [recorder] = FakeRecorder.instances
    expect(recorder.options).toEqual({
      mimeType: 'video/webm;codecs=vp9,opus',
      videoBitsPerSecond: VIDEO_BITS_PER_SECOND,
      audioBitsPerSecond: VIDEO_AUDIO_BITS_PER_SECOND,
    })
    // Bildet og lyden i samme opptak.
    expect((recorder.stream as unknown as { tracks: unknown[] }).tracks).toHaveLength(2)
    expect(recorder.start).toHaveBeenCalledWith(1_000)

    clock = 17_400
    expect(recording?.elapsedMs()).toBe(17_400)

    const recorded = await recording?.stop()

    expect(recorded?.file.name).toBe('video-1-1.webm')
    expect(recorded?.file.type).toBe('video/webm')
    expect(recorded?.durationMs).toBe(17_400)
    expect(recorded?.hasAudio).toBe(true)
    // Kopien av mikrofonen slippes når opptaket er over.
    expect(audio.stop).toHaveBeenCalledTimes(1)
  })

  it('tar opp uten lyd når mikrofonen ikke er tilgjengelig', async () => {
    const recording = record()

    expect(recording?.hasAudio).toBe(false)
    expect((FakeRecorder.instances[0].stream as unknown as { tracks: unknown[] }).tracks).toHaveLength(1)

    clock = 5_000
    expect((await recording?.stop())?.hasAudio).toBe(false)
  })

  it('tar opp uten lyd når telefonen har dempet mikrofonsporet', async () => {
    // Et dempet spor gir et lydspor uten lyd i fila, og en avspiller som
    // venter på lyden (SIGN-1860).
    const audio = { ...audioTrack(), muted: true } as unknown as MediaStreamTrack & { stop: ReturnType<typeof vi.fn> }
    const recording = record({ audio })

    expect(recording?.hasAudio).toBe(false)
    expect((FakeRecorder.instances[0].stream as unknown as { tracks: unknown[] }).tracks).toHaveLength(1)

    clock = 5_000
    await recording?.stop()
    expect(audio.stop).toHaveBeenCalledTimes(1)
  })

  it('gir MP4 der nettleseren tar opp MP4 (Safari på iPhone)', async () => {
    FakeRecorder.supported = ['video/mp4']
    const recording = record()

    clock = 8_000
    const recorded = await recording?.stop()

    expect(recorded?.file.name).toBe('video-1-1.mp4')
    expect(recorded?.file.type).toBe('video/mp4')
  })

  // SIGN-1860: videoen lastes opp i biter mens kunden filmer.
  it('gir fra seg stykkene underveis, og filnavnet er kjent fra start', async () => {
    const chunks: Blob[] = []
    const recording = record({ onChunk: (chunk) => chunks.push(chunk) })

    expect(recording?.fileName).toBe('video-1-1.webm')

    const [recorder] = FakeRecorder.instances
    recorder.emit('dataavailable', { data: new Blob(['første']) })
    recorder.emit('dataavailable', { data: new Blob([]) })
    recorder.emit('dataavailable', { data: new Blob(['andre']) })

    // Tomme stykker gis ikke videre.
    expect(chunks).toHaveLength(2)

    clock = 5_000
    const recorded = await recording?.stop()

    // Stykket som kom da opptaket stoppet, er også gitt videre, og fila
    // har alle stykkene.
    expect(chunks).toHaveLength(3)
    expect(recorded?.file.size).toBe(chunks.reduce((sum, chunk) => sum + chunk.size, 0))
  })

  it('gir ikke fra seg flere stykker når opptaket er forkastet', () => {
    const chunks: Blob[] = []
    const recording = record({ onChunk: (chunk) => chunks.push(chunk) })

    recording?.cancel()

    expect(chunks).toHaveLength(0)
  })

  it('kaster et opptak som er et feiltrykk', async () => {
    const recording = record()

    clock = 400
    expect(await recording?.stop()).toBeNull()
  })

  it('kaster opptaket og slipper mikrofonen når det avbrytes', async () => {
    const audio = audioTrack()
    const recording = record({ audio })

    clock = 6_000
    recording?.cancel()

    expect(FakeRecorder.instances[0].stop).toHaveBeenCalled()
    expect(audio.stop).toHaveBeenCalled()
    expect(await recording?.stop()).toBeNull()
  })

  it('tar opp med nettleserens egne innstillinger når den avviser våre', async () => {
    FakeRecorder.rejectOptions = true
    const recording = record()

    expect(recording).not.toBeNull()
    expect(FakeRecorder.instances[0].options).toBeUndefined()

    clock = 3_000
    expect((await recording?.stop())?.file.name).toBe('video-1-1.mp4')
  })

  it('gir null, og slipper mikrofonen, når nettleseren ikke kan ta opp', () => {
    const audio = audioTrack()

    expect(startVideoRecording({ stream: cameraStream([]), audioTrack: audio, name: 'video-1-1' })).toBeNull()
    expect(audio.stop).toHaveBeenCalledTimes(1)

    vi.stubGlobal('MediaRecorder', undefined)
    expect(canRecordVideo()).toBe(false)
    expect(startVideoRecording({ stream: cameraStream(), audioTrack: audio, name: 'video-1-1' })).toBeNull()
    expect(audio.stop).toHaveBeenCalledTimes(2)
  })

  it('viser tiden som minutter og sekunder', () => {
    expect(formatRecordingTime(0)).toBe('0:00')
    expect(formatRecordingTime(7_900)).toBe('0:07')
    expect(formatRecordingTime(20_000)).toBe('0:20')
    expect(formatRecordingTime(65_000)).toBe('1:05')
  })
})
