<script setup lang="ts">
// Kameraet (SIGN-1892, vedtak A «Fullskjerm» i lab 3; felles i pakken siden
// SIGN-2195): kameraet tar hele skjermen og står åpent, så neste bilde tas
// med ett trykk. En boble over bildet sier det appen vil si akkurat nå,
// bildene samler seg i en rad med merke per bilde (ring = sjekkes, hake =
// godt, pil = bør tas på nytt), og «Ferdig» lukker. Uten kamera i siden
// (avslått, ingen støtte) er flaten den samme, med vanlig filvalg i stedet
// for søkeren — uten feilmelding.
//
// Video (SIGN-1893): ved siden av bilder kan kameraet ta et kort opptak med
// lyd. Mens brukeren filmer, plukkes stillbilder fra kamerabildet, og når
// opptaket stoppes, gis både videoen og stillbildene videre. Kan
// nettleseren ikke ta opp, finnes ikke videovalget.
//
// Komponenten eier bare kameraet og flaten. Opplasting, vurdering og hva
// boblen sier, eies av den som bruker den: kundeinntaket i Sign styrer den
// selv, og `NkPhotoCapture` er det ferdige kameraet med redigereren for
// alle andre steder man tar bilder.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  captureVideoFrame,
  createSimulatedCamera,
  hasSeveralCameras,
  openCameraStream,
  stopCameraStream,
  type CameraFacing,
  type CameraUnavailableReason,
  type SimulatedCamera,
} from './cameraStream'
import { cameraTexts, fillCameraText, pluralCameraText } from './cameraTexts'
import { analyzePhotoFile } from './photoQuality'
import type { CameraAvailability, CameraCapture, CameraCaptureMode, CameraEditTool, CameraShot, CameraShotStatus, CameraVideo } from './types'
import {
  canRecordVideo,
  formatRecordingTime,
  startVideoRecording,
  VIDEO_MAX_SECONDS,
  type VideoRecording,
} from './videoRecorder'
import {
  createVideoStillSampler,
  VIDEO_STILL_SAMPLE_INTERVAL_MS,
  videoStillName,
  type VideoStillSampler,
} from './videoStills'
import './camera.css'

const EDIT_TOOLS: { id: CameraEditTool; icon: string }[] = [
  { id: 'pen', icon: 'mdi-draw' },
  { id: 'arrow', icon: 'mdi-arrow-top-right' },
  { id: 'text', icon: 'mdi-format-text' },
  { id: 'blur', icon: 'mdi-blur' },
]

/**
 * Det galleriet tar når appen ikke sier noe annet: bilder (HEIC/HEIF nevnes
 * eksplisitt, SIGN-1031) og vanlige dokumenter som planskisser.
 */
const DEFAULT_GALLERY_ACCEPT = 'image/*,.heic,.heif,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.odt,.ods,.odp,.txt,.csv'

const props = withDefaults(defineProps<{
  /** Språket tekstene vises på. */
  locale?: string | null
  /** Hvem som sier det boblen sier (Sign: firmanavnet). Tom = ingen overskrift i boblen. */
  speaker?: string
  /** Det boblen over bildet sier akkurat nå. Tom = ingen boble. */
  message?: string
  /** Boblen gjelder et bilde som bør tas på nytt: «Behold bildet» vises. */
  canKeep?: boolean
  shots: CameraShot[]
  errorMessage?: string
  /**
   * `auto` åpner telefonens kamera. `simulated` (demo) viser et tegnet rom,
   * og `fallback` (demo) viser reserven uten kamera. I demo brukes det
   * tegnede rommet også når `auto` ikke får noe kamera.
   */
  mode?: 'auto' | 'simulated' | 'fallback'
  demo?: boolean
  /** Kameraet kan også ta et kort videoopptak (SIGN-1893). */
  videoEnabled?: boolean
  /**
   * Så langt kan et opptak være, i sekunder (SIGN-1860). Lastes videoen opp
   * i biter mens brukeren filmer, er grensen romslig; ellers gjelder den
   * korte grensen én opplasting gjennom API-et tåler.
   */
  videoMaxSeconds?: number
  /** Det kameraet åpner i. Data fra appen, aldri et valg her. */
  initialCapture?: CameraCaptureMode
  /**
   * Lydsporet til opptaket: en kopi av en mikrofon appen alt har åpen, eller
   * en egen (`openRecordingMicrophone`). `null` gir opptak uten lyd.
   */
  recordingAudio?: () => Promise<MediaStreamTrack | null>
  /**
   * En stemme sier det boblen spør om (Sign, SIGN-1860 punkt 44). Da har
   * kameraet en knapp for å slå lyden av, samme lyd av/på som i samtalen.
   */
  voice?: boolean
  voiceMuted?: boolean
  /** Filtypene galleriet (og reserven uten kamera) tar, som `accept` på en filvelger. */
  accept?: string
  /** Galleriet tar flere filer om gangen. */
  multiple?: boolean
}>(), {
  locale: null,
  speaker: '',
  message: '',
  canKeep: false,
  errorMessage: '',
  mode: 'auto',
  demo: false,
  videoEnabled: false,
  videoMaxSeconds: VIDEO_MAX_SECONDS,
  initialCapture: 'photo',
  recordingAudio: undefined,
  voice: false,
  voiceMuted: false,
  accept: DEFAULT_GALLERY_ACCEPT,
  multiple: true,
})

