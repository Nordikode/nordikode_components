<script setup lang="ts">
// Det ferdige kameraet (SIGN-2195): kameraet og bilderedigereren fra Signs
// kundeinntak, satt sammen for alle andre steder man tar bilder — «likt som
// Snapchat», og likt overalt. Kameraet står åpent i fullskjerm, telefonen
// sjekker skarphet og lys på hvert bilde og merker det i raden (hake = ser
// bra ut, pil = bør tas på nytt, med beskjed i boblen og «Behold bildet»),
// og verktøyene ved det siste bildet åpner redigereren rett i verktøyet.
//
// Komponenten laster ikke opp noe. Når brukeren er ferdig («Ferdig», «Ikke
// nå», lukk eller Escape), får appen filene i den rekkefølgen de ble tatt,
// og laster dem opp slik den alltid har gjort. Et bilde telefonen var usikker
// på, følger med likevel: brukeren mister aldri et bilde (som i Sign).
// Sammen med filene får appen hva brukeren gjorde med hvert bilde
// (`PhotoCaptureItem`): `edited` når det er tegnet, skrevet, sladdet eller
// beskåret i redigereren — Proofs bildeside (SIGN-2205) viser og filtrerer
// bildene som er merket eller redigert.
//
// Et bilde brukeren har tegnet på, erstatter bildet i raden — det er det
// tegnede bildet som brukes. (Signs kundeinntak legger det tegnede bildet ved
// siden av originalen, fordi originalen alt er sendt til bedriften.)
import { computed, onBeforeUnmount, ref } from 'vue'
import NkCamera from './NkCamera.vue'
import NkPhotoEditor from './NkPhotoEditor.vue'
import { cameraTexts, fillCameraText } from './cameraTexts'
import { needsDeviceRetake, type PhotoQuality } from './photoQuality'
import type { CameraCapture, CameraEditTool, CameraShot, CameraShotStatus, CameraVideo, PhotoCaptureItem, PhotoEditorLabel, PhotoEditorResult } from './types'
import { formatRecordingTime, VIDEO_MAX_SECONDS } from './videoRecorder'

const props = withDefaults(defineProps<{
  /** Språket tekstene vises på. */
  locale?: string | null
  /** Den lille overskriften i boblen: hva bildet hører til (for eksempel skjemaets navn). Tom = ingen overskrift. */
  title?: string
  /** Boblens tekst: det man tar bilde av (for eksempel sjekkpunktet). Tom = ingen boble før telefonen har noe å si. */
  message?: string
  /** Kameraet kan også ta et kort videoopptak (SIGN-1893). */
  video?: boolean
  /** Så langt kan et opptak være, i sekunder. */
  videoMaxSeconds?: number
  /** Filtypene galleriet tar, som `accept` på en filvelger. */
  accept?: string
  /** Flere bilder (standard). `false`: ett bilde — et nytt bilde erstatter det som er tatt. */
  multiple?: boolean
  /** Merkelappene i redigereren; uten dem standardsettet fra språkfilene. */
  labels?: PhotoEditorLabel[]
  /** `simulated` (Storybook, demo) viser et tegnet rom; `fallback` viser filvalget uten kamera. */
  mode?: 'auto' | 'simulated' | 'fallback'
}>(), {
  locale: null,
  title: '',
  message: '',
  video: false,
  videoMaxSeconds: VIDEO_MAX_SECONDS,
  accept: 'image/*,.heic,.heif',
  multiple: true,
  labels: undefined,
  mode: 'auto',
})

const emit = defineEmits<{
  /**
   * Brukeren er ferdig: filene i den rekkefølgen de ble tatt (tom når
   * ingenting ble tatt), og de samme filene i samme rekkefølge med det
   * brukeren gjorde med dem. En app som bare trenger filene, lytter som før.
   */
  done: [files: File[], items: PhotoCaptureItem[]]
}>()

interface Shot {
  id: string
  file: File
  previewUrl: string | null
  kind: CameraShot['kind']
  /** Telefonens sjekk av et bilde tatt med kameraet; `null` for filer fra galleriet og video. */
  quality: PhotoQuality | null
  /** Brukeren valgte å beholde et bilde telefonen var usikker på (eller tegnet på det). */
  kept: boolean
  /** Brukeren tegnet, skrev, sladdet eller beskar bildet i redigereren: `file` er det redigerte bildet. */
  edited: boolean
}

const texts = computed(() => cameraTexts(props.locale).camera)

const shots = ref<Shot[]>([])
const editing = ref<{ shotId: string; image: File; tool: CameraEditTool } | null>(null)
/** En kort beskjed fra kameraet (opptaket ble for kort, eller stoppet ved grensen). */
const notice = ref('')
let shotCount = 0
let finished = false

/** Bilder nettleseren ikke kan vise (HEIC) og dokumenter får et ikon i raden. */
const isPhotoFile = (file: File): boolean => file.type.startsWith('image/') || /\.(heic|heif)$/i.test(file.name)
const isShowable = (file: File): boolean => isPhotoFile(file) && !/hei[cf]/i.test(`${file.type} ${file.name}`)

