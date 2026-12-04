import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import BookDetailPage from './BookDetailPage'
import { CartProvider } from '../context/CartContext'
import { loadCart } from '../lib/cart'
import { peekBuyNow, clearBuyNow } from '../lib/buyNow'

const ALL_VISIBLE = {
  title_visible: true,
  author_visible: true,
  book_format_visible: true,
  edition_visible: true,
  isbn_visible: true,
  language_visible: true,
  cover_visible: true,
}

const BOOK = {
  ...ALL_VISIBLE,
  id: '11111111-1111-1111-1111-111111111111',
  title: 'Advances in Testing',
  slug: 'advances-in-testing',
  author: 'Dr. Jane Author',
  price: '499.00',
  regular_price: '599.00',
  stock_status: 'instock',
  stock_quantity: 10,
  cover_image_path: null,
  published_at: '2024-03-15',
  isbn: '978-3-16-148410-0',
  isbn_formatted: '978-3-16-148410-0',
  isbn_match_confidence: 'exact',
  isbn_verification: 'verified',
  language: 'English',
  edition: null,
  book_format: null,
  description_html: '<p>A book about testing.</p>',
  source_url: null,
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/bookstore/advances-in-testing']}>
      <CartProvider>
        <Routes>
          <Route path="/bookstore/:slug" element={<BookDetailPage />} />
          <Route path="/checkout" element={<div>Checkout page stub</div>} />
        </Routes>
      </CartProvider>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  window.localStorage.clear()
  clearBuyNow()
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => BOOK }))
})

afterEach(() => {
  vi.restoreAllMocks()
  window.localStorage.clear()
  clearBuyNow()
})

const SEYYUL_THIRATTU = {
  ...ALL_VISIBLE,
  id: '8a613193-1317-4143-80ea-37f719c538b1',
  title: 'செய்யுள் திரட்டு',
  slug: '%e0%ae%9a%e0%af%86%e0%ae%af%e0%af%8d%e0%ae%af%e0%af%81%e0%ae%b3%e0%af%8d-%e0%ae%a4%e0%ae%bf%e0%ae%b0%e0%ae%9f%e0%af%8d%e0%ae%9f%e0%af%81',
  author: 'Dr. Sr. B. Regina',
  price: '309.00',
  regular_price: '360.00',
  stock_status: 'instock',
  stock_quantity: 0,
  cover_image_path:
    '/books/%e0%ae%9a%e0%af%86%e0%ae%af%e0%af%8d%e0%ae%af%e0%af%81%e0%ae%b3%e0%af%8d-%e0%ae%a4%e0%ae%bf%e0%ae%b0%e0%ae%9f%e0%af%8d%e0%ae%9f%e0%af%81.jpg',
  published_at: '2023-09-26',
  isbn: '978-93-91977-08-5',
  isbn_formatted: '978-93-91977-08-5',
  isbn_match_confidence: 'exact',
  isbn_verification: 'verified',
  language: 'Tamil',
  edition: null,
  book_format: null,
  description_html: null,
  source_url: null,
}

describe('BookDetailPage — செய்யுள் திரட்டு cover override', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => SEYYUL_THIRATTU }))
  })

  it('renders the overridden mockup cover, not the original cover_image_path, for this one book', async () => {
    render(
      <MemoryRouter initialEntries={[`/bookstore/${SEYYUL_THIRATTU.slug}`]}>
        <CartProvider>
          <Routes>
            <Route path="/bookstore/:slug" element={<BookDetailPage />} />
          </Routes>
        </CartProvider>
      </MemoryRouter>,
    )

    await waitFor(() => expect(screen.getByRole('heading', { name: 'செய்யுள் திரட்டு' })).toBeInTheDocument())

    const img = screen.getByAltText('Cover of செய்யுள் திரட்டு') as HTMLImageElement
    expect(img.src).toContain('/books/mockups/seyyul-thirattu.jpg')
    expect(img.src).not.toContain('%25e0%25ae%259a') // not the original cover_image_path, re-encoded
  })
})

