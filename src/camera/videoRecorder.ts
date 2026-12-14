/**
 * Videoopptak i kameraet (SIGN-1893, felles siden SIGN-2195): et kort opptak med lyd,
 * tatt med nettleserens egen opptaker (`MediaRecorder`) fra den samme
 * kamerastrømmen bildene tas fra.
 *
 * Opptaket er komprimert fra start: bitraten er satt så et fullt opptak
 * (45 sekunder) blir rundt 14–15 MB — under opplastingstaket på 20 MB, og
 * lastes opp i bakgrunnen mens samtalen går videre.
 *
 * Alt her er beste innsats, som resten av kameraet: kan nettleseren ikke
 * ta opp, finnes ikke videomodusen, og kunden tar bilder som før.
 */

/**
 * Opptaket stopper av seg selv etter så mange sekunder. 20 sekunder var for
 * kort til å vise et rom og fortelle (intern test, SIGN-1860); 45 er det
 * lengste som holder seg trygt under opplastingstaket med denne bitraten.
 * Grensen forsvinner først når opptaket lastes opp i biter.
 */
export const VIDEO_MAX_SECONDS = 45

export const VIDEO_BITS_PER_SECOND = 2_500_000

export const VIDEO_AUDIO_BITS_PER_SECOND = 64_000

/** Opptak kortere enn dette er et feiltrykk og kastes. */
export const VIDEO_MIN_DURATION_MS = 1_000

/**
 * Formatene vi ber om, i prioritert rekkefølge. MP4 først: det spilles av
 * overalt (Safari på iPhone tar bare opp MP4). WebM er det Chrome på
 * Android gir når MP4 ikke finnes.
 */
export const VIDEO_MIME_CANDIDATES = [
  'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
  'video/mp4',
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
] as const

export const canRecordVideo = (): boolean =>
  typeof MediaRecorder === 'function' && typeof MediaStream === 'function'

/** Første format nettleseren sier den kan ta opp; `null` = la nettleseren velge. */
export const pickRecorderMimeType = (
  isSupported: (mimeType: string) => boolean = (mimeType) => MediaRecorder.isTypeSupported(mimeType),
): string | null => {
  for (const candidate of VIDEO_MIME_CANDIDATES) {
    try {
      if (isSupported(candidate)) return candidate
    } catch {
      // En nettleser som ikke kan svare, kan heller ikke formatet.
    }
  }

  return null
}

/** Filtypen uten kodeker: det serveren og avspilleren trenger. */
export const recordingContainer = (mimeType: string): { mimeType: string; extension: 'mp4' | 'webm' } =>
  /mp4/i.test(mimeType)
    ? { mimeType: 'video/mp4', extension: 'mp4' }
    : { mimeType: 'video/webm', extension: 'webm' }

export interface RecordedVideo {
  file: File
  durationMs: number
  hasAudio: boolean
}

export interface VideoRecording {
  readonly hasAudio: boolean
  /** Filnavnet opptaket får, kjent fra start. */
  readonly fileName: string
  /** Tiden opptaket har gått, i millisekunder. */
  elapsedMs: () => number
  /** Stopper og gir opptaket; `null` når det ble for kort eller tomt. */
  stop: () => Promise<RecordedVideo | null>
  /** Stopper og kaster opptaket. */
  cancel: () => void
}

export interface StartVideoRecordingOptions {
  /** Kamerastrømmen søkeren viser. */
  stream: MediaStream
  /**
   * Lydsporet opptaket får. Opptakeren eier det og stopper det når
   * opptaket er over — gi den derfor en kopi (`clone()`) av et spor andre
   * også bruker. `null` = opptak uten lyd.
   */
  audioTrack?: MediaStreamTrack | null
  /** Filnavnet uten filtype. */
  name: string
  /**
   * Hvert stykke opptakeren gir fra seg underveis (SIGN-1860): videoen
   * lastes opp i biter mens kunden filmer.
   */
  onChunk?: (chunk: Blob) => void
  now?: () => number
}

/**
 * Starter opptaket. `null` når nettleseren ikke kan ta opp strømmen; da er
 * lydsporet alt stoppet.
 */
