import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import Cart from './Cart'
import { CartProvider } from '../context/CartContext'
import type { CartItem } from '../lib/cart'

const STORAGE_KEY = 'tlp_cart_v1'

const ALL_VISIBLE = {
  title_visible: true,
  author_visible: true,
  book_format_visible: true,
  edition_visible: true,
  isbn_visible: true,
  language_visible: true,
  cover_visible: true,
}

function seedCart(items: CartItem[]) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
}

function renderCart() {
  return render(
    <MemoryRouter>
      <CartProvider>
        <Cart />
      </CartProvider>
    </MemoryRouter>,
  )
}

afterEach(() => {
  vi.restoreAllMocks()
  window.localStorage.clear()
})

beforeEach(() => {
  window.localStorage.clear()
})

describe('Cart — unlimited-ordering policy', () => {
  it('allows a published, zero-stock, outofstock book to proceed to checkout with no stock warning', async () => {
    seedCart([
      {
        bookId: '11111111-1111-1111-1111-111111111111',
        slug: 'zero-stock-book',
        title: 'Zero Stock Book',
        price: '259.00',
        coverImagePath: null,
        quantity: 3,
      },
    ])

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          ...ALL_VISIBLE,
          id: '11111111-1111-1111-1111-111111111111',
          title: 'Zero Stock Book',
          slug: 'zero-stock-book',
          author: 'Dr. Someone',
          price: '259.00',
          regular_price: '259.00',
          stock_status: 'outofstock',
          stock_quantity: 0,
          cover_image_path: null,
          published_at: '2024-01-01',
          isbn: null,
          isbn_match_confidence: null,
          isbn_verification: 'missing',
          language: null,
          edition: null,
          book_format: null,
          description_html: null,
          source_url: null,
        }),
      }),
    )

    renderCart()

    await waitFor(() => expect(screen.getByText('Zero Stock Book')).toBeInTheDocument())

    // No stock-based warning or unavailable message.
    expect(screen.queryByText(/left — please lower the quantity/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/no longer available/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/currently unavailable/i)).not.toBeInTheDocument()

    // Full requested quantity (3) counted toward the subtotal/total, not capped at 0.
    expect(screen.getAllByText('₹777').length).toBeGreaterThan(0) // 259 * 3

    // Quantity can still be increased — no stock-based cap.
    const increaseButton = screen.getByLabelText('Increase quantity')
    expect(increaseButton).toBeEnabled()

    // Checkout is not blocked.
    const checkoutLink = screen.getByRole('link', { name: /proceed to checkout/i })
    expect(checkoutLink).not.toHaveAttribute('aria-disabled', 'true')
  })

  it('encodes a literal percent-encoded Tamil slug in the item link so it round-trips back to the exact stored slug, not decoded Unicode text', async () => {
    const tamilSlug =
      '%e0%ae%9a%e0%af%86%e0%ae%af%e0%af%8d%e0%ae%af%e0%af%81%e0%ae%b3%e0%af%8d-%e0%ae%a4%e0%ae%bf%e0%ae%b0%e0%ae%9f%e0%af%8d%e0%ae%9f%e0%af%81'
    seedCart([
      {
        bookId: '8a613193-1317-4143-80ea-37f719c538b1',
        slug: tamilSlug,
        title: 'செய்யுள் திரட்டு',
        price: '309.00',
        coverImagePath: null,
        quantity: 1,
      },
    ])

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          ...ALL_VISIBLE,
          id: '8a613193-1317-4143-80ea-37f719c538b1',
          title: 'செய்யுள் திரட்டு',
          slug: tamilSlug,
          author: 'Dr. Sr. B. Regina',
          price: '309.00',
          regular_price: '360.00',
          stock_status: 'instock',
          stock_quantity: 0,
          cover_image_path: null,
          published_at: '2023-09-26',
          isbn: '9789391977085',
          isbn_match_confidence: 'exact',
          isbn_verification: 'verified',
          language: 'Tamil',
          edition: null,
          book_format: null,
          description_html: null,
          source_url: null,
        }),
      }),
    )

    renderCart()

    await waitFor(() => expect(screen.getByText('செய்யுள் திரட்டு')).toBeInTheDocument())

    const link = screen.getByRole('link', { name: 'செய்யுள் திரட்டு' })
    const href = link.getAttribute('href')
    expect(href).toBe(`/bookstore/${encodeURIComponent(tamilSlug)}`)
    expect(decodeURIComponent(href!.replace('/bookstore/', ''))).toBe(tamilSlug)
  })

  it('still blocks checkout and flags an unpublished/removed book as unavailable', async () => {
    seedCart([
      {
        bookId: '22222222-2222-2222-2222-222222222222',
        slug: 'gone-book',
        title: 'Gone Book',
        price: '100.00',
        coverImagePath: null,
        quantity: 1,
      },
    ])

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: false, status: 404, json: async () => ({}) }),
    )

    renderCart()

    await waitFor(() => expect(screen.getByText('Gone Book')).toBeInTheDocument())

    expect(screen.getByText(/no longer available — please remove this item/i)).toBeInTheDocument()

    const checkoutLink = screen.getByRole('link', { name: /proceed to checkout/i })
    expect(checkoutLink).toHaveAttribute('aria-disabled', 'true')
  })
})