const INTEGRATED_ERGONOMICS = {
  ...ALL_VISIBLE,
  id: '2fab7484-37f3-4202-a27f-050583222584',
  title: 'Integrated Ergonomics for Physiotherapist’s Healing Through Design',
  slug: 'integrated-ergonomics-for-physiotherapists-healing-through-design',
  author: null,
  price: '400.00',
  regular_price: '500.00',
  stock_status: 'instock',
  stock_quantity: 0,
  cover_image_path: '/books/integrated-ergonomics-for-physiotherapists-healing-through-design.jpeg',
  published_at: null,
  isbn: null,
  isbn_formatted: null,
  isbn_match_confidence: null,
  isbn_verification: 'missing',
  language: null,
  edition: null,
  book_format: null,
  description_html: null,
  source_url: null,
}

describe('BookDetailPage — Integrated Ergonomics cover override', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => INTEGRATED_ERGONOMICS }))
  })

  it('renders the overridden 3D mockup cover, not the original cover_image_path, for this one book', async () => {
    render(
      <MemoryRouter initialEntries={[`/bookstore/${INTEGRATED_ERGONOMICS.slug}`]}>
        <CartProvider>
          <Routes>
            <Route path="/bookstore/:slug" element={<BookDetailPage />} />
          </Routes>
        </CartProvider>
      </MemoryRouter>,
    )

    await waitFor(() =>
      expect(
        screen.getByRole('heading', { name: INTEGRATED_ERGONOMICS.title }),
      ).toBeInTheDocument(),
    )

    const img = screen.getByAltText(`Cover of ${INTEGRATED_ERGONOMICS.title}`) as HTMLImageElement
    expect(img.src).toContain(
      '/books/mockups/integrated-ergonomics-for-physiotherapists-healing-through-design.png',
    )
    expect(img.src).not.toContain('integrated-ergonomics-for-physiotherapists-healing-through-design.jpeg')
  })
})

describe('BookDetailPage', () => {
  it('does not render a "Published" badge, even though published_at is set', async () => {
    renderPage()
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Advances in Testing' })).toBeInTheDocument())
    expect(screen.queryByText(/Published/)).not.toBeInTheDocument()
  })

  it('renders Product Highlights with existing metadata, and never a Book Format or Edition row', async () => {
    renderPage()
    await waitFor(() => expect(screen.getByText('Product Highlights')).toBeInTheDocument())

    expect(screen.getByText('Book Title')).toBeInTheDocument()
    expect(screen.getAllByText('Advances in Testing').length).toBeGreaterThan(0)
    expect(screen.getByText('Author')).toBeInTheDocument()
    expect(screen.getAllByText('Dr. Jane Author').length).toBeGreaterThan(0)
    expect(screen.queryByText('Book Format')).not.toBeInTheDocument()
    expect(screen.queryByText('Edition')).not.toBeInTheDocument()
    expect(screen.getByText('ISBN', { selector: 'dt' })).toBeInTheDocument()
    // book_format and edition are both null on this fixture, but they must never
    // render as "Not specified" either — the rows themselves are gone.
    expect(screen.queryByText('Not specified')).not.toBeInTheDocument()
    // isbn_verification: 'verified' -> standard hyphenated ISBN-13, no caveat.
    expect(screen.getByText('978-3-16-148410-0')).toBeInTheDocument()
  })

  it('never renders the old long-form description_html', async () => {
    renderPage()
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Advances in Testing' })).toBeInTheDocument())
    expect(screen.queryByText('A book about testing.')).not.toBeInTheDocument()
  })

  it('links to Terms & Conditions and Privacy Policy', async () => {
    renderPage()
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Advances in Testing' })).toBeInTheDocument())
    expect(screen.getByRole('link', { name: 'Terms & Conditions' })).toHaveAttribute('href', '/terms')
    expect(screen.getByRole('link', { name: 'Privacy Policy' })).toHaveAttribute('href', '/privacy')
  })

  it('renders Add to cart and Buy now side by side, and Add to cart uses the existing cart', async () => {
    renderPage()
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Advances in Testing' })).toBeInTheDocument())

    const addButton = screen.getByRole('button', { name: /add to cart/i })
    const buyButton = screen.getByRole('button', { name: /buy now/i })
    expect(addButton.parentElement).toBe(buyButton.parentElement)

    await userEvent.click(addButton)

    const cart = loadCart()
    expect(cart).toHaveLength(1)
    expect(cart[0]).toMatchObject({ bookId: BOOK.id, quantity: 1 })
  })

  it('Buy now goes straight to checkout with only the selected book/quantity, without touching the persistent cart', async () => {
    renderPage()
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Advances in Testing' })).toBeInTheDocument())

    // Increase quantity to 3 before buying.
    await userEvent.click(screen.getByLabelText('Increase quantity'))
    await userEvent.click(screen.getByLabelText('Increase quantity'))

    await userEvent.click(screen.getByRole('button', { name: /buy now/i }))

    await waitFor(() => expect(screen.getByText('Checkout page stub')).toBeInTheDocument())

    const pending = peekBuyNow()
    expect(pending).toMatchObject({ bookId: BOOK.id, slug: BOOK.slug, quantity: 3 })

    // The persistent cart must remain untouched by Buy now.
    expect(loadCart()).toEqual([])
  })
})

