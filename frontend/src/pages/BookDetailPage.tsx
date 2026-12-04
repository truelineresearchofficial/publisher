import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, BookOpen, Check, Loader2, Minus, Plus } from 'lucide-react'
import { Container, Reveal } from '../lib/ui'
import {
  BooksApiError,
  fetchBookBySlug,
  formatPrice,
  getCoverUrl,
  type BookDetail,
} from '../lib/books'
import { useCart } from '../context/CartContext'
import { setBuyNow } from '../lib/buyNow'
import { absoluteUrl, JsonLd, Seo, SITE_URL, stripHtml, truncate } from '../lib/seo'

const NOT_SPECIFIED = 'Not specified'

/** Maps the book's real stock_status, adjusted for the storefront's
 * documented unlimited-ordering policy: every published book is always
 * orderable here regardless of stock_quantity/stock_status (admin-facing
 * bookkeeping only) — the page never shows an out-of-stock state and
 * Add to cart/Buy now are always enabled. Schema must describe what's
 * actually true on the page, so availability is always InStock. */
const SCHEMA_AVAILABILITY = 'https://schema.org/InStock'

function bookDescription(book: BookDetail): string {
  if (book.description_html) {
    return truncate(stripHtml(book.description_html), 300)
  }
  const authorPart = book.author_visible && book.author ? ` by ${book.author}` : ''
  return truncate(
    `${book.title}${authorPart} — published by Trueline Publisher. ` +
      (book.isbn_visible && book.isbn ? `ISBN ${book.isbn_formatted ?? book.isbn}.` : ''),
    300,
  )
}

function bookJsonLd(
  book: BookDetail,
  canonicalPath: string,
  absoluteCoverUrl: string | null,
): Record<string, unknown> {
  const url = absoluteUrl(canonicalPath)
  const authors =
    book.author_visible && book.author
      ? book.author
          .split(',')
          .map((name) => name.trim())
          .filter(Boolean)
          .map((name) => ({ '@type': 'Person', name }))
      : undefined

  const node: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': ['Book', 'Product'],
    name: book.title,
    url,
  }
  if (authors) node.author = authors
  if (book.isbn_visible && book.isbn) node.isbn = book.isbn
  if (absoluteCoverUrl) node.image = absoluteCoverUrl
  if (book.description_html) node.description = truncate(stripHtml(book.description_html), 500)
  if (book.price) {
    node.offers = {
      '@type': 'Offer',
      price: book.price,
      priceCurrency: 'INR',
      availability: SCHEMA_AVAILABILITY,
      url,
    }
  }
  return node
}

/** Shows only the ISBN number — no verification/duplicate status is ever
 * surfaced here. Renders nothing at all when the admin has hidden the
 * ISBN — "ISBN pending" is only for a genuinely-missing ISBN on a field
 * that's still visible, never a placeholder for a hidden one. */
function IsbnNote({ book }: { book: BookDetail }) {
  if (!book.isbn_visible) {
    return null
  }
  if (!book.isbn) {
    return <span className="badge text-ink-faint">ISBN pending</span>
  }
  return <span className="badge text-ink-soft">ISBN {book.isbn_formatted ?? book.isbn}</span>
}

function isbnHighlightValue(book: BookDetail): string {
  if (!book.isbn) return NOT_SPECIFIED
  return book.isbn_formatted ?? book.isbn
}

