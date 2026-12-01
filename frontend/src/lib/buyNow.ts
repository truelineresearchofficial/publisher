/** "Buy now" is a one-shot checkout override: sessionStorage only, consumed
 * (read once, then cleared) by the Checkout page on mount so it never leaks
 * into a later cart-based checkout. It never touches the persistent cart. */

export interface BuyNowItem {
  bookId: string
  slug: string
  title: string
  price: string | null
  coverImagePath: string | null
  quantity: number
}

const STORAGE_KEY = 'tlp_buy_now_v1'

function isBuyNowItem(value: unknown): value is BuyNowItem {
  if (typeof value !== 'object' || value === null) return false
  const v = value as Record<string, unknown>
  return (
    typeof v.bookId === 'string' &&
    typeof v.slug === 'string' &&
    typeof v.title === 'string' &&
    (typeof v.price === 'string' || v.price === null) &&
    (typeof v.coverImagePath === 'string' || v.coverImagePath === null) &&
    typeof v.quantity === 'number' &&
    v.quantity > 0
  )
}

export function setBuyNow(item: BuyNowItem): void {
  if (typeof window === 'undefined') return
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(item))
  } catch {
    /* storage unavailable (private browsing, quota) — buy-now just won't carry over */
  }
}

/** Reads the pending buy-now item without consuming it. */
export function peekBuyNow(): BuyNowItem | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    return isBuyNowItem(parsed) ? parsed : null
  } catch {
    return null
  }
}

export function clearBuyNow(): void {
  if (typeof window === 'undefined') return
  try {
    window.sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    /* storage unavailable */
  }
}

/** Reads and immediately clears the pending buy-now item. */
export function consumeBuyNow(): BuyNowItem | null {
  const item = peekBuyNow()
  clearBuyNow()
  return item
}