const NEW_BOOKS = [
  {
    ...ALL_VISIBLE,
    id: '2497ca5b-12b1-40c1-98a5-db14192a2fda',
    title: 'Clinical Research Engineering: Designing Reliable, Ethical, and Intelligent Clinical Trial Systems',
    slug: 'clinical-research-engineering',
    author: 'Dr. Najmudeen Sulthan',
    price: '599.00',
    regular_price: '599.00',
    stock_status: 'outofstock',
    stock_quantity: 0,
    cover_image_path: '/books/clinical-research-engineering.jpg',
    published_at: null,
    isbn: '9788168776203',
    isbn_formatted: '978-81-687-7620-3',
    isbn_match_confidence: 'exact',
    isbn_verification: 'verified',
    language: 'English',
    edition: null,
    book_format: null,
    description_html: '<p>Clinical research is too important to be left to fragmented processes...</p>',
    source_url: null,
  },
  {
    ...ALL_VISIBLE,
    id: '7c533f0e-e5be-4436-b262-f4fcec29453d',
    title: 'Electron Devices',
    slug: 'electron-devices',
    author: 'Suganya M, Prabakaran B, Indira Subramaniam, Bhuvana P.T',
    price: '399.00',
    regular_price: '399.00',
    stock_status: 'outofstock',
    stock_quantity: 0,
    cover_image_path: '/books/electron-devices.jpg',
    published_at: null,
    isbn: '9788168776210',
    isbn_formatted: '978-81-687-7621-0',
    isbn_match_confidence: 'exact',
    isbn_verification: 'verified',
    language: 'English',
    edition: null,
    book_format: null,
    description_html: null,
    source_url: null,
  },
] as const

describe.each(NEW_BOOKS)('BookDetailPage — new book $title', (book) => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => book }))
  })

  it('renders the 3D mockup cover, correct price, and Add to cart/Buy now even though outofstock (unlimited-ordering policy)', async () => {
    render(
      <MemoryRouter initialEntries={[`/bookstore/${book.slug}`]}>
        <CartProvider>
          <Routes>
            <Route path="/bookstore/:slug" element={<BookDetailPage />} />
          </Routes>
        </CartProvider>
      </MemoryRouter>,
    )

    await waitFor(() => expect(screen.getByRole('heading', { name: book.title })).toBeInTheDocument())

    const img = screen.getByAltText(`Cover of ${book.title}`) as HTMLImageElement
    expect(img.src).toContain(`/books/mockups/${book.slug}.png`)

    expect(screen.queryByText('Out of stock')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /add to cart/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /buy now/i })).toBeInTheDocument()
  })
})