const emit = defineEmits<{
  capture: [capture: CameraCapture]
  gallery: [files: File[]]
  keep: []
  remove: [shotId: string]
  done: []
  availability: [availability: CameraAvailability]
  /** Brukeren byttet mellom bilde og video (eller kameraet åpnet i en av dem). */
  captureMode: [mode: CameraCaptureMode]
  /** Opptaket startet (`true`) eller ble stoppet (`false`). */
  recording: [active: boolean]
  video: [video: CameraVideo]
  /** Opptaket ble for kort til å brukes. */
  videoDiscarded: []
  /** Opptaket stoppet av seg selv fordi det nådde lengdegrensen. */
  videoLimitReached: []
  /** Opptaket har startet (SIGN-1860): filnavnet er kjent, og stykkene kommer. */
  videoStarted: [recording: { fileName: string }]
  /** Et stykke av opptaket som pågår. */
  videoChunk: [chunk: Blob]
  /** Brukeren valgte et verktøy ved det siste bildet. */
  edit: [shotId: string, tool: CameraEditTool]
  /** Brukeren slo stemmen av eller på. */
  toggleVoice: []
}>()

const texts = computed(() => cameraTexts(props.locale).camera)


const rootEl = ref<HTMLElement | null>(null)
const videoEl = ref<HTMLVideoElement | null>(null)
const shutterEl = ref<HTMLButtonElement | null>(null)
const nativeInput = ref<HTMLInputElement | null>(null)
const galleryInput = ref<HTMLInputElement | null>(null)

const isReady = ref(false)
const isFallback = ref(false)
const isCapturing = ref(false)
const canFlip = ref(false)
const showFlash = ref(false)
const selectedShotId = ref('')
const captureMode = ref<CameraCaptureMode>('photo')
const isRecording = ref(false)
const recordingMs = ref(0)
// Nettleseren kan ta opp (og har ikke avvist et forsøk).
const recorderAvailable = ref(canRecordVideo())

// Videovalget finnes bare med et kamera i siden som kan tas opp.
const canVideo = computed(() => props.videoEnabled && recorderAvailable.value && isReady.value && !isFallback.value)
const photoCount = computed(() => props.shots.filter((shot) => shot.kind !== 'video').length)
const hasVideoShot = computed(() => props.shots.some((shot) => shot.kind === 'video'))
// Klar til film (SIGN-1860, lab 7 vedtak B): kameraet åpnet i video og
// ingenting er tatt ennå. Film er hovedveien — ett trykk starter — og de
// andre veiene (ta bilder, last opp, senere) står som små valg under.
// Gjelder bare når kameraet ÅPNET i video: bytter kunden selv til video
// fra bilde, har hen alt valgt, og modusvelgeren står.
const openedInVideo = props.initialCapture === 'video'
const readyToFilm = computed(() =>
  openedInVideo
  && captureMode.value === 'video'
  && canVideo.value
  && !isRecording.value
  && props.shots.length === 0,
)
// Det siste bildet kunden kan tegne på (SIGN-1860, lab 7): det ligger rett
// over utløseren med verktøyene ved siden av. Kameraet står åpent — neste
// trykk på utløseren tar neste bilde, uten noe ekstra trykk.
const lastEditableShot = computed(() =>
  captureMode.value === 'photo' && !isRecording.value
    ? [...props.shots].reverse().find((shot) => shot.kind === 'photo' && shot.editable && shot.previewUrl) ?? null
    : null,
)
// Tydelig at bildet er tatt (SIGN-1860 punkt 20): det nye bildet spretter
// inn i raden, og telefonen gir et lite dunk der den kan.
const newShotId = ref('')
let newShotTimer = 0