export default function BookDetailPage() {
  const { slug } = useParams<{ slug: string }>()
  const navigate = useNavigate()
  const { addItem } = useCart()
  const [book, setBook] = useState<BookDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [coverBroken, setCoverBroken] = useState(false)
  const [qty, setQty] = useState(1)
  const [added, setAdded] = useState(false)

  useEffect(() => {
    if (!slug) return
    let cancelled = false
    setLoading(true)
    setError(null)
    setBook(null)
    setCoverBroken(false)
    fetchBookBySlug(slug)
      .then((data) => {
        if (!cancelled) setBook(data)
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof BooksApiError ? err.message : 'Something went wrong. Please try again.')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [slug])

  if (loading) {
    return (
      <section className="grid min-h-[60vh] place-items-center bg-canvas pt-[96px]">
        <div className="flex items-center gap-2 text-ink-soft">
          <Loader2 className="h-5 w-5 animate-spin" /> Loading book…
        </div>
      </section>
    )
  }

  if (error || !book) {
    return (
      <section className="grid min-h-[60vh] place-items-center bg-canvas pt-[96px]">
        {/* A stale/invalid slug — noindex, and overrides whatever Seo tags
            a previously-visited book page left in the document head. */}
        <Seo
          title="Book Not Found"
          description="That book could not be found in the Trueline Publisher bookstore."
          path={`/bookstore/${slug ?? ''}`}
          robots="noindex,follow"
        />
        <Container className="text-center">
          <p className="font-display text-2xl font-semibold text-ink">
            {error ?? 'That book could not be found.'}
          </p>
          <Link to="/bookstore" className="btn-brand mt-7 inline-flex h-11 px-6">
            Back to bookstore
          </Link>
        </Container>
      </section>
    )
  }

  const price = formatPrice(book.price)
  const regular = formatPrice(book.regular_price)
  const showStrike = regular && price && regular !== price

  // encodeURIComponent, not the raw slug: matches the Link in Bookstore.tsx
  // exactly, so a Tamil title whose stored slug is itself literal
  // percent-encoded bytes resolves correctly rather than 404ing — see
  // `resolveCoverUrl`'s comment in lib/books.ts for the same mechanism.
  const canonicalPath = `/bookstore/${encodeURIComponent(book.slug)}`
  const metaDescription = bookDescription(book)
  const resolvedCoverUrl =
    book.cover_visible && book.cover_image_path
      ? getCoverUrl(book.slug, book.cover_image_path)
      : null

  return (
    <section className="bg-canvas pb-20 pt-[112px]">
      <Seo
        title={book.title}
        description={metaDescription}
        path={canonicalPath}
        ogType="book"
        image={resolvedCoverUrl ? absoluteUrl(resolvedCoverUrl) : undefined}
      />
      <JsonLd
        id="book-jsonld"
        data={bookJsonLd(book, canonicalPath, resolvedCoverUrl ? absoluteUrl(resolvedCoverUrl) : null)}
      />
      <JsonLd
        id="book-breadcrumb-jsonld"
        data={{
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: SITE_URL },
            { '@type': 'ListItem', position: 2, name: 'Bookstore', item: absoluteUrl('/bookstore') },
            { '@type': 'ListItem', position: 3, name: book.title, item: absoluteUrl(canonicalPath) },
          ],
        }}
      />
      <Container>
        <Reveal>
          <Link to="/bookstore" className="inline-flex items-center gap-1.5 text-[14px] font-medium text-ink-soft hover:text-ink">
            <ArrowLeft className="h-4 w-4" /> Back to bookstore
          </Link>
        </Reveal>

        <div className="mt-6 grid gap-10 lg:grid-cols-[320px,1fr]">
          <Reveal>
            {book.cover_visible && book.cover_image_path && !coverBroken ? (
              <img
                src={getCoverUrl(book.slug, book.cover_image_path) ?? undefined}
                alt={`Cover of ${book.title}`}
                onError={() => setCoverBroken(true)}
                className="w-full rounded-3xl border border-line bg-white object-cover shadow-card"
              />
            ) : (
              <div className="grid aspect-[3/4] w-full place-items-center rounded-3xl border border-line bg-white">
                <BookOpen className="h-12 w-12 text-ink-faint" />
              </div>
            )}
          </Reveal>

          <Reveal delay={0.05}>
            <h1 className="font-display text-[clamp(1.8rem,3.4vw,2.6rem)] font-semibold leading-tight text-ink">
              {book.title}
            </h1>
            {book.author_visible && book.author && (
              <p className="mt-3 text-[15px] text-ink-soft">{book.author}</p>
            )}

            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              <IsbnNote book={book} />
              {book.language_visible && book.language && (
                <span className="badge text-ink-soft">{book.language}</span>
              )}
            </div>

            <div className="mt-7 rounded-2xl border border-line bg-paper/60 p-5">
              <h2 className="font-display text-[15px] font-semibold text-ink">Product Highlights</h2>
              <dl className="mt-4 grid gap-4 sm:grid-cols-2">
                {book.title_visible && (
                  <div>
                    <dt className="text-[12px] font-medium uppercase tracking-wide text-ink-faint">
                      Book Title
                    </dt>
                    <dd className="mt-1 text-[14px] text-ink">{book.title || NOT_SPECIFIED}</dd>
                  </div>
                )}
                {book.author_visible && (
                  <div>
                    <dt className="text-[12px] font-medium uppercase tracking-wide text-ink-faint">
                      Author
                    </dt>
                    <dd className="mt-1 text-[14px] text-ink">{book.author || NOT_SPECIFIED}</dd>
                  </div>
                )}
                {/* Book Format and Edition are intentionally never shown on the public
                    site, regardless of book_format_visible/edition_visible or whether a
                    real value exists — the values stay in the database and remain
                    editable in Admin; this page just never reads them. */}
                {book.isbn_visible && (
                  <div>
                    <dt className="text-[12px] font-medium uppercase tracking-wide text-ink-faint">
                      ISBN
                    </dt>
                    <dd className="mt-1 text-[14px] text-ink">{isbnHighlightValue(book)}</dd>
                  </div>
                )}
              </dl>
            </div>

            <div className="mt-6 flex items-baseline gap-3">
              {price && (
                <span className="font-display text-3xl font-semibold text-ink">{price}</span>
              )}
              {showStrike && <span className="text-base text-ink-faint line-through">{regular}</span>}
            </div>

            {/* Unlimited-ordering policy: every published book is orderable
                regardless of stock_status/stock_quantity (admin-facing
                inventory bookkeeping only) — this page only ever renders
                for published books, so the buy controls always show. */}
            <div className="mt-8 flex items-center gap-3">
              <div className="flex items-center rounded-full border border-line-2">
                <button
                  type="button"
                  aria-label="Decrease quantity"
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  className="grid h-11 w-11 place-items-center text-ink-soft hover:text-ink"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="w-8 text-center text-[15px] font-semibold text-ink">{qty}</span>
                <button
                  type="button"
                  aria-label="Increase quantity"
                  onClick={() => setQty((q) => q + 1)}
                  className="grid h-11 w-11 place-items-center text-ink-soft hover:text-ink"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  addItem(
                    {
                      bookId: book.id,
                      slug: book.slug,
                      title: book.title,
                      price: book.price,
                      coverImagePath: book.cover_image_path,
                    },
                    qty,
                  )
                  setAdded(true)
                  setTimeout(() => setAdded(false), 1500)
                }}
                className="btn-brand h-12 flex-1 px-7"
              >
                {added ? (
                  <>
                    <Check className="h-4 w-4" /> Added to cart
                  </>
                ) : (
                  'Add to cart'
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setBuyNow({
                    bookId: book.id,
                    slug: book.slug,
                    title: book.title,
                    price: book.price,
                    coverImagePath: book.cover_image_path,
                    quantity: qty,
                  })
                  navigate('/checkout')
                }}
                className="btn-ghost h-12 flex-1 px-7"
              >
                Buy now
              </button>
            </div>

            <div className="mt-3 flex flex-wrap gap-3">
              <Link
                to="/contact#institution"
                className="inline-flex items-center gap-1.5 text-[13.5px] font-medium text-ink-soft hover:text-ink"
              >
                Prefer to contact us directly? <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <p className="mt-3 text-[13px] text-ink-faint">
              Checkout collects your order details only — we don't process payments on this site.
              Our team will confirm availability and arrange payment and delivery.
            </p>

            <p className="mt-9 border-t border-line pt-7 text-[13px] text-ink-faint">
              By ordering you agree to our{' '}
              <Link to="/terms" className="font-medium text-ink-soft underline hover:text-ink">
                Terms &amp; Conditions
              </Link>{' '}
              and{' '}
              <Link to="/privacy" className="font-medium text-ink-soft underline hover:text-ink">
                Privacy Policy
              </Link>
              .
            </p>
          </Reveal>
        </div>
      </Container>
    </section>
  )
}
