/**
 * Resizes/re-encodes a cover image client-side before upload. Admin-uploaded
 * covers used to be sent raw — a multi-MB phone photo would blow past the
 * server's 5 MB cap (and, before that bug was fixed, a much smaller 32 KB
 * global body-size guard). Already-small files pass through untouched so
 * they never lose quality for no reason.
 */

export class ImageTooLargeError extends Error {}

const MAX_DIMENSION = 1600
const SKIP_RESIZE_BYTES = 1_500_000
const MAX_UPLOAD_BYTES = 5_000_000 // mirrors backend `settings.max_cover_upload_bytes`
const QUALITY_STEPS = [0.85, 0.7, 0.6]

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Could not read the selected image file.'))
    img.src = url
  })
}

function drawScaled(img: HTMLImageElement, maxDimension: number): HTMLCanvasElement {
  const longEdge = Math.max(img.naturalWidth, img.naturalHeight)
  const scale = Math.min(1, maxDimension / longEdge)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Could not process the selected image file.')
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  return canvas
}

function canvasToBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Could not encode the resized image.'))),
      'image/jpeg',
      quality,
    )
  })
}

function renameToJpeg(filename: string): string {
  const base = filename.replace(/\.[^.]+$/, '') || 'cover'
  return `${base}.jpg`
}

export interface ResizeOptions {
  maxDimension?: number
  maxBytes?: number
  skipBytes?: number
}

export async function resizeImageForUpload(
  file: File,
  { maxDimension = MAX_DIMENSION, maxBytes = MAX_UPLOAD_BYTES, skipBytes = SKIP_RESIZE_BYTES }: ResizeOptions = {},
): Promise<File> {
  const img = await loadImageElement(file)
  try {
    const withinDimension = img.naturalWidth <= maxDimension && img.naturalHeight <= maxDimension
    if (file.size <= skipBytes && withinDimension) {
      return file
    }

    const canvas = drawScaled(img, maxDimension)
    for (const quality of QUALITY_STEPS) {
      const blob = await canvasToBlob(canvas, quality)
      if (blob.size <= maxBytes) {
        return new File([blob], renameToJpeg(file.name), { type: 'image/jpeg' })
      }
    }
    throw new ImageTooLargeError(
      'Cover image is too large even after compression — please choose a smaller image.',
    )
  } finally {
    URL.revokeObjectURL(img.src)
  }
}