watch(() => props.shots.length, (count, before) => {
  if (count <= before) return

  newShotId.value = props.shots[count - 1]?.id ?? ''
  window.clearTimeout(newShotTimer)
  newShotTimer = window.setTimeout(() => {
    newShotId.value = ''
  }, 700)

  try {
    navigator.vibrate?.(15)
  } catch {
    // Ingen vibrasjon på denne telefonen.
  }
})
const recordingClock = computed(() => formatRecordingTime(recordingMs.value))
const recordingLimit = computed(() => formatRecordingTime(props.videoMaxSeconds * 1000))

let stream: MediaStream | null = null
let simulated: SimulatedCamera | null = null
let facing: CameraFacing = 'environment'
let disposed = false
let captureCount = 0
let flashTimer = 0
// Bildet som tas akkurat nå. «Ferdig» venter på det, så et bilde tatt rett
// før kameraet lukkes aldri går tapt.
let captureInFlight: Promise<void> = Promise.resolve()
// Opptaket som pågår, og det som gjøres ferdig etter «stopp». «Ferdig»
// venter på det, så et opptak aldri går tapt når kameraet lukkes.
let recording: VideoRecording | null = null
let sampler: VideoStillSampler | null = null
let recordingInFlight: Promise<void> = Promise.resolve()
let recordingStarting = false
let recordingTimer = 0
let lastSampleMs = 0
let videoCount = 0
// Rett etter at et opptak er stoppet, tar utløseren en kort pause. Et
// opptak som stopper av seg selv ved grensen, eller et dobbelttrykk, skal
// aldri starte et nytt opptak kunden ikke ba om.
const SHUTTER_PAUSE_AFTER_RECORDING_MS = 1200
const shutterPaused = ref(false)
let shutterPauseTimer = 0

const pauseShutter = () => {
  shutterPaused.value = true
  window.clearTimeout(shutterPauseTimer)
  shutterPauseTimer = window.setTimeout(() => {
    shutterPaused.value = false
  }, SHUTTER_PAUSE_AFTER_RECORDING_MS)
}

const releaseCamera = () => {
  simulated?.stop()
  simulated = null
  stopCameraStream(stream)
  stream = null
  isReady.value = false
}

const useFallback = (reason: CameraUnavailableReason | null) => {
  isFallback.value = true
  emit('availability', { available: false, reason, simulated: false })
}

const attachStream = async (next: MediaStream, isSimulated: boolean) => {
  stream = next
  isFallback.value = false

  const video = videoEl.value

  if (video) {
    video.srcObject = next

    // Avspillingen kan avvises (strømsparing); bildet tas uansett fra strømmen.
    try {
      await video.play()
    } catch {
      // Søkeren står stille til nettleseren slipper den til.
    }
  }

  isReady.value = true
  canFlip.value = !isSimulated && await hasSeveralCameras()
  emit('availability', { available: true, reason: null, simulated: isSimulated })
}

const startSimulated = async (): Promise<boolean> => {
  simulated = createSimulatedCamera()

  if (!simulated) {
    return false
  }

  await attachStream(simulated.stream, true)

  return true
}

const startCamera = async () => {
  if (props.mode === 'fallback') {
    useFallback(null)
    return
  }

  if (props.mode === 'simulated' && await startSimulated()) {
    return
  }

  const result = await openCameraStream(facing)

  // Kameraflaten ble lukket mens nettleseren spurte om tillatelse.
  if (disposed) {
    stopCameraStream(result.stream)
    return
  }

  if (result.stream) {
    await attachStream(result.stream, false)
    return
  }

  if (props.demo && await startSimulated()) {
    return
  }

  useFallback(result.reason)
}

