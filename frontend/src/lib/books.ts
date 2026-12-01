/// <reference types="vite/client" />

// Same-origin in production (host nginx routes /api -> backend container).
const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? '/api'

export class BooksApiError extends Error {}

export interface BookSummary {
  id: string
  title: string
  slug: string
  author: string | null
  isbn: string | null
  /** Standard hyphenated ISBN-13 (e.g. "978-93-91977-08-5"), computed
   * server-side from real registration-group/registrant range data — never
   * a guessed hyphen position (see backend `services/isbn.format_isbn13`).
   * `null` whenever `isbn` is `null`. */
  isbn_formatted: string | null
  price: string | null
  regular_price: string | null
  stock_status: 'instock' | 'outofstock' | 'onbackorder'
  stock_quantity: number
  cover_image_path: string | null
  published_at: string | null
}

export interface BookDetail extends BookSummary {
  isbn: string | null
  isbn_match_confidence: 'exact' | 'fuzzy' | 'none' | null
  isbn_verification: 'verified' | 'unresolved' | 'missing'
  language: string | null
  edition: string | null
  book_format: string | null
  description_html: string | null
  source_url: string | null
  /** Per-field visibility, admin-controlled. The API already nulls the
   * corresponding value when its flag is false — these flags exist so the
   * page can tell "hidden" (render nothing) apart from "visible but
   * genuinely unknown" (render "Not specified"). `title` itself is never
   * nulled; `title_visible` only toggles the redundant Product Highlights
   * row, never the page heading. */
  title_visible: boolean
  author_visible: boolean
  book_format_visible: boolean
  edition_visible: boolean
  isbn_visible: boolean
  language_visible: boolean
  cover_visible: boolean
}

export interface BookListResponse {
  items: BookSummary[]
  total: number
  limit: number
  offset: number
}

async function getJson<T>(path: string): Promise<T> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 15000)
  try {
    const res = await fetch(`${API_BASE}${path}`, { signal: controller.signal })
    if (!res.ok) {
      let message =
        res.status === 404
          ? 'That book could not be found.'
          : 'Something went wrong. Please try again.'
      try {
        const body = await res.json()
        if (body?.error?.message) message = body.error.message
      } catch {
        /* non-JSON error body — keep the default message */
      }
      throw new BooksApiError(message)
    }
    return (await res.json()) as T
  } catch (err) {
    if (err instanceof BooksApiError) throw err
    throw new BooksApiError('Network error. Please check your connection and try again.')
  } finally {
    clearTimeout(timeout)
  }
}

export function fetchBooks(
  params: { limit?: number; offset?: number } = {},
): Promise<BookListResponse> {
  const q = new URLSearchParams()
  if (params.limit != null) q.set('limit', String(params.limit))
  if (params.offset != null) q.set('offset', String(params.offset))
  const qs = q.toString()
  return getJson<BookListResponse>(`/v1/books${qs ? `?${qs}` : ''}`)
}

export function fetchBookBySlug(slug: string): Promise<BookDetail> {
  return getJson<BookDetail>(`/v1/books/${encodeURIComponent(slug)}`)
}

const MAX_PAGE_SIZE = 100

/**
 * Fetches the full public catalogue (paging through the API's MAX_PAGE_SIZE
 * cap if it ever grows past one page). Used by the bookstore page so search
 * and category filters can run client-side across every title at once.
 */
export async function fetchAllBooks(): Promise<BookSummary[]> {
  const items: BookSummary[] = []
  let offset = 0
  for (;;) {
    const page = await fetchBooks({ limit: MAX_PAGE_SIZE, offset })
    items.push(...page.items)
    if (items.length >= page.total || page.items.length === 0) break
    offset = items.length
  }
  return items
}

const INR = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
})

/** `price`/`regular_price` arrive as decimal strings (e.g. "259.00"); format for display. */
export function formatPrice(value: string | null): string | null {
  if (value == null) return null
  const n = Number(value)
  return Number.isFinite(n) ? INR.format(n) : null
}

/**
 * `cover_image_path` is a server-relative path (e.g. "/books/foo.jpg") stored verbatim from
 * the importer. For titles with no Latin slug (e.g. Tamil), WooCommerce's fallback slug is
 * itself percent-encoded UTF-8 bytes as literal ASCII text (not real Unicode) — and that's
 * exactly the filename on disk too. Used as-is in an <img src>, the browser sends those '%'
 * characters unescaped, the static server decodes them into bytes that don't match any real
 * file, and the request falls through to the SPA shell — which is why the cover silently
 * fails to load. Re-encoding each path segment makes the one decode step the server performs
 * land back on the literal filename, for both that case and genuine Unicode filenames.
 */
export function resolveCoverUrl(path: string | null): string | null {
  if (!path) return null
  return path
    .split('/')
    .map((segment) => (segment ? encodeURIComponent(segment) : segment))
    .join('/')
}

/**
 * Per-book cover overrides, keyed by slug. Lets us swap a single book's displayed cover
 * without touching `cover_image_path` in the database or the original file on disk — the
 * override is purely a frontend render-time substitution for the book(s) listed here.
 */
const COVER_OVERRIDES: Record<string, string> = {
  '%e0%ae%9a%e0%af%86%e0%ae%af%e0%af%8d%e0%ae%af%e0%af%81%e0%ae%b3%e0%af%8d-%e0%ae%a4%e0%ae%bf%e0%ae%b0%e0%ae%9f%e0%af%8d%e0%ae%9f%e0%af%81':
    '/books/mockups/seyyul-thirattu.jpg',
  'integrated-ergonomics-for-physiotherapists-healing-through-design':
    '/books/mockups/integrated-ergonomics-for-physiotherapists-healing-through-design.png',
  'clinical-research-engineering': '/books/mockups/clinical-research-engineering.png',
  'electron-devices': '/books/mockups/electron-devices.png',
  'electronic-devices-circuits': '/books/mockups/electronic-devices-circuits.png',
  'foundations-of-writing-a-therapeutic-tracing-guide':
    '/books/mockups/foundations-of-writing-a-therapeutic-tracing-guide.png',
  'python-for-data-science': '/books/mockups/python-for-data-science.png',
  'python-unlocked-concepts-for-exams-code-for-interviews':
    '/books/mockups/python-unlocked-concepts-for-exams-code-for-interviews.png',
}

/** Resolves the cover URL for a given book, applying its `COVER_OVERRIDES` entry if present. */
export function getCoverUrl(slug: string, path: string | null): string | null {
  return resolveCoverUrl(COVER_OVERRIDES[slug] ?? path)
}