export const startVideoRecording = ({
  stream,
  audioTrack = null,
  name,
  onChunk,
  now = () => performance.now(),
}: StartVideoRecordingOptions): VideoRecording | null => {
  const releaseAudio = () => audioTrack?.stop()

  if (!canRecordVideo()) {
    releaseAudio()
    return null
  }

  const videoTracks = stream.getVideoTracks()

  if (!videoTracks.length) {
    releaseAudio()
    return null
  }

  // Et spor telefonen har dempet, gir et lydspor uten lyd i fila — og en
  // avspiller som venter på lyden som aldri kommer. Da tas opptaket uten.
  const hasAudio = audioTrack?.readyState === 'live' && !audioTrack.muted
  const recordedStream = new MediaStream(hasAudio && audioTrack ? [...videoTracks, audioTrack] : videoTracks)
  const mimeType = pickRecorderMimeType()
  let recorder: MediaRecorder

  try {
    recorder = new MediaRecorder(recordedStream, {
      ...(mimeType ? { mimeType } : {}),
      videoBitsPerSecond: VIDEO_BITS_PER_SECOND,
      audioBitsPerSecond: VIDEO_AUDIO_BITS_PER_SECOND,
    })
  } catch {
    try {
      // Avviser nettleseren innstillingene, tar den opp med sine egne.
      recorder = new MediaRecorder(recordedStream)
    } catch {
      releaseAudio()
      return null
    }
  }

  const chunks: Blob[] = []
  const startedAt = now()
  let stoppedAt: number | null = null
  let cancelled = false

  recorder.addEventListener('dataavailable', (event) => {
    if (!event.data || event.data.size === 0) return

    chunks.push(event.data)
    // Et forkastet opptak sender ikke flere stykker.
    if (!cancelled) onChunk?.(event.data)
  })

  const stopped = new Promise<void>((resolve) => {
    recorder.addEventListener('stop', () => resolve(), { once: true })
    // En opptaker som feiler, er også ferdig — med det den rakk å ta opp.
    recorder.addEventListener('error', () => resolve(), { once: true })
  })

  try {
    // Opptaket leveres i biter, så en opptaker som stopper brått, likevel har gitt noe.
    recorder.start(1_000)
  } catch {
    releaseAudio()
    return null
  }

  const halt = () => {
    stoppedAt ??= now()

    if (recorder.state !== 'inactive') {
      try {
        recorder.stop()
      } catch {
        // Alt stoppet.
      }
    }
  }

  return {
    hasAudio,
    fileName: `${name}.${recordingContainer(recorder.mimeType || mimeType || '').extension}`,
    elapsedMs: () => (stoppedAt ?? now()) - startedAt,
    stop: async () => {
      halt()
      await stopped
      releaseAudio()

      const durationMs = (stoppedAt ?? now()) - startedAt
      const size = chunks.reduce((sum, chunk) => sum + chunk.size, 0)

      if (cancelled || size === 0 || durationMs < VIDEO_MIN_DURATION_MS) {
        return null
      }

      const container = recordingContainer(recorder.mimeType || mimeType || chunks[0]?.type || '')

      return {
        file: new File(chunks, `${name}.${container.extension}`, { type: container.mimeType }),
        durationMs: Math.round(durationMs),
        hasAudio,
      }
    },
    cancel: () => {
      cancelled = true
      halt()
      releaseAudio()
    },
  }
}

/**
 * Mikrofonen for et opptak når ingen talesamtale har den fra før (kunden
 * skriver, eller samtalen er ikke koblet til). Lever samtalen, deles
 * hennes mikrofon i stedet: to åpne mikrofoner i samme fane gjør at
 * iPhone demper den første. `null` når kunden ikke gir tilgang — da tas
 * opptaket uten lyd.
 */
export const openRecordingMicrophone = async (): Promise<MediaStreamTrack | null> => {
  if (typeof navigator === 'undefined' || typeof navigator.mediaDevices?.getUserMedia !== 'function') {
    return null
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
      video: false,
    })

    return stream.getAudioTracks()[0] ?? null
  } catch {
    return null
  }
}

/** Tidtelleren i kameraet: «0:07». */
export const formatRecordingTime = (milliseconds: number): string => {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000))

  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}