const flipCamera = async () => {
  if (isRecording.value || recordingStarting) return

  facing = facing === 'environment' ? 'user' : 'environment'
  releaseCamera()
  await startCamera()
}

const flash = () => {
  showFlash.value = true
  window.clearTimeout(flashTimer)
  flashTimer = window.setTimeout(() => {
    showFlash.value = false
  }, 220)
}

const captureFrame = async (video: HTMLVideoElement) => {
  const capturedAt = performance.now()

  try {
    captureCount += 1
    const photo = await captureVideoFrame(video, `camera-${Date.now()}-${captureCount}.jpg`)

    if (photo) {
      flash()
      emit('capture', {
        file: photo.file,
        quality: photo.quality,
        capturedAt,
        checkedAt: performance.now(),
        source: 'camera',
      })
    }
  } finally {
    isCapturing.value = false
  }
}

const shoot = () => {
  const video = videoEl.value

  if (!video || !isReady.value || isCapturing.value) {
    return
  }

  isCapturing.value = true
  selectedShotId.value = ''
  // Et bilde som ikke lot seg ta, skal aldri holde kameraet åpent.
  captureInFlight = captureFrame(video).catch(() => {})
}

const setCaptureMode = (mode: CameraCaptureMode) => {
  if (isRecording.value || recordingStarting || captureMode.value === mode) return
  if (mode === 'video' && !canVideo.value) return

  captureMode.value = mode
  selectedShotId.value = ''
  emit('captureMode', mode)
}

// Stopper opptaket og gir videoen og stillbildene videre. Samtalen får
// vite at opptaket er over med en gang; filen og bildene kommer når
// opptakeren er ferdig.
const stopRecording = (): Promise<void> => {
  const current = recording
  const currentSampler = sampler

  if (!isRecording.value || !current || !currentSampler) {
    return recordingInFlight
  }

  window.clearInterval(recordingTimer)
  recording = null
  sampler = null
  isRecording.value = false
  pauseShutter()
  emit('recording', false)

  recordingInFlight = (async () => {
    const [recorded, stills] = await Promise.all([current.stop(), currentSampler.finish()])

    if (disposed) return

    if (recorded) {
      emit('video', { ...recorded, stills, stoppedAt: performance.now() })
    } else {
      emit('videoDiscarded')
    }
  })().catch(() => {})

  return recordingInFlight
}

const startRecording = async () => {
  const video = videoEl.value

  if (!video || !stream || !canVideo.value || isRecording.value || recordingStarting) {
    return
  }

  recordingStarting = true
  selectedShotId.value = ''

  try {
    const audioTrack = props.recordingAudio ? await props.recordingAudio().catch(() => null) : null

    // Kameraet ble lukket eller snudd mens mikrofonen ble hentet.
    if (disposed || !stream) {
      audioTrack?.stop()
      return
    }

    videoCount += 1
    const name = `video-${Date.now()}-${videoCount}`
    const started = startVideoRecording({ stream, audioTrack, name, onChunk: (chunk) => emit('videoChunk', chunk) })

    // Nettleseren avviste opptaket: videovalget forsvinner, uten feilmelding.
    if (!started) {
      recorderAvailable.value = false
      captureMode.value = 'photo'
      emit('captureMode', 'photo')
      return
    }

    recording = started
    sampler = createVideoStillSampler({ name: (index) => videoStillName(name, index) })
    lastSampleMs = -VIDEO_STILL_SAMPLE_INTERVAL_MS
    recordingMs.value = 0
    isRecording.value = true
    emit('recording', true)
    emit('videoStarted', { fileName: started.fileName })

    recordingTimer = window.setInterval(() => {
      const elapsed = started.elapsedMs()
      recordingMs.value = elapsed

      if (elapsed - lastSampleMs >= VIDEO_STILL_SAMPLE_INTERVAL_MS) {
        lastSampleMs = elapsed
        void sampler?.sample(video, elapsed)
      }

      // Opptaket er kort: det stopper av seg selv, og kunden får vite det.
      if (elapsed >= props.videoMaxSeconds * 1000) {
        void stopRecording()
        emit('videoLimitReached')
      }
    }, 250)
  } finally {
    recordingStarting = false
  }
}

