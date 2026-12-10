/**
 * `@nordikode/components/camera` (SIGN-2195): ONE camera and ONE photo
 * editor for every place a photo is taken — «like Snapchat», and the same
 * everywhere. They moved here from Sign's customer intake (the full-screen
 * camera of SIGN-1892/SIGN-1893, the editor of SIGN-1959), so Proof, Sign and
 * the products after them do not think it anew.
 *
 * - `NkPhotoCapture` is the finished camera with the editor: the app opens
 *   it, and gets the files when the person is done. It uploads nothing.
 * - `NkCamera` and `NkPhotoEditor` are the parts, for an app that runs the
 *   camera itself (Sign's intake, where a conversation speaks in the bubble
 *   and every photo is uploaded and assessed while the camera stays open).
 *
 * A few of the services under them — the camera in the page, the phone's
 * sharpness and light check, the recording helpers — are exported for the
 * apps that run the camera themselves.
 */
export { default as NkCamera } from './NkCamera.vue'
export { default as NkPhotoCapture } from './NkPhotoCapture.vue'
export { default as NkPhotoEditor } from './NkPhotoEditor.vue'

export type {
  CameraAvailability,
  CameraCapture,
  CameraCaptureMode,
  CameraEditTool,
  CameraShot,
  CameraShotStatus,
  CameraVideo,
  PhotoCaptureItem,
  PhotoEditorInitialTool,
  PhotoEditorLabel,
  PhotoEditorResult,
} from './types'

export { cameraTextLocales, cameraTexts, fillCameraText, pluralCameraText } from './cameraTexts'
export type { CameraPluralText, CameraTexts } from './cameraTexts'

// What Sign's intake uses besides the components: the camera in the page for
// its live camera, the phone's check, the recording helpers and the name of a
// still taken from a recording.
export { captureVideoFrame, createSimulatedCamera, hasSeveralCameras, openCameraStream, stopCameraStream } from './cameraStream'
export type { CameraFacing, CameraOpenResult, CameraUnavailableReason, CapturedPhoto, SimulatedCamera } from './cameraStream'

export { analyzePhotoFile, needsDeviceRetake, PHOTO_QUALITY_THRESHOLDS } from './photoQuality'
export type { PhotoQuality, PhotoQualityVerdict } from './photoQuality'

export { formatRecordingTime, openRecordingMicrophone, VIDEO_MAX_SECONDS } from './videoRecorder'

export { isVideoStillName } from './videoStills'
export type { VideoStill } from './videoStills'
