import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, BookOpen, Loader2, Minus, Plus, ShoppingCart, Trash2 } from 'lucide-react'
import { Container, Reveal } from '../lib/ui'
import { useCart } from '../context/CartContext'
import { fetchBookBySlug, formatPrice, getCoverUrl, type BookDetail } from '../lib/books'
import type { CartItem } from '../lib/cart'
import { Seo } from '../lib/seo'

// Thin, per-visitor transactional page — never worth ranking, and the
// cart's own contents are never put into any SEO/meta tag.
const CART_SEO = (
  <Seo title="Your Cart" description="Your Trueline Publisher shopping cart." path="/cart" robots="noindex,follow" />
)

interface ReconciledLine {
  item: CartItem
  live: BookDetail | null
  loadFailed: boolean
}

function useReconciledCart(items: CartItem[]) {
  const [lines, setLines] = useState<ReconciledLine[] | null>(null)
  const key = items.map((i) => i.bookId).join(',')

  useEffect(() => {
    if (items.length === 0) {
      setLines([])
      return
    }
    let cancelled = false
    setLines(null)
    Promise.all(
      items.map(async (item) => {
        try {
          const live = await fetchBookBySlug(item.slug)
          return { item, live, loadFailed: false }
        } catch {
          return { item, live: null, loadFailed: true }
        }
      }),
    ).then((result) => {
      if (!cancelled) setLines(result)
    })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  return lines
}

export default function Cart() {
  const { items, setQuantity, removeItem } = useCart()
  const lines = useReconciledCart(items)

  // Unlimited-ordering policy: a published book stays orderable regardless
  // of stock_status/stock_quantity (admin-facing inventory bookkeeping
  // only). The only real "blocking" case left is a line whose book is
  // gone or no longer published — `fetchBookBySlug` 404s for those, same
  // gate the public catalogue already uses.
  const { subtotal, hasBlockingIssue } = useMemo(() => {
    if (!lines) return { subtotal: 0, hasBlockingIssue: false }
    let sum = 0
    let blocking = false
    for (const line of lines) {
      if (!line.live) {
        blocking = true
        continue
      }
      const price = line.live.price ? Number(line.live.price) : 0
      sum += price * line.item.quantity
    }
    return { subtotal: sum, hasBlockingIssue: blocking }
  }, [lines])

  if (items.length === 0) {
    return (
      <section className="grid min-h-[60vh] place-items-center bg-canvas pt-[96px]">
        {CART_SEO}
        <Container className="text-center">
          <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-white">
            <ShoppingCart className="h-7 w-7 text-ink-faint" />
          </div>
          <p className="mt-6 font-display text-2xl font-semibold text-ink">Your cart is empty.</p>
          <Link to="/bookstore" className="btn-brand mt-7 inline-flex h-11 px-6">
            Browse the bookstore
          </Link>
        </Container>
      </section>
    )
  }

  return (
    <section className="bg-canvas pb-20 pt-[112px]">
      {CART_SEO}
      <Container>
        <Reveal>
          <h1 className="font-display text-3xl font-semibold text-ink">Your cart</h1>
        </Reveal>

        {lines === null ? (
          <div className="mt-10 flex items-center justify-center gap-2 py-16 text-ink-soft">
            <Loader2 className="h-5 w-5 animate-spin" /> Checking availability…
          </div>
        ) : (
          <div className="mt-8 grid gap-10 lg:grid-cols-[1fr,340px]">
            <div className="space-y-4">
              {lines.map(({ item, live, loadFailed }) => {
                // Gone or no longer published — the only real "unavailable"
                // case under the unlimited-ordering policy.
                const unavailable = loadFailed || !live
                const price = live ? formatPrice(live.price) : formatPrice(item.price)

                return (
                  <div key={item.bookId} className="card flex gap-4 p-4">
                    {item.coverImagePath ? (
                      <img
                        src={getCoverUrl(item.slug, item.coverImagePath) ?? undefined}
                        alt=""
                        className="h-28 w-20 shrink-0 rounded-xl object-cover"
                      />
                    ) : (
                      <div className="grid h-28 w-20 shrink-0 place-items-center rounded-xl bg-canvas">
                        <BookOpen className="h-6 w-6 text-ink-faint" />
                      </div>
                    )}
                    <div className="flex flex-1 flex-col">
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          to={`/bookstore/${encodeURIComponent(item.slug)}`}
                          className="font-display text-[15px] font-semibold leading-snug text-ink hover:text-brand-700"
                        >
                          {item.title}
                        </Link>
                        <button
                          type="button"
                          onClick={() => removeItem(item.bookId)}
                          aria-label={`Remove ${item.title} from cart`}
                          className="shrink-0 rounded-full p-1.5 text-ink-faint hover:bg-canvas hover:text-ink"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      {unavailable ? (
                        <p className="mt-2 flex items-center gap-1.5 text-[13px] font-medium text-amber-600">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          No longer available — please remove this item.
                        </p>
                      ) : (
                        <div className="mt-auto flex items-center justify-between pt-3">
                          <div className="flex items-center rounded-full border border-line-2">
                            <button
                              type="button"
                              aria-label="Decrease quantity"
                              onClick={() => setQuantity(item.bookId, item.quantity - 1)}
                              className="grid h-9 w-9 place-items-center text-ink-soft hover:text-ink"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="w-7 text-center text-[14px] font-semibold text-ink">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              aria-label="Increase quantity"
                              onClick={() => setQuantity(item.bookId, item.quantity + 1)}
                              className="grid h-9 w-9 place-items-center text-ink-soft hover:text-ink"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          {price && (
                            <span className="font-display text-[15px] font-semibold text-ink">
                              {price} <span className="text-[12px] font-normal text-ink-faint">each</span>
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>

            <Reveal delay={0.05}>
              <div className="card sticky top-28 p-6">
                <h2 className="font-display text-lg font-semibold text-ink">Order summary</h2>
                <div className="mt-4 flex items-center justify-between text-[14px] text-ink-soft">
                  <span>Subtotal</span>
                  <span className="font-medium text-ink">{formatPrice(subtotal.toFixed(2))}</span>
                </div>
                <div className="mt-2 flex items-center justify-between border-t border-line pt-3 text-[15px] font-semibold text-ink">
                  <span>Total</span>
                  <span>{formatPrice(subtotal.toFixed(2))}</span>
                </div>
                {hasBlockingIssue && (
                  <p className="mt-3 flex items-start gap-1.5 text-[12.5px] text-amber-600">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    Resolve the items flagged above before checking out.
                  </p>
                )}
                <Link
                  to="/checkout"
                  aria-disabled={hasBlockingIssue}
                  onClick={(e) => hasBlockingIssue && e.preventDefault()}
                  className={`btn-brand mt-5 h-12 w-full ${hasBlockingIssue ? 'pointer-events-none opacity-50' : ''}`}
                >
                  Proceed to checkout
                </Link>
                <p className="mt-3 text-center text-[12px] text-ink-faint">
                  We don't process payments on this site.
                </p>
              </div>
            </Reveal>
          </div>
        )}
      </Container>
    </section>
  )
}