// Utløseren: tar et bilde, eller starter og stopper opptaket.
const pressShutter = () => {
  if (captureMode.value === 'photo') {
    shoot()
    return
  }

  if (isRecording.value) {
    void stopRecording()
  } else if (!shutterPaused.value) {
    void startRecording()
  }
}

// «Ferdig», «Ikke nå», lukkeknappen og Escape. Et opptak som pågår,
// stoppes og tas med.
const finish = async () => {
  await stopRecording()
  await captureInFlight
  emit('done')
}

const openNativeCamera = () => nativeInput.value?.click()
const openGallery = () => galleryInput.value?.click()

const takeFiles = (event: Event): File[] => {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = ''

  return files
}

// Reserven: telefonens eget kamera gir én fil per bilde. Sjekken på
// telefonen gjelder like fullt.
const onNativeFiles = async (event: Event) => {
  const capturedAt = performance.now()

  for (const file of takeFiles(event)) {
    const quality = await analyzePhotoFile(file)

    emit('capture', { file, quality, capturedAt, checkedAt: performance.now(), source: 'native' })
  }
}

const onGalleryFiles = (event: Event) => {
  const files = takeFiles(event)

  if (files.length) {
    emit('gallery', files)
  }
}

// Et trykk på et bilde i raden velger det; trykket etter fjerner det. To
// steg, så ingen mister et bilde ved et uhell.
const pressShot = (shot: CameraShot) => {
  if (selectedShotId.value === shot.id) {
    selectedShotId.value = ''
    emit('remove', shot.id)
    return
  }

  selectedShotId.value = shot.id
}

const statusLabel = (status: CameraShotStatus): string =>
  status === 'neutral' ? '' : texts.value.status[status]

const shotLabel = (shot: CameraShot, index: number): string => {
  if (shot.kind === 'video') {
    return selectedShotId.value === shot.id
      ? texts.value.video.remove
      : fillCameraText(texts.value.video.shot, { status: statusLabel(shot.status) }).trim()
  }

  // Bildene nummereres for seg, uten videoen.
  const n = props.shots.slice(0, index + 1).filter((entry) => entry.kind !== 'video').length

  return selectedShotId.value === shot.id
    ? fillCameraText(texts.value.removeShot, { n })
    : fillCameraText(texts.value.shot, { n, status: statusLabel(shot.status) }).trim()
}

const countLabel = computed(() => {
  if (!props.shots.length) return texts.value.empty
  if (!hasVideoShot.value) return pluralCameraText(texts.value.count, photoCount.value, props.locale)

  return photoCount.value
    ? pluralCameraText(texts.value.video.countWithPhotos, photoCount.value, props.locale)
    : texts.value.video.count
})

// Tastaturet i kameraet: Escape lukker (som «Ferdig»), og fokus holdes
// inne i flaten så lenge den er åpen.
const onKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape') {
    event.stopPropagation()
    void finish()
    return
  }

  if (event.key !== 'Tab' || !rootEl.value) {
    return
  }

  // Kameraet holder fokus selv. Er det åpnet fra en dialog (SIGN-2195), skal
  // ikke dialogens fokusfelle ta Tab og flytte fokus til dialogen bak.
  event.stopPropagation()

  const focusable = Array.from(
    rootEl.value.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input:not([type="file"])'),
  )

  if (!focusable.length) {
    return
  }

  const first = focusable[0]
  const last = focusable[focusable.length - 1]
  const active = document.activeElement

  if (event.shiftKey && active === first) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && active === last) {
    event.preventDefault()
    first.focus()
  }
}

onMounted(async () => {
  rootEl.value?.addEventListener('keydown', onKeydown)
  await startCamera()

  // Kameraet åpner i det dataene sier — video bare når det kan tas opp.
  if (props.initialCapture === 'video' && canVideo.value) {
    captureMode.value = 'video'
  }

  emit('captureMode', captureMode.value)
  await nextTick()
  ;(shutterEl.value ?? rootEl.value?.querySelector<HTMLElement>('button'))?.focus()
})