const UNRESOLVED_ISBN_BOOK = {
  ...BOOK,
  id: '33333333-3333-3333-3333-333333333333',
  slug: 'unresolved-isbn-book',
  isbn: '978-93-91977-24-5',
  isbn_formatted: '978-93-91977-24-5',
  isbn_match_confidence: 'fuzzy',
  isbn_verification: 'unresolved',
}

describe('BookDetailPage — unresolved ISBN', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => UNRESOLVED_ISBN_BOOK }))
  })

  it('never shows a verification caveat, even for a fuzzy/duplicate-assigned ISBN — only the ISBN number itself', async () => {
    render(
      <MemoryRouter initialEntries={[`/bookstore/${UNRESOLVED_ISBN_BOOK.slug}`]}>
        <CartProvider>
          <Routes>
            <Route path="/bookstore/:slug" element={<BookDetailPage />} />
          </Routes>
        </CartProvider>
      </MemoryRouter>,
    )

    await waitFor(() => expect(screen.getByRole('heading', { name: 'Advances in Testing' })).toBeInTheDocument())

    expect(screen.queryByText(/needs verification/i)).not.toBeInTheDocument()
    expect(screen.getAllByText(UNRESOLVED_ISBN_BOOK.isbn_formatted).length).toBeGreaterThan(0)
  })
})

const MISSING_ISBN_BOOK = {
  ...BOOK,
  id: '44444444-4444-4444-4444-444444444444',
  slug: 'missing-isbn-book',
  isbn: null,
  isbn_formatted: null,
  isbn_match_confidence: 'none',
  isbn_verification: 'missing',
}

describe('BookDetailPage — missing ISBN', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => MISSING_ISBN_BOOK }))
  })

  it('shows "Not specified" in Product Highlights and "ISBN pending" in the badge, never a fabricated ISBN', async () => {
    render(
      <MemoryRouter initialEntries={[`/bookstore/${MISSING_ISBN_BOOK.slug}`]}>
        <CartProvider>
          <Routes>
            <Route path="/bookstore/:slug" element={<BookDetailPage />} />
          </Routes>
        </CartProvider>
      </MemoryRouter>,
    )

    await waitFor(() => expect(screen.getByRole('heading', { name: 'Advances in Testing' })).toBeInTheDocument())

    expect(screen.getByText('ISBN pending')).toBeInTheDocument()
    // Only the ISBN row's "Not specified" remains — Book Format/Edition never render.
    expect(screen.getAllByText('Not specified')).toHaveLength(1)
  })
})

const FORMAT_AND_EDITION_BOOK = {
  ...BOOK,
  id: '55555555-5555-5555-5555-555555555555',
  slug: 'format-and-edition-book',
  edition: 'Second Edition',
  book_format: 'Hardcover',
}

describe('BookDetailPage — Book Format and Edition are hidden on the public site', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => FORMAT_AND_EDITION_BOOK }))
  })

  it('never renders Book Format or Edition, even when populated and visible=true', async () => {
    render(
      <MemoryRouter initialEntries={[`/bookstore/${FORMAT_AND_EDITION_BOOK.slug}`]}>
        <CartProvider>
          <Routes>
            <Route path="/bookstore/:slug" element={<BookDetailPage />} />
          </Routes>
        </CartProvider>
      </MemoryRouter>,
    )

    await waitFor(() => expect(screen.getByRole('heading', { name: 'Advances in Testing' })).toBeInTheDocument())

    expect(screen.queryByText('Book Format')).not.toBeInTheDocument()
    expect(screen.queryByText('Hardcover')).not.toBeInTheDocument()
    expect(screen.queryByText('Edition')).not.toBeInTheDocument()
    expect(screen.queryByText('Second Edition')).not.toBeInTheDocument()
    // Everything else on Product Highlights is unaffected.
    expect(screen.getByText('ISBN', { selector: 'dt' })).toBeInTheDocument()
    expect(screen.getByText('Author', { selector: 'dt' })).toBeInTheDocument()
  })

  it('still never renders them when book_format_visible/edition_visible are explicitly false', async () => {
    const book = { ...FORMAT_AND_EDITION_BOOK, book_format_visible: false, edition_visible: false }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => book }))

    render(
      <MemoryRouter initialEntries={[`/bookstore/${book.slug}`]}>
        <CartProvider>
          <Routes>
            <Route path="/bookstore/:slug" element={<BookDetailPage />} />
          </Routes>
        </CartProvider>
      </MemoryRouter>,
    )

    await waitFor(() => expect(screen.getByRole('heading', { name: 'Advances in Testing' })).toBeInTheDocument())

    expect(screen.queryByText('Book Format')).not.toBeInTheDocument()
    expect(screen.queryByText('Edition')).not.toBeInTheDocument()
  })
})

