import { useCallback, useEffect, useMemo, useState, type MouseEvent } from 'react'
import { Link } from 'react-router-dom'
import { Check, Loader2, Plus, Search, X } from 'lucide-react'
import { Container, Reveal } from '../lib/ui'
import PageHero from '../components/PageHero'
import { BooksMark } from '../components/HeroMarks'
import { BooksApiError, fetchAllBooks, formatPrice, getCoverUrl, type BookSummary } from '../lib/books'
import { CATEGORIES, matchesCategory, type CategoryKey } from '../lib/bookCategories'
import { useCart } from '../context/CartContext'
import { Seo } from '../lib/seo'

const PAGE_SIZE = 24

/** A book without a cover image (none uploaded, or `cover_visible` off —
 * either way the API already nulls `cover_image_path`) never reaches the
 * public grid at all; see `Bookstore`'s `load()`. */
function hasCoverImage(book: BookSummary): boolean {
  return !!book.cover_image_path
}

/** A card only exists here once it already has a real image, so there's
 * nothing to show in place of one; a failed image load (`onCoverError`)
 * removes the card outright rather than falling back to a placeholder box. */
function BookCard({
  book,
  delay,
  onCoverError,
}: {
  book: BookSummary
  delay: number
  onCoverError: (bookId: string) => void
}) {
  const { addItem } = useCart()
  const [added, setAdded] = useState(false)
  const price = formatPrice(book.price)
  const regular = formatPrice(book.regular_price)
  const showStrike = regular && price && regular !== price

  const handleAddToCart = (e: MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    addItem({
      bookId: book.id,
      slug: book.slug,
      title: book.title,
      price: book.price,
      coverImagePath: book.cover_image_path,
    })
    setAdded(true)
    setTimeout(() => setAdded(false), 1500)
  }

  return (
    <Reveal delay={delay}>
      {/* encodeURIComponent compensates for react-router decoding the path segment once on
          navigation — without it, a slug that's itself literal percent-encoded bytes (e.g.
          Tamil titles, see lib/books.ts) gets decoded into real Unicode text that no longer
          matches the stored slug, and the detail page 404s. */}
      <Link
        to={`/bookstore/${encodeURIComponent(book.slug)}`}
        className="card group flex h-full flex-col overflow-hidden p-5 transition-shadow hover:shadow-card-lg"
      >
        <img
          src={getCoverUrl(book.slug, book.cover_image_path) ?? undefined}
          alt={`Cover of ${book.title}`}
          loading="lazy"
          onError={() => onCoverError(book.id)}
          className="aspect-[3/4] w-full rounded-2xl object-cover"
        />
        <div className="mt-4 flex flex-1 flex-col">
          <h3 className="font-display text-[16px] font-semibold leading-snug text-ink group-hover:text-brand-700">
            {book.title}
          </h3>
          {book.author && (
            <p className="mt-1.5 line-clamp-2 text-[13px] text-ink-soft">{book.author}</p>
          )}
          <div className="mt-auto flex items-baseline gap-2 pt-4">
            {price && <span className="font-display text-[17px] font-semibold text-ink">{price}</span>}
            {showStrike && (
              <span className="text-[13px] text-ink-faint line-through">{regular}</span>
            )}
          </div>
          <button
            type="button"
            onClick={handleAddToCart}
            className="btn-ghost mt-3 h-10 w-full text-[13.5px]"
          >
            {added ? (
              <>
                <Check className="h-3.5 w-3.5" /> Added
              </>
            ) : (
              <>
                <Plus className="h-3.5 w-3.5" /> Add to cart
              </>
            )}
          </button>
        </div>
      </Link>
    </Reveal>
  )
}

/** `title author isbn` plus a digits-only ISBN so hyphens in the query or the stored value never block a match. */
function searchIndex(book: BookSummary): string {
  const isbn = book.isbn ?? ''
  return [book.title, book.author ?? '', isbn, isbn.replace(/[^0-9a-z]/gi, '')]
    .join(' ')
    .toLowerCase()
}

