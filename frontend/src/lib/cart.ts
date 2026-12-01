/** Client-side cart: localStorage only — no accounts/sessions exist on this
 * site, so this is the entire persistence layer. Prices/stock are cached
 * here for snappy display only; the Cart page re-fetches live book data to
 * reconcile before checkout, and the backend is the sole source of truth
 * for stock/availability/pricing at order-creation time. */

export interface CartItem {
  bookId: string
  slug: string
  title: string
  price: string | null
  coverImagePath: string | null
  quantity: number
}

const STORAGE_KEY = 'tlp_cart_v1'

function isCartItem(value: unknown): value is CartItem {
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

export function loadCart(): CartItem[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(isCartItem)
  } catch {
    return []
  }
}

export function saveCart(items: CartItem[]): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
  } catch {
    /* storage unavailable (private browsing, quota) — cart just won't persist */
  }
}