onBeforeUnmount(() => {
  rootEl.value?.removeEventListener('keydown', onKeydown)
  disposed = true
  window.clearTimeout(flashTimer)
  window.clearTimeout(shutterPauseTimer)
  window.clearTimeout(newShotTimer)
  window.clearInterval(recordingTimer)
  recording?.cancel()
  recording = null
  releaseCamera()
})
</script>

<template>
  <Teleport to="body">
    <section
      ref="rootEl"
      aria-modal="true"
      class="nk-camera"
      :class="{ 'nk-camera--fallback': isFallback }"
      data-testid="nk-camera"
      :aria-label="texts.title"
      role="dialog"
    >
      <header class="nk-camera__top">
        <div class="nk-camera__top-start">
          <button
            class="nk-camera__chip nk-camera__chip--icon"
            :aria-label="texts.close"
            data-testid="nk-camera-close"
            type="button"
            @click="finish"
          >
            <v-icon aria-hidden="true" icon="mdi-close" size="20" />
          </button>
          <!-- Lyd av/på for stemmen som sier det boblen spør om. -->
          <button
            v-if="voice"
            class="nk-camera__chip nk-camera__chip--icon"
            :aria-label="voiceMuted ? texts.voice.unmute : texts.voice.mute"
            :aria-pressed="voiceMuted"
            data-testid="nk-camera-voice"
            type="button"
            @click="emit('toggleVoice')"
          >
            <v-icon aria-hidden="true" :icon="voiceMuted ? 'mdi-volume-off' : 'mdi-volume-high'" size="20" />
          </button>
        </div>
        <!-- Tidtelleren står der «Ferdig» ellers står, så lenge opptaket går. -->
        <span
          v-if="isRecording"
          class="nk-camera__timer"
          data-testid="nk-camera-timer"
          role="timer"
          :aria-label="fillCameraText(texts.video.timer, { elapsed: recordingClock, max: recordingLimit })"
        >
          <span aria-hidden="true" class="nk-camera__timer-dot" />
          <span aria-hidden="true">{{ recordingClock }} / {{ recordingLimit }}</span>
        </span>
        <!-- «Ikke nå» før første bilde, «Ferdig» når det finnes minst ett. -->
        <button
          v-else-if="shots.length"
          class="nk-camera__done"
          data-testid="nk-camera-done"
          type="button"
          @click="finish"
        >
          {{ texts.done }}
        </button>
        <!-- Klar til film: kameraet sier at det ikke tar opp ennå. «Senere»
             står blant de små valgene nederst. -->
        <span v-else-if="readyToFilm" class="nk-camera__chip" data-testid="nk-camera-not-recording">
          {{ texts.video.notRecordingYet }}
        </span>
        <button
          v-else
          class="nk-camera__chip"
          data-testid="nk-camera-not-now"
          type="button"
          @click="finish"
        >
          {{ texts.notNow }}
        </button>
      </header>

      <div class="nk-camera__viewfinder">
        <video
          v-show="!isFallback"
          ref="videoEl"
          :aria-label="texts.viewfinder"
          autoplay
          muted
          playsinline
        />
        <!-- Det appen sier over bildet: Signs samtale, eller det man tar bilde
             av og telefonens beskjed om et bilde som bør tas på nytt. Området
             som leses opp, står alltid; boblen kommer når det er noe å si,
             så skjermleseren leser også den første beskjeden. -->
        <div aria-live="polite" class="nk-camera__live">
          <div v-if="message || canKeep" class="nk-camera__bubble" data-testid="nk-camera-message">
            <strong v-if="speaker">{{ speaker }}</strong>
            <p v-if="message">{{ message }}</p>
            <button
              v-if="canKeep"
              class="nk-camera__keep"
              data-testid="nk-camera-keep"
              type="button"
              @click="emit('keep')"
            >
              {{ texts.keep }}
            </button>
          </div>
        </div>
        <span v-if="showFlash" aria-hidden="true" class="nk-camera__flash" />
      </div>

      <!-- Alt under ligger oppå søkeren (SIGN-1860 punkt 12): bildet fyller
           skjermen, og kontrollene står på en mørk toning nederst. -->
      <div class="nk-camera__bottom">
      <p v-if="errorMessage" class="nk-camera__error" role="alert">{{ errorMessage }}</p>

      <!-- Uten kamera i siden: vanlig filvalg, som i bildesteget. Det står
           over raden med bildene, så raden aldri dekker valgene (SIGN-2195). -->
      <div v-if="isFallback" class="nk-camera__fallback" data-testid="nk-camera-fallback">
        <button class="nk-camera__fallback-action nk-camera__fallback-action--primary" type="button" @click="openNativeCamera">
          <v-icon aria-hidden="true" icon="mdi-camera-outline" size="20" />
          <span>{{ texts.takePhotos }}</span>
        </button>
        <button class="nk-camera__fallback-action" type="button" @click="openGallery">
          <v-icon aria-hidden="true" icon="mdi-image-multiple-outline" size="20" />
          <span>{{ texts.chooseFiles }}</span>
        </button>
      </div>

      <div class="nk-camera__strip">
        <ul v-if="shots.length" class="nk-camera__shots" :aria-label="texts.shotsLabel">
          <li v-for="(shot, index) in shots" :key="shot.id">
            <button
              class="nk-camera__shot"
              :class="[
                `nk-camera__shot--${shot.status}`,
                {
                  'nk-camera__shot--selected': selectedShotId === shot.id,
                  // Bildet verktøyene under gjelder, og bildet som nettopp kom.
                  'nk-camera__shot--latest': lastEditableShot?.id === shot.id,
                  'nk-camera__shot--new': newShotId === shot.id,
                },
              ]"
              :aria-label="shotLabel(shot, index)"
              :data-kind="shot.kind"
              :data-status="shot.status"
              data-testid="nk-camera-shot"
              type="button"
              @click="pressShot(shot)"
            >
              <img v-if="shot.previewUrl" alt="" :src="shot.previewUrl" />
              <v-icon v-else-if="shot.kind === 'video'" aria-hidden="true" icon="mdi-video-outline" size="22" />
              <v-icon v-else aria-hidden="true" icon="mdi-file-document-outline" size="22" />
              <!-- Videoen ser ut som et bilde i raden; merket øverst sier hva den er. -->
              <span v-if="shot.kind === 'video' && shot.previewUrl" aria-hidden="true" class="nk-camera__shot-kind">
                <v-icon icon="mdi-video-outline" size="12" />
              </span>
              <span v-if="selectedShotId === shot.id" aria-hidden="true" class="nk-camera__shot-remove">
                <v-icon icon="mdi-close" size="20" />
              </span>
              <span
                v-else-if="shot.status !== 'neutral'"
                aria-hidden="true"
                class="nk-camera__badge"
                :class="`nk-camera__badge--${shot.status}`"
              >
                <v-icon v-if="shot.status === 'ok' || shot.status === 'uploaded' || shot.status === 'good'" icon="mdi-check" size="13" />
                <v-icon v-else-if="shot.status === 'retake'" icon="mdi-refresh" size="13" />
              </span>
            </button>
          </li>
        </ul>
        <span class="nk-camera__count" data-testid="nk-camera-count">{{ countLabel }}</span>
      </div>

      <!-- Verktøyene for det siste bildet (det med ramme i raden over):
           tegn, pil, tekst eller sladd rett på det. Utløseren under tar
           neste bilde som før. -->
      <div
        v-if="lastEditableShot"
        class="nk-camera__edit"
        data-testid="nk-camera-edit"
        role="group"
        :aria-label="texts.edit.label"
      >
        <button
          v-for="tool in EDIT_TOOLS"
          :key="tool.id"
          class="nk-camera__edit-tool"
          :class="{ 'nk-camera__edit-tool--main': tool.id === 'pen' }"
          :data-testid="`nk-camera-edit-${tool.id}`"
          type="button"
          @click="emit('edit', lastEditableShot.id, tool.id)"
        >
          <v-icon aria-hidden="true" :icon="tool.icon" size="20" />
          <span>{{ texts.edit[tool.id] }}</span>
        </button>
      </div>

      <!-- Bilde eller video. Skjult mens opptaket går, og borte når
           nettleseren ikke kan ta opp. -->
      <div
        v-if="canVideo && !isRecording && !readyToFilm"
        class="nk-camera__modes"
        data-testid="nk-camera-modes"
        role="group"
        :aria-label="texts.video.modeLabel"
      >
        <button
          class="nk-camera__mode"
          :class="{ 'nk-camera__mode--active': captureMode === 'photo' }"
          :aria-pressed="captureMode === 'photo'"
          data-testid="nk-camera-mode-photo"
          type="button"
          @click="setCaptureMode('photo')"
        >
          {{ texts.video.modePhoto }}
        </button>
        <button
          class="nk-camera__mode"
          :class="{ 'nk-camera__mode--active': captureMode === 'video' }"
          :aria-pressed="captureMode === 'video'"
          data-testid="nk-camera-mode-video"
          type="button"
          @click="setCaptureMode('video')"
        >
          {{ texts.video.modeVideo }}
        </button>
      </div>

      <p v-if="readyToFilm" class="nk-camera__start-hint" data-testid="nk-camera-start-hint">
        {{ texts.video.tapToStart }}
      </p>

      <footer v-if="!isFallback" class="nk-camera__controls">
        <button
          v-if="!isRecording && !readyToFilm"
          class="nk-camera__side"
          data-testid="nk-camera-gallery"
          type="button"
          @click="openGallery"
        >
          <v-icon aria-hidden="true" icon="mdi-image-multiple-outline" size="22" />
          <span>{{ texts.gallery }}</span>
        </button>
        <span v-else aria-hidden="true" class="nk-camera__side nk-camera__side--empty" />
        <button
          ref="shutterEl"
          class="nk-camera__shutter"
          :class="{
            'nk-camera__shutter--video': captureMode === 'video',
            'nk-camera__shutter--recording': isRecording,
          }"
          :aria-label="captureMode === 'photo'
            ? texts.shutter
            : (isRecording ? texts.video.stop : texts.video.record)"
          :data-mode="captureMode"
          data-testid="nk-camera-shutter"
          :disabled="!isReady || isCapturing || (shutterPaused && captureMode === 'video')"
          type="button"
          @click="pressShutter"
        >
          <span aria-hidden="true" />
        </button>
        <button v-if="canFlip && !isRecording" class="nk-camera__side" type="button" @click="flipCamera">
          <v-icon aria-hidden="true" icon="mdi-camera-flip-outline" size="22" />
          <span>{{ texts.flip }}</span>
        </button>
        <span v-else aria-hidden="true" class="nk-camera__side nk-camera__side--empty" />
      </footer>

      <!-- De andre veiene, små: film er hovedveien. -->
      <div
        v-if="readyToFilm"
        class="nk-camera__others"
        data-testid="nk-camera-others"
        role="group"
        :aria-label="texts.video.othersLabel"
      >
        <button class="nk-camera__other" data-testid="nk-camera-take-photos" type="button" @click="setCaptureMode('photo')">
          {{ texts.video.takePhotos }}
        </button>
        <button class="nk-camera__other" data-testid="nk-camera-upload" type="button" @click="openGallery">
          {{ texts.video.upload }}
        </button>
        <button class="nk-camera__other" data-testid="nk-camera-later" type="button" @click="finish">
          {{ texts.video.later }}
        </button>
      </div>

      </div>

      <!-- Telefonens eget kamera (reserven) og galleriet. HEIC/HEIF nevnes
           eksplisitt (SIGN-1031). Galleriet tar det appen sier (`accept`),
           ellers også planskisser og andre dokumenter. -->
      <input
        ref="nativeInput"
        :aria-label="texts.takePhotos"
        accept="image/*,.heic,.heif"
        capture="environment"
        class="d-none"
        data-testid="nk-camera-native-input"
        type="file"
        @change="onNativeFiles"
      />
      <input
        ref="galleryInput"
        :aria-label="texts.chooseFiles"
        :accept="accept"
        class="d-none"
        data-testid="nk-camera-gallery-input"
        :multiple="multiple"
        type="file"
        @change="onGalleryFiles"
      />
    </section>
  </Teleport>
</template>
