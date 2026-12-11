import { analyzePhotoSource, type PhotoQuality } from './photoQuality'

/**
 * Kameraet inne i siden (SIGN-1892, felles siden SIGN-2195). Telefonens eget kamera (filvalg med
 * `capture`) lukker seg etter hvert bilde; et kamera som skal stå åpent må
 * ligge i siden (`getUserMedia`), med én tillatelse i nettleseren slik som
 * for mikrofonen.
 *
 * Alt her er beste innsats: får vi ikke kameraet (avslått, opptatt, ingen
 * støtte), gis `null` med årsaken, og kameraflaten faller tilbake på
 * vanlig filvalg — uten feilmelding til kunden.
 */
export type CameraFacing = 'environment' | 'user'

export type CameraUnavailableReason = 'unsupported' | 'denied' | 'unavailable'

export interface CameraOpenResult {
  stream: MediaStream | null
  reason: CameraUnavailableReason | null
  /** Demoens tegnede bilde i stedet for et ekte kamera. */
  simulated: boolean
}

export interface CapturedPhoto {
  file: File
  quality: PhotoQuality | null
  width: number
  height: number
}

/** Bilder fra strømmen er mindre enn kameraets egne; dette er det vi ber om. */
const IDEAL_WIDTH = 1920
const IDEAL_HEIGHT = 1440
const CAPTURE_MAX_DIMENSION = 2048
const CAPTURE_JPEG_QUALITY = 0.9

const unavailableReason = (error: unknown): CameraUnavailableReason => {
  const name = error instanceof Error ? error.name : ''

  return name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'unavailable'
}

export const openCameraStream = async (facing: CameraFacing = 'environment'): Promise<CameraOpenResult> => {
  if (typeof navigator === 'undefined' || typeof navigator.mediaDevices?.getUserMedia !== 'function') {
    return { stream: null, reason: 'unsupported', simulated: false }
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: { ideal: facing },
        width: { ideal: IDEAL_WIDTH },
        height: { ideal: IDEAL_HEIGHT },
      },
    })

    return { stream, reason: null, simulated: false }
  } catch (error) {
    return { stream: null, reason: unavailableReason(error), simulated: false }
  }
}

export const stopCameraStream = (stream: MediaStream | null | undefined): void => {
  stream?.getTracks().forEach((track) => track.stop())
}

/** «Snu» vises bare når telefonen faktisk har to kameraer. */
export const hasSeveralCameras = async (): Promise<boolean> => {
  try {
    const devices = await navigator.mediaDevices.enumerateDevices()

    return devices.filter((device) => device.kind === 'videoinput').length > 1
  } catch {
    return false
  }
}

const canvasToFile = (canvas: HTMLCanvasElement, name: string): Promise<File | null> =>
  new Promise((resolve) => {
    canvas.toBlob(
      (blob) => resolve(blob ? new File([blob], name, { type: 'image/jpeg' }) : null),
      'image/jpeg',
      CAPTURE_JPEG_QUALITY,
    )
  })

/**
 * Tar bildet kunden ser i søkeren: videobildet tegnes til et lerret, måles
 * (skarphet og lys) og blir en JPEG-fil klar for opplasting. `null` når
 * strømmen ikke har gitt noe bilde ennå.
 */
export const captureVideoFrame = async (video: HTMLVideoElement, name: string): Promise<CapturedPhoto | null> => {
  const sourceWidth = video.videoWidth
  const sourceHeight = video.videoHeight

  if (!sourceWidth || !sourceHeight) {
    return null
  }

  const scale = Math.min(1, CAPTURE_MAX_DIMENSION / Math.max(sourceWidth, sourceHeight))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(sourceWidth * scale))
  canvas.height = Math.max(1, Math.round(sourceHeight * scale))

  const context = canvas.getContext('2d')

  if (!context) {
    return null
  }

  context.drawImage(video, 0, 0, canvas.width, canvas.height)

  const quality = analyzePhotoSource(canvas, canvas.width, canvas.height)
  const file = await canvasToFile(canvas, name)

  return file ? { file, quality, width: canvas.width, height: canvas.height } : null
}

export interface SimulatedCamera {
  stream: MediaStream
  stop: () => void
}

/**
 * Demoens kamera (Signs `/intake/demo?demo=1`, Storybook): et tegnet rom i
 * stedet for et ekte kamerabilde, så kameraflaten kan vises og klikkes
 * gjennom uten kamera og uten tillatelse. Motivet er illustrasjon, ikke grensesnitt —
 * gråtonene her er bildeinnhold og følger ikke temaet. `null` når
 * nettleseren ikke kan lage en strøm av et lerret.
 */
export const createSimulatedCamera = (): SimulatedCamera | null => {
  if (typeof document === 'undefined') {
    return null
  }

  const canvas = document.createElement('canvas')
  canvas.width = 720
  canvas.height = 960

  const context = canvas.getContext('2d')

  if (!context || typeof canvas.captureStream !== 'function') {
    return null
  }

  const ink = (alpha: number) => `rgba(246, 242, 234, ${alpha})`
  let frame = 0
  let timer = 0

  const draw = () => {
    const { width, height } = canvas
    // En liten bevegelse, som en hånd som holder telefonen.
    const sway = Math.sin(frame / 14) * 6

    const wall = context.createLinearGradient(0, 0, width, height)
    wall.addColorStop(0, 'rgb(111, 127, 140)')
    wall.addColorStop(1, 'rgb(43, 58, 70)')
    context.fillStyle = wall
    context.fillRect(0, 0, width, height)

    // Flisene.
    context.strokeStyle = ink(0.22)
    context.lineWidth = 2
    for (let x = sway % 60; x < width; x += 60) {
      context.beginPath()
      context.moveTo(x, 0)
      context.lineTo(x, height)
      context.stroke()
    }
    for (let y = 0; y < height; y += 60) {
      context.beginPath()
      context.moveTo(0, y)
      context.lineTo(width, y)
      context.stroke()
    }

    // Dusjkabinettet og servanten.
    context.fillStyle = ink(0.2)
    context.strokeStyle = ink(0.6)
    context.lineWidth = 3
    context.fillRect(width * 0.6 + sway, height * 0.16, width * 0.3, height * 0.72)
    context.strokeRect(width * 0.6 + sway, height * 0.16, width * 0.3, height * 0.72)
    context.fillStyle = ink(0.38)
    context.fillRect(width * 0.12 + sway, height * 0.66, width * 0.34, height * 0.22)
    context.strokeRect(width * 0.12 + sway, height * 0.66, width * 0.34, height * 0.22)

    frame += 1
  }

  draw()
  timer = window.setInterval(draw, 80)

  const stream = canvas.captureStream(12)

  return {
    stream,
    stop: () => {
      window.clearInterval(timer)
      stopCameraStream(stream)
    },
  }
}