export default function Bookstore() {
  const [allBooks, setAllBooks] = useState<BookSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<'all' | CategoryKey>('all')
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)

  const load = useCallback(async () => {
    const books = await fetchAllBooks()
    setAllBooks(books.filter(hasCoverImage))
  }, [])

  // A cover that 404s at render time (broken file, stale path) is treated
  // the same as never having had one — the card is removed, not replaced
  // with a placeholder.
  const handleCoverError = useCallback((bookId: string) => {
    setAllBooks((prev) => prev.filter((book) => book.id !== bookId))
  }, [])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    load()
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
  }, [load])

  const normalizedQuery = query.trim().toLowerCase()

  const filteredBooks = useMemo(() => {
    return allBooks.filter((book) => {
      if (!matchesCategory(book.slug, category)) return false
      if (normalizedQuery && !searchIndex(book).includes(normalizedQuery)) return false
      return true
    })
  }, [allBooks, category, normalizedQuery])

  // Any filter change restarts pagination at the first page.
  useEffect(() => {
    setVisibleCount(PAGE_SIZE)
  }, [category, normalizedQuery])

  const visibleBooks = filteredBooks.slice(0, visibleCount)
  const hasActiveFilters = category !== 'all' || normalizedQuery !== ''

  const handleResetFilters = () => {
    setQuery('')
    setCategory('all')
  }

  return (
    <>
      <Seo
        title="Bookstore — Academic Books & Conference Proceedings"
        description="Browse Trueline Publisher's bookstore: conference proceedings, engineering, computer science, research, and medical & healthcare titles — edited volumes and monographs with ISBN, authorship and pricing for every title."
        path="/bookstore"
      />
      <PageHero
        eyebrow="Bookstore"
        title="Browse our published books & proceedings."
        intro="Edited volumes, monographs and conference proceedings published by Trueline Publisher — with ISBN, authorship and pricing for every title."
        cta={{ label: 'Propose a book or proceedings', to: '/contact#institution' }}
        art={BooksMark}
      />

      <section className="bg-paper py-20 sm:py-24">
        <Container>
          <p className="text-[13px] text-ink-faint">
            Orders placed here are subject to our{' '}
            <Link to="/terms" className="font-medium text-ink-soft underline hover:text-ink">
              Terms &amp; Conditions
            </Link>{' '}
            and{' '}
            <Link to="/privacy" className="font-medium text-ink-soft underline hover:text-ink">
              Privacy Policy
            </Link>
            .
          </p>

          <Reveal className="mt-6">
            <div className="relative">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-ink-faint" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by title, author, or ISBN"
                aria-label="Search books by title, author, or ISBN"
                className="h-[52px] w-full rounded-2xl border border-line bg-white pl-11 pr-4 text-[15px] text-ink placeholder:text-ink-faint focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
              />
            </div>
          </Reveal>

          <Reveal delay={0.05} className="mt-4 flex flex-wrap items-center gap-2">
            {CATEGORIES.map((c) => {
              const active = category === c.key
              return (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => setCategory(c.key)}
                  className={
                    active
                      ? 'rounded-full bg-ink px-4 py-2 text-[13px] font-semibold text-white transition-colors'
                      : 'rounded-full border border-line bg-white px-4 py-2 text-[13px] font-medium text-ink-soft transition-colors hover:border-ink/30 hover:text-ink'
                  }
                >
                  {c.label}
                </button>
              )
            })}
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1 rounded-full px-3 py-2 text-[13px] font-medium text-brand-700 transition-colors hover:text-brand-600"
              >
                <X className="h-3.5 w-3.5" /> Clear filters
              </button>
            )}
          </Reveal>

          {loading && (
            <div className="mt-10 flex items-center justify-center gap-2 py-16 text-ink-soft">
              <Loader2 className="h-5 w-5 animate-spin" /> Loading books…
            </div>
          )}

          {!loading && error && allBooks.length === 0 && (
            <div className="mt-10 rounded-3xl border border-line bg-canvas p-10 text-center">
              <p className="text-[15px] text-ink-soft">{error}</p>
            </div>
          )}

          {!loading && !error && allBooks.length === 0 && (
            <div className="mt-10 rounded-3xl border border-line bg-canvas p-10 text-center">
              <p className="text-[15px] text-ink-soft">No books are published yet — check back soon.</p>
            </div>
          )}

          {!loading && allBooks.length > 0 && filteredBooks.length === 0 && (
            <div className="mt-10 rounded-3xl border border-line bg-canvas p-10 text-center">
              <p className="text-[15px] text-ink-soft">
                No books match your search. Try a different term or{' '}
                <button type="button" onClick={handleResetFilters} className="font-medium text-brand-700 underline">
                  clear filters
                </button>
                .
              </p>
            </div>
          )}

          {visibleBooks.length > 0 && (
            <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {visibleBooks.map((book, i) => (
                <BookCard
                  key={book.id}
                  book={book}
                  delay={(i % PAGE_SIZE) * 0.03}
                  onCoverError={handleCoverError}
                />
              ))}
            </div>
          )}

          {error && allBooks.length > 0 && (
            <p className="mt-6 text-center text-[13px] text-ink-faint">{error}</p>
          )}

          {visibleBooks.length < filteredBooks.length && (
            <div className="mt-10 flex justify-center">
              <button
                type="button"
                onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}
                className="btn-ghost h-11 px-6"
              >
                Load more
              </button>
            </div>
          )}
        </Container>
      </section>
    </>
  )
}
