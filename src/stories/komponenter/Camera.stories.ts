import { onMounted, ref } from 'vue'
import type { Meta, StoryObj } from '@storybook/vue3-vite'
import NkCamera from '../../camera/NkCamera.vue'
import NkPhotoCapture from '../../camera/NkPhotoCapture.vue'
import NkPhotoEditor from '../../camera/NkPhotoEditor.vue'
import type { CameraShot, PhotoCaptureItem, PhotoEditorResult } from '../../camera/types'

// Kameraet og bilderedigereren (SIGN-2195) fra `@nordikode/components/camera`,
// flyttet hit fra kundeinntaket i Sign (SIGN-1892, SIGN-1893, SIGN-1959) så
// det er likt overalt der man tar bilde — «likt som Snapchat».
//
// - NkPhotoCapture er det ferdige kameraet med redigereren: appen åpner det og
//   får filene når brukeren er ferdig, og for hver fil om brukeren har tegnet
//   på den (`edited`). Det laster ikke opp noe selv.
// - NkCamera og NkPhotoEditor er delene, for en app som styrer kameraet selv
//   (Signs kundeinntak).
//
// Historiene bruker det tegnede rommet (`mode="simulated"`) i stedet for et
// ekte kamera, så de virker uten tillatelse. Eksempeldataene er oppdiktet.

const meta: Meta<typeof NkPhotoCapture> = {
  title: 'Komponenter/Kamera',
  component: NkPhotoCapture,
}

export default meta
type Story = StoryObj<typeof NkPhotoCapture>

/** Et bilde å vise i raden og redigere: et tegnet rom (illustrasjon, ikke grensesnitt). */
const drawRoom = (width = 900, height = 1200): HTMLCanvasElement => {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')

  if (context) {
    const wall = context.createLinearGradient(0, 0, width, height)
    wall.addColorStop(0, 'rgb(111, 127, 140)')
    wall.addColorStop(1, 'rgb(43, 58, 70)')
    context.fillStyle = wall
    context.fillRect(0, 0, width, height)
    context.fillStyle = 'rgba(246, 242, 234, 0.35)'
    context.fillRect(width * 0.12, height * 0.6, width * 0.34, height * 0.25)
    context.fillRect(width * 0.58, height * 0.15, width * 0.3, height * 0.7)
  }

  return canvas
}

const roomPreview = (): string => drawRoom(240, 320).toDataURL('image/jpeg', 0.8)

/** Kameraet med redigereren, slik Proof bruker det på et sjekkpunkt. */
export const FerdigKamera: Story = {
  name: 'Ferdig kamera (NkPhotoCapture)',
  render: () => ({
    components: { NkPhotoCapture },
    setup() {
      const open = ref(true)
      const files = ref<string[]>([])
      // Tegn på et bilde før «Ferdig», så står det «redigert» ved det.
      const done = (_files: File[], items: PhotoCaptureItem[]) => {
        files.value = items.map(({ file, edited }) => `${file.name} (${Math.round(file.size / 1024)} kB${edited ? ', redigert' : ''})`)
        open.value = false
      }

      return { open, files, done }
    },
    template: `
      <div style="padding: 24px">
        <v-btn prepend-icon="mdi-camera-outline" @click="open = true">Ta bilde</v-btn>
        <p v-if="files.length" style="margin-top: 16px">Appen fikk: {{ files.join(', ') }}</p>
        <NkPhotoCapture
          v-if="open"
          locale="no"
          message="Brannslukker kontrollert og merket"
          mode="simulated"
          title="Vernerunde"
          video
          @done="done"
        />
      </div>
    `,
  }),
}

/** Delen alene: raden med merker, boblen og verktøyene ved det siste bildet. */
export const Kameraet: Story = {
  name: 'Kameraet alene (NkCamera)',
  render: () => ({
    components: { NkCamera },
    setup() {
      const preview = roomPreview()
      const shots: CameraShot[] = [
        { id: 'a', previewUrl: preview, kind: 'photo', status: 'good', editable: true },
        { id: 'b', previewUrl: preview, kind: 'photo', status: 'checking', editable: true },
        { id: 'c', previewUrl: null, kind: 'document', status: 'neutral' },
        { id: 'd', previewUrl: preview, kind: 'photo', status: 'retake', editable: true },
      ]

      return { shots }
    },
    template: `
      <NkCamera
        can-keep
        locale="no"
        message="Dette bildet ble litt uskarpt. Kan du ta et nytt?"
        mode="simulated"
        :shots="shots"
        speaker="Vernerunde"
      />
    `,
  }),
}

/** Uten kamera i siden (avslått, ingen støtte): den samme flaten med vanlig filvalg. */
export const UtenKamera: Story = {
  name: 'Uten kamera',
  render: () => ({
    components: { NkPhotoCapture },
    template: `<NkPhotoCapture locale="no" message="Ta bilde av skiltet ved rømningsveien" mode="fallback" />`,
  }),
}

/** Redigereren alene, på et bilde. */
export const Redigereren: Story = {
  name: 'Bilderedigereren (NkPhotoEditor)',
  render: () => ({
    components: { NkPhotoEditor },
    setup() {
      const image = ref<Blob | null>(null)
      const result = ref('')

      onMounted(() => {
        drawRoom().toBlob((blob) => {
          image.value = blob
        }, 'image/jpeg', 0.9)
      })

      const use = (edited: PhotoEditorResult) => {
        result.value = edited.edited ? `Tegnet bilde (${Math.round(edited.file.size / 1024)} kB)` : 'Originalen, uendret'
        image.value = null
      }

      return { image, result, use }
    },
    template: `
      <div style="padding: 24px">
        <p v-if="result">Appen fikk: {{ result }}</p>
        <NkPhotoEditor v-if="image" :image="image" locale="no" @skip="image = null" @use="use" />
      </div>
    `,
  }),
}