const statusOf = (shot: Shot): CameraShotStatus => {
  if (shot.kind !== 'photo' || shot.quality === null) return 'neutral'

  return needsDeviceRetake(shot.quality) && !shot.kept ? 'retake' : 'good'
}

const shotViews = computed<CameraShot[]>(() =>
  shots.value.map((shot) => ({
    id: shot.id,
    previewUrl: shot.previewUrl,
    kind: shot.kind,
    status: statusOf(shot),
    editable: shot.kind === 'photo' && shot.previewUrl !== null,
  })),
)

/** Bildet boblen snakker om: det siste som bør tas på nytt. Neste bilde erstatter det. */
const retakeShot = computed(() => [...shots.value].reverse().find((shot) => statusOf(shot) === 'retake') ?? null)

const bubble = computed(() => {
  const retake = retakeShot.value

  if (retake?.quality && retake.quality.verdict !== 'ok') return texts.value.device[retake.quality.verdict]

  return notice.value || props.message
})

const release = (shot: Shot) => {
  if (shot.previewUrl) URL.revokeObjectURL(shot.previewUrl)
}

const addShot = (file: File, kind: Shot['kind'], quality: PhotoQuality | null, previewUrl: string | null = null): Shot => {
  shotCount += 1
  const shot: Shot = {
    id: `shot-${shotCount}`,
    file,
    previewUrl: previewUrl ?? (kind === 'photo' && isShowable(file) ? URL.createObjectURL(file) : null),
    kind,
    quality,
    kept: false,
    edited: false,
  }

  // Ett bilde: det nye erstatter det som er tatt.
  if (!props.multiple) {
    shots.value.forEach(release)
    shots.value = []
  }

  shots.value = [...shots.value, shot]

  return shot
}

const removeShot = (shotId: string) => {
  const shot = shots.value.find((entry) => entry.id === shotId)

  if (!shot) return

  release(shot)
  shots.value = shots.value.filter((entry) => entry.id !== shotId)
}

const onCapture = (capture: CameraCapture) => {
  notice.value = ''
  const replaced = retakeShot.value

  addShot(capture.file, 'photo', capture.quality)

  if (replaced) removeShot(replaced.id)
}

const onGallery = (files: File[]) => {
  notice.value = ''
  files.forEach((file) => addShot(file, isPhotoFile(file) ? 'photo' : 'document', null))
}

const onVideo = (video: CameraVideo) => {
  notice.value = ''
  // Videoen vises med det første stillbildet fra opptaket; stillbildene selv brukes ikke her.
  const [still] = video.stills
  addShot(video.file, 'video', null, still ? URL.createObjectURL(still.file) : null)
}

const onVideoDiscarded = () => {
  notice.value = texts.value.video.tooShort
}

const onVideoLimitReached = () => {
  notice.value = fillCameraText(texts.value.video.limitReached, { limit: formatRecordingTime(props.videoMaxSeconds * 1000) })
}

const onKeep = () => {
  const shot = retakeShot.value

  if (shot) shots.value = shots.value.map((entry) => (entry.id === shot.id ? { ...entry, kept: true } : entry))
}

const onEdit = (shotId: string, tool: CameraEditTool) => {
  const shot = shots.value.find((entry) => entry.id === shotId)

  if (shot?.kind === 'photo') editing.value = { shotId, image: shot.file, tool }
}

const closeEditor = () => {
  editing.value = null
}

/** Det tegnede bildet erstatter bildet i raden; et bilde man har tegnet på, vil man ha. */
const applyEdit = (result: PhotoEditorResult) => {
  const current = editing.value
  editing.value = null

  if (!current || !result.edited) return

  const file = result.file instanceof File ? result.file : new File([result.file], `photo-${Date.now()}.jpg`, { type: result.file.type || 'image/jpeg' })

  shots.value = shots.value.map((shot) => {
    if (shot.id !== current.shotId) return shot

    release(shot)

    return { ...shot, file, previewUrl: URL.createObjectURL(file), kept: true, edited: true }
  })
}

const finish = () => {
  if (finished) return

  finished = true
  const items = shots.value.map((shot): PhotoCaptureItem => ({ file: shot.file, edited: shot.edited }))
  emit('done', items.map((item) => item.file), items)
}

onBeforeUnmount(() => {
  shots.value.forEach(release)
})
</script>

<template>
  <NkCamera
    :accept="accept"
    :can-keep="retakeShot !== null"
    :locale="locale"
    :message="bubble"
    :mode="mode"
    :multiple="multiple"
    :shots="shotViews"
    :speaker="title"
    :video-enabled="video"
    :video-max-seconds="videoMaxSeconds"
    @capture="onCapture"
    @done="finish"
    @edit="onEdit"
    @gallery="onGallery"
    @keep="onKeep"
    @remove="removeShot"
    @video="onVideo"
    @video-discarded="onVideoDiscarded"
    @video-limit-reached="onVideoLimitReached"
  />
  <NkPhotoEditor
    v-if="editing"
    :key="editing.shotId"
    :image="editing.image"
    :initial-tool="editing.tool"
    :labels="labels"
    :locale="locale"
    @skip="closeEditor"
    @use="applyEdit"
  />
</template>
