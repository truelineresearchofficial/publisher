import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  BooksApiError,
  fetchBookBySlug,
  fetchBooks,
  formatPrice,
  getCoverUrl,
  resolveCoverUrl,
} from './books'

afterEach(() => vi.restoreAllMocks())

describe('fetchBooks', () => {
  it('GETs the list endpoint with limit/offset query params', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ items: [], total: 0, limit: 24, offset: 0 }),
    })
    vi.stubGlobal('fetch', fetchMock)

    await fetchBooks({ limit: 24, offset: 24 })

    expect(fetchMock).toHaveBeenCalledOnce()
    const [url] = fetchMock.mock.calls[0]
    expect(String(url)).toContain('/v1/books')
    expect(String(url)).toContain('limit=24')
    expect(String(url)).toContain('offset=24')
  })

  it('throws BooksApiError with the envelope message on non-2xx', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
        json: async () => ({ error: { message: 'Something went wrong. Please try again.' } }),
      }),
    )

    await expect(fetchBooks()).rejects.toBeInstanceOf(BooksApiError)
  })

  it('throws a network BooksApiError when fetch rejects', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('boom')))
    await expect(fetchBooks()).rejects.toBeInstanceOf(BooksApiError)
  })
})

describe('fetchBookBySlug', () => {
  it('GETs the detail endpoint for the given slug', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ slug: 'a-book' }) })
    vi.stubGlobal('fetch', fetchMock)

    await fetchBookBySlug('a-book')

    const [url] = fetchMock.mock.calls[0]
    expect(String(url)).toContain('/v1/books/a-book')
  })

  it('throws a friendly BooksApiError on 404 with no envelope message', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: false, status: 404, json: async () => ({}) }),
    )

    await expect(fetchBookBySlug('missing')).rejects.toThrow('That book could not be found.')
  })
})

describe('formatPrice', () => {
  it('formats a decimal string as INR', () => {
    expect(formatPrice('259.00')).toBe('₹259')
  })

  it('returns null for null input', () => {
    expect(formatPrice(null)).toBeNull()
  })

  it('returns null for an unparseable value', () => {
    expect(formatPrice('not-a-number')).toBeNull()
  })
})

describe('resolveCoverUrl', () => {
  it('returns null for a null path', () => {
    expect(resolveCoverUrl(null)).toBeNull()
  })

  it('leaves a plain ASCII filename unchanged', () => {
    expect(resolveCoverUrl('/books/java-programming.jpg')).toBe('/books/java-programming.jpg')
  })

  it('escapes literal "%" characters in a percent-encoded-looking filename so it round-trips', () => {
    // Non-Latin (e.g. Tamil) WooCommerce slugs come through as percent-encoded ASCII text
    // that is itself the literal filename on disk — not real Unicode. Used raw, the browser
    // would send the embedded "%" unescaped and the server's decode step would miss the file.
    const raw = '/books/%e0%ae%85%e0%ae%b1%e0%af%81.jpg'
    expect(resolveCoverUrl(raw)).toBe('/books/%25e0%25ae%2585%25e0%25ae%25b1%25e0%25af%2581.jpg')
    // Decoding the resolved URL exactly once recovers the original literal filename.
    expect(decodeURIComponent(resolveCoverUrl(raw)!.replace('/books/', ''))).toBe(
      raw.replace('/books/', ''),
    )
  })

  it('percent-encodes a real Unicode filename so it is sent correctly', () => {
    const raw = '/books/அறுபடைவீடும்.jpg'
    const resolved = resolveCoverUrl(raw)
    expect(resolved).toBe('/books/' + encodeURIComponent('அறுபடைவீடும்.jpg'))
    expect(decodeURIComponent(resolved!.replace('/books/', ''))).toBe('அறுபடைவீடும்.jpg')
  })
})

describe('getCoverUrl', () => {
  const SEYYUL_THIRATTU_SLUG =
    '%e0%ae%9a%e0%af%86%e0%ae%af%e0%af%8d%e0%ae%af%e0%af%81%e0%ae%b3%e0%af%8d-%e0%ae%a4%e0%ae%bf%e0%ae%b0%e0%ae%9f%e0%af%8d%e0%ae%9f%e0%af%81'

  it('substitutes the overridden mockup cover for செய்யுள் திரட்டு, ignoring the stored path', () => {
    expect(getCoverUrl(SEYYUL_THIRATTU_SLUG, '/books/anything-the-api-returns.jpg')).toBe(
      '/books/mockups/seyyul-thirattu.jpg',
    )
  })

  it('substitutes the overridden mockup cover for Integrated Ergonomics, ignoring the stored path', () => {
    expect(
      getCoverUrl(
        'integrated-ergonomics-for-physiotherapists-healing-through-design',
        '/books/integrated-ergonomics-for-physiotherapists-healing-through-design.jpeg',
      ),
    ).toBe('/books/mockups/integrated-ergonomics-for-physiotherapists-healing-through-design.png')
  })

  it('falls back to the stored cover_image_path for every other book', () => {
    expect(getCoverUrl('java-programming', '/books/java-programming.jpg')).toBe(
      '/books/java-programming.jpg',
    )
  })

  it.each([
    ['clinical-research-engineering', 'clinical-research-engineering.jpg'],
    ['electron-devices', 'electron-devices.jpg'],
    ['electronic-devices-circuits', 'electronic-devices-circuits.jpg'],
    [
      'foundations-of-writing-a-therapeutic-tracing-guide',
      'foundations-of-writing-a-therapeutic-tracing-guide.jpg',
    ],
    ['python-for-data-science', 'python-for-data-science.jpg'],
    [
      'python-unlocked-concepts-for-exams-code-for-interviews',
      'python-unlocked-concepts-for-exams-code-for-interviews.png',
    ],
  ])('substitutes the 3D mockup cover for the new book %s', (slug, originalFilename) => {
    expect(getCoverUrl(slug, `/books/${originalFilename}`)).toBe(
      `/books/mockups/${slug}.png`,
    )
  })
})
