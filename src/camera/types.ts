import type { CameraUnavailableReason } from './cameraStream'
import type { PhotoQuality } from './photoQuality'
import type { VideoStill } from './videoStills'

/* ---------- The photo editor (SIGN-1959) ---------- */

/** A label the user can put on the photo: the text as it should stand, and its colour (ink on the photo, not theme). */
export type PhotoEditorLabel = { text: string; color: string }

/** The tool the editor opens with, when it is opened from a choice such as «Arrow» by the photo in the camera. */
export type PhotoEditorInitialTool = 'pen' | 'arrow' | 'text' | 'blur'

export type PhotoEditorResult = {
  /** The photo to use: a new JPEG when something was changed, else the original. */
  file: File | Blob
  /** The original, untouched. It is never overwritten. */
  original: File | Blob
  /** `true` when the user drew, wrote, blurred or cropped. */
  edited: boolean
}

/* ---------- The camera (SIGN-1892, SIGN-1893) ---------- */

/**
 * The mark on a photo in the camera's row: a ring while it is being checked
 * (`checking`, `uploading` for a video), a tick when it is received
 * (`ok`, `uploaded`) or looks good on the phone (`good`), an arrow when it
 * should be retaken (`retake`), nothing for `neutral`.
 */
export type CameraShotStatus = 'checking' | 'ok' | 'good' | 'retake' | 'neutral' | 'uploading' | 'uploaded'

export type CameraCaptureMode = 'photo' | 'video'

/** The tools by the last photo: they open the editor right in the tool. */
export type CameraEditTool = PhotoEditorInitialTool

export interface CameraShot {
  id: string
  /** A local preview; `null` for files the browser cannot show. */
  previewUrl: string | null
  kind: 'photo' | 'document' | 'video'
  status: CameraShotStatus
  /** The photo can be drawn on: the file is on the phone and can be shown. */
  editable?: boolean
}

export interface CameraVideo {
  file: File
  durationMs: number
  hasAudio: boolean
  /** The stills picked from the recording, in the order they were filmed. */
  stills: VideoStill[]
  /** `performance.now()` when the recording was stopped — the start of the measurement. */
  stoppedAt: number
}

export interface CameraCapture {
  file: File
  /** The phone's own check; `null` when the photo could not be measured. */
  quality: PhotoQuality | null
  /** `performance.now()` when the user pressed — the start of the measurement. */
  capturedAt: number
  /** When the phone's check was done. */
  checkedAt: number
  source: 'camera' | 'native'
}

export interface CameraAvailability {
  available: boolean
  reason: CameraUnavailableReason | null
  simulated: boolean
}

/* ---------- The finished camera (SIGN-2195) ---------- */

/**
 * One of the files `NkPhotoCapture` gives the app when the person is done,
 * and what the person did with it. `done` sends the same files in the same
 * order as its first argument.
 */
export interface PhotoCaptureItem {
  file: File
  /** `true` when the person drew, wrote, blurred or cropped the photo in the editor: `file` is then the edited photo. */
  edited: boolean
}