describe('BookDetailPage — per-field visibility', () => {
  it('hides only the ISBN (badge and Highlights row) when isbn_visible is false', async () => {
    const book = { ...BOOK, isbn_visible: false }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => book }))

    render(
      <MemoryRouter initialEntries={[`/bookstore/${book.slug}`]}>
        <CartProvider>
          <Routes>
            <Route path="/bookstore/:slug" element={<BookDetailPage />} />
          </Routes>
        </CartProvider>
      </MemoryRouter>,
    )
    await waitFor(() => expect(screen.getByRole('heading', { name: book.title })).toBeInTheDocument())

    expect(screen.queryByText('ISBN pending')).not.toBeInTheDocument()
    expect(screen.queryByText(/978-3-16-148410-0/)).not.toBeInTheDocument()
    expect(screen.queryByText('ISBN', { selector: 'dt' })).not.toBeInTheDocument()
    // everything else stays
    expect(screen.getAllByText('Dr. Jane Author').length).toBeGreaterThan(0)
    expect(screen.getByText('Author', { selector: 'dt' })).toBeInTheDocument()
  })

  it('hides only the author (subtitle and Highlights row) when author_visible is false', async () => {
    const book = { ...BOOK, author_visible: false }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => book }))

    render(
      <MemoryRouter initialEntries={[`/bookstore/${book.slug}`]}>
        <CartProvider>
          <Routes>
            <Route path="/bookstore/:slug" element={<BookDetailPage />} />
          </Routes>
        </CartProvider>
      </MemoryRouter>,
    )
    await waitFor(() => expect(screen.getByRole('heading', { name: book.title })).toBeInTheDocument())

    expect(screen.queryByText('Dr. Jane Author')).not.toBeInTheDocument()
    expect(screen.queryByText('Author', { selector: 'dt' })).not.toBeInTheDocument()
    // everything else stays
    expect(screen.getByText('978-3-16-148410-0')).toBeInTheDocument()
  })

  it('shows the cover placeholder (not the real cover) when cover_visible is false', async () => {
    const book = { ...BOOK, cover_image_path: '/books/advances-in-testing.jpg', cover_visible: false }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => book }))

    render(
      <MemoryRouter initialEntries={[`/bookstore/${book.slug}`]}>
        <CartProvider>
          <Routes>
            <Route path="/bookstore/:slug" element={<BookDetailPage />} />
          </Routes>
        </CartProvider>
      </MemoryRouter>,
    )
    await waitFor(() => expect(screen.getByRole('heading', { name: book.title })).toBeInTheDocument())

    expect(screen.queryByAltText(`Cover of ${book.title}`)).not.toBeInTheDocument()
  })

  it('hides only the Book Title row in Product Highlights when title_visible is false — the page heading stays', async () => {
    const book = { ...BOOK, title_visible: false }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => book }))

    render(
      <MemoryRouter initialEntries={[`/bookstore/${book.slug}`]}>
        <CartProvider>
          <Routes>
            <Route path="/bookstore/:slug" element={<BookDetailPage />} />
          </Routes>
        </CartProvider>
      </MemoryRouter>,
    )

    // The real page heading is always present, regardless of title_visible.
    await waitFor(() => expect(screen.getByRole('heading', { name: book.title })).toBeInTheDocument())
    expect(screen.queryByText('Book Title', { selector: 'dt' })).not.toBeInTheDocument()
  })
})
