/**
 * Pictures are made smaller in the browser before they are sent (SIGN-2095):
 * a photo from a phone is often 4000 pixels wide and 5–10 MB, which a
 * procedure never needs and a building site connection does not like. The
 * longest side becomes at most MAX_SIDE; a picture that is small enough is
 * sent as it is. The service checks the file again (type, size, sides).
 */
export const MAX_SIDE = 2560

/** Above this size a picture is made smaller even if its sides are within MAX_SIDE. */
const MAX_BYTES = 3 * 1024 * 1024

const JPEG_QUALITY = 0.85

const RESIZABLE = new Set(['image/jpeg', 'image/png', 'image/webp'])

/** The sides a picture gets so the longest is at most `max`, in whole pixels, never larger than it was. */
export const fitWithin = (width: number, height: number, max: number = MAX_SIDE): { width: number; height: number } => {
  const longest = Math.max(width, height)

  if (longest <= max || longest <= 0) {
    return { width, height }
  }

  const scale = max / longest

  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

/** The file name with the extension of the type it now has. */
export const renameFor = (filename: string, mimeType: string): string => {
  const extension = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg'
  const base = filename.replace(/\.[^./\\]+$/u, '') || 'image'

  return `${base}.${extension}`
}

const loadImage = (file: Blob): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const image = new Image()

    image.onload = () => {
      URL.revokeObjectURL(url)
      resolve(image)
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('image'))
    }
    image.src = url
  })

/**
 * The picture to send: smaller when it is large, otherwise the file itself.
 * A PNG stays a PNG (it may be a drawing with transparent parts); a photo
 * becomes a JPEG. If the browser cannot read the picture, the file is sent
 * as it is and the service decides.
 */
export const prepareImage = async (file: File): Promise<{ blob: Blob; filename: string; width: number | null; height: number | null }> => {
  if (!RESIZABLE.has(file.type)) {
    return { blob: file, filename: file.name, width: null, height: null }
  }

  try {
    const image = await loadImage(file)
    const size = fitWithin(image.naturalWidth, image.naturalHeight)
    const needsResize = size.width !== image.naturalWidth || file.size > MAX_BYTES

    if (!needsResize) {
      return { blob: file, filename: file.name, width: image.naturalWidth, height: image.naturalHeight }
    }

    const canvas = document.createElement('canvas')
    canvas.width = size.width
    canvas.height = size.height
    const context = canvas.getContext('2d')

    if (context === null) {
      return { blob: file, filename: file.name, width: image.naturalWidth, height: image.naturalHeight }
    }

    context.drawImage(image, 0, 0, size.width, size.height)
    const type = file.type === 'image/png' ? 'image/png' : 'image/jpeg'
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, JPEG_QUALITY))

    return blob === null ? { blob: file, filename: file.name, width: image.naturalWidth, height: image.naturalHeight } : { blob, filename: renameFor(file.name, type), width: size.width, height: size.height }
  } catch {
    return { blob: file, filename: file.name, width: null, height: null }
  }
}
