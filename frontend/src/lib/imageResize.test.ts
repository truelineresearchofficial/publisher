import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ImageTooLargeError, resizeImageForUpload } from './imageResize'

let fakeNaturalWidth = 400
let fakeNaturalHeight = 600
let blobSizesByQuality: number[] = []

class FakeImage {
  naturalWidth = 0
  naturalHeight = 0
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  private _src = ''
  get src() {
    return this._src
  }
  set src(value: string) {
    this._src = value
    this.naturalWidth = fakeNaturalWidth
    this.naturalHeight = fakeNaturalHeight
    queueMicrotask(() => this.onload?.())
  }
}

beforeEach(() => {
  fakeNaturalWidth = 400
  fakeNaturalHeight = 600
  blobSizesByQuality = [3_000_000] // first (and only, in most tests) quality step succeeds

  vi.stubGlobal('Image', FakeImage as unknown as typeof Image)
  vi.stubGlobal('URL', {
    createObjectURL: vi.fn(() => 'blob:fake-url'),
    revokeObjectURL: vi.fn(),
  })

  let callIndex = 0
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    drawImage: vi.fn(),
  } as unknown as CanvasRenderingContext2D)
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(
    (callback: (b: Blob | null) => void) => {
      const size = blobSizesByQuality[callIndex] ?? blobSizesByQuality[blobSizesByQuality.length - 1]
      callIndex += 1
      callback(new Blob([new Uint8Array(size)], { type: 'image/jpeg' }))
    },
  )
})

afterEach(() => vi.restoreAllMocks())

describe('resizeImageForUpload', () => {
  it('passes a small, already-right-sized file through unchanged', async () => {
    const file = new File([new Uint8Array(10_000)], 'cover.jpg', { type: 'image/jpeg' })

    const result = await resizeImageForUpload(file)

    expect(result).toBe(file) // exact same object — never re-encoded
    expect(HTMLCanvasElement.prototype.toBlob).not.toHaveBeenCalled()
  })

  it('resizes a file over the skip-threshold and returns it under the max size', async () => {
    const file = new File([new Uint8Array(2_000_000)], 'big-cover.png', { type: 'image/png' })
    blobSizesByQuality = [3_000_000] // first quality step already small enough

    const result = await resizeImageForUpload(file)

    expect(result).not.toBe(file)
    expect(result.type).toBe('image/jpeg')
    expect(result.name).toBe('big-cover.jpg')
    expect(result.size).toBeLessThanOrEqual(5_000_000)
  })

  it('resizes a file with oversized dimensions even if the byte size is small', async () => {
    fakeNaturalWidth = 4000
    fakeNaturalHeight = 3000
    const file = new File([new Uint8Array(1000)], 'huge-dimensions.jpg', { type: 'image/jpeg' })
    blobSizesByQuality = [2_000_000]

    const result = await resizeImageForUpload(file)

    expect(result).not.toBe(file)
    expect(HTMLCanvasElement.prototype.toBlob).toHaveBeenCalled()
  })

  it('steps quality down until the result fits under the limit', async () => {
    const file = new File([new Uint8Array(2_000_000)], 'cover.jpg', { type: 'image/jpeg' })
    // First two quality attempts still too big, third fits.
    blobSizesByQuality = [6_000_000, 5_500_000, 4_000_000]

    const result = await resizeImageForUpload(file)

    expect(result.size).toBe(4_000_000)
    expect(HTMLCanvasElement.prototype.toBlob).toHaveBeenCalledTimes(3)
  })

  it('throws ImageTooLargeError when even the lowest quality step is still too big', async () => {
    const file = new File([new Uint8Array(2_000_000)], 'cover.jpg', { type: 'image/jpeg' })
    blobSizesByQuality = [8_000_000, 7_000_000, 6_000_000]

    await expect(resizeImageForUpload(file)).rejects.toBeInstanceOf(ImageTooLargeError)
  })

  it('revokes the object URL after processing', async () => {
    const file = new File([new Uint8Array(10_000)], 'cover.jpg', { type: 'image/jpeg' })

    await resizeImageForUpload(file)

    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:fake-url')
  })
})
