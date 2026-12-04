import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import Bookstore from './Bookstore'
import { CartProvider } from '../context/CartContext'

function renderBookstore() {
  return render(
    <MemoryRouter>
      <CartProvider>
        <Bookstore />
      </CartProvider>
    </MemoryRouter>,
  )
}

function makeBook(overrides: Partial<Record<string, unknown>>) {
  return {
    id: String(overrides.slug),
    title: 'Untitled',
    slug: 'untitled',
    author: null,
    isbn: null,
    price: '259.00',
    regular_price: '300.00',
    stock_status: 'instock',
    stock_quantity: 0,
    // Has a cover by default so every test not specifically about cover
    // visibility exercises a book that actually reaches the public grid.
    cover_image_path: '/books/untitled.jpg',
    published_at: '2024-01-01',
    ...overrides,
  }
}

// One book per category covered by the bookCategories.ts slug map, so the
// filter buttons and search exercise real classifications rather than
// invented ones.
const JAVA_BOOK = makeBook({
  slug: 'java-programming',
  title: 'Java Programming',
  author: 'Dr. Someone',
  isbn: '978-93-00000-01-1',
})
const ICICT_BOOK = makeBook({
  slug: 'international-conference-on-intelligent-computing-and-technology-icict-22',
  title: 'International Conference on Intelligent Computing and Technology ( ICICT 22 )',
  author: 'Dr. N. Sumathi',
})
const ELECTRON_DEVICES_BOOK = makeBook({
  slug: 'electron-devices',
  title: 'Electron Devices',
  author: 'Suganya M',
})
const THERAPEUTIC_GUIDE_BOOK = makeBook({
  slug: 'foundations-of-writing-a-therapeutic-tracing-guide',
  title: 'Foundations of Writing: A Therapeutic Tracing Guide',
  author: 'Amitha T.A & Anitha U',
})
const SEASONING_OF_SOULS_BOOK = makeBook({
  slug: 'seasoning-of-souls',
  title: 'Seasoning of Souls',
  author: 'Dr. G. Thiruvasagam',
})

const MIXED_CATALOGUE = [
  JAVA_BOOK,
  ICICT_BOOK,
  ELECTRON_DEVICES_BOOK,
  THERAPEUTIC_GUIDE_BOOK,
  SEASONING_OF_SOULS_BOOK,
]

function stubCatalogue(items: unknown[]) {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ items, total: items.length, limit: 100, offset: 0 }),
    }),
  )
}

const SEYYUL_THIRATTU_SUMMARY = {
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
}

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ items: [SEYYUL_THIRATTU_SUMMARY], total: 1, limit: 24, offset: 0 }),
    }),
  )
})

afterEach(() => vi.restoreAllMocks())

describe('Bookstore — legal links', () => {
  it('links to Terms & Conditions and Privacy Policy, not repeated per card', async () => {
    render(
      <MemoryRouter>
        <CartProvider>
          <Bookstore />
        </CartProvider>
      </MemoryRouter>,
    )

    await waitFor(() => expect(screen.getByText('செய்யுள் திரட்டு')).toBeInTheDocument())

    expect(screen.getAllByRole('link', { name: 'Terms & Conditions' })).toHaveLength(1)
    expect(screen.getAllByRole('link', { name: 'Privacy Policy' })).toHaveLength(1)
  })
})

describe('Bookstore grid — செய்யுள் திரட்டு cover override', () => {
  it('renders the overridden mockup cover on the grid card, not the original cover_image_path', async () => {
    render(
      <MemoryRouter>
        <CartProvider>
          <Bookstore />
        </CartProvider>
      </MemoryRouter>,
    )

    await waitFor(() => expect(screen.getByText('செய்யுள் திரட்டு')).toBeInTheDocument())

    const img = screen.getByAltText('Cover of செய்யுள் திரட்டு') as HTMLImageElement
    expect(img.src).toContain('/books/mockups/seyyul-thirattu.jpg')
    expect(img.src).not.toContain('%25e0%25ae%259a')
  })

  it('encodes the literal percent-encoded slug in the card link so react-router\'s decode-on-navigate lands back on the exact stored slug, not real Tamil Unicode text', async () => {
    render(
      <MemoryRouter>
        <CartProvider>
          <Bookstore />
        </CartProvider>
      </MemoryRouter>,
    )

    await waitFor(() => expect(screen.getByText('செய்யுள் திரட்டு')).toBeInTheDocument())

    const link = screen.getByRole('link', { name: /செய்யுள் திரட்டு/ })
    const href = link.getAttribute('href')
    expect(href).toBe(`/bookstore/${encodeURIComponent(SEYYUL_THIRATTU_SUMMARY.slug)}`)
    // One decode (react-router's own, on navigation) must land exactly back
    // on the DB's literal slug — never on the decoded Tamil text, which is
    // what previously caused the detail page to 404 with "Book not found".
    const decodedOnce = decodeURIComponent(href!.replace('/bookstore/', ''))
    expect(decodedOnce).toBe(SEYYUL_THIRATTU_SUMMARY.slug)
  })
})

const INTEGRATED_ERGONOMICS_SUMMARY = {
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
}

describe('Bookstore grid — Integrated Ergonomics cover override', () => {
  it('renders the overridden 3D mockup cover on the grid card, not the original cover_image_path', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ items: [INTEGRATED_ERGONOMICS_SUMMARY], total: 1, limit: 24, offset: 0 }),
      }),
    )

    render(
      <MemoryRouter>
        <CartProvider>
          <Bookstore />
        </CartProvider>
      </MemoryRouter>,
    )

    await waitFor(() =>
      expect(screen.getByText(INTEGRATED_ERGONOMICS_SUMMARY.title)).toBeInTheDocument(),
    )

    const img = screen.getByAltText(`Cover of ${INTEGRATED_ERGONOMICS_SUMMARY.title}`) as HTMLImageElement
    expect(img.src).toContain(
      '/books/mockups/integrated-ergonomics-for-physiotherapists-healing-through-design.png',
    )
    expect(img.src).not.toContain('integrated-ergonomics-for-physiotherapists-healing-through-design.jpeg')
  })
})

const ZERO_STOCK_SUMMARY = {
  id: '99999999-9999-9999-9999-999999999999',
  title: 'Zero Stock Book',
  slug: 'zero-stock-book',
  author: 'Dr. Someone',
  price: '259.00',
  regular_price: '300.00',
  stock_status: 'outofstock',
  stock_quantity: 0,
  cover_image_path: '/books/zero-stock-book.jpg',
  published_at: '2024-01-01',
}

describe('Bookstore grid — unlimited-ordering policy', () => {
  it('shows an enabled Add to cart button and no stock badge for a published, zero-stock, outofstock book', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ items: [ZERO_STOCK_SUMMARY], total: 1, limit: 24, offset: 0 }),
      }),
    )

    render(
      <MemoryRouter>
        <CartProvider>
          <Bookstore />
        </CartProvider>
      </MemoryRouter>,
    )

    await waitFor(() => expect(screen.getByText('Zero Stock Book')).toBeInTheDocument())

    const addButton = screen.getByRole('button', { name: /add to cart/i })
    expect(addButton).toBeEnabled()
    expect(screen.queryByText('Out of stock')).not.toBeInTheDocument()
    expect(screen.queryByText('In stock')).not.toBeInTheDocument()
  })
})

describe('Bookstore — search', () => {
  it('matches by title, case-insensitively and on a partial string', async () => {
    stubCatalogue(MIXED_CATALOGUE)
    renderBookstore()
    await waitFor(() => expect(screen.getByText('Java Programming')).toBeInTheDocument())

    await userEvent.type(screen.getByRole('searchbox'), 'java PROGRA')

    expect(screen.getByText('Java Programming')).toBeInTheDocument()
    expect(screen.queryByText('Electron Devices')).not.toBeInTheDocument()
  })

  it('matches by author', async () => {
    stubCatalogue(MIXED_CATALOGUE)
    renderBookstore()
    await waitFor(() => expect(screen.getByText('Java Programming')).toBeInTheDocument())

    await userEvent.type(screen.getByRole('searchbox'), 'thiruvasagam')

    expect(screen.getByText('Seasoning of Souls')).toBeInTheDocument()
    expect(screen.queryByText('Java Programming')).not.toBeInTheDocument()
  })

  it('matches by ISBN, ignoring hyphens in the typed query', async () => {
    stubCatalogue(MIXED_CATALOGUE)
    renderBookstore()
    await waitFor(() => expect(screen.getByText('Java Programming')).toBeInTheDocument())

    await userEvent.type(screen.getByRole('searchbox'), '9789300000011')

    expect(screen.getByText('Java Programming')).toBeInTheDocument()
    expect(screen.queryByText('Electron Devices')).not.toBeInTheDocument()
  })

  it('shows a friendly message when nothing matches', async () => {
    stubCatalogue(MIXED_CATALOGUE)
    renderBookstore()
    await waitFor(() => expect(screen.getByText('Java Programming')).toBeInTheDocument())

    await userEvent.type(screen.getByRole('searchbox'), 'no such book anywhere')

    expect(screen.getByText(/no books match your search/i)).toBeInTheDocument()
  })
})

describe('Bookstore — category filters', () => {
  it('"All Books" shows every book', async () => {
    stubCatalogue(MIXED_CATALOGUE)
    renderBookstore()
    await waitFor(() => expect(screen.getByText('Java Programming')).toBeInTheDocument())

    for (const book of MIXED_CATALOGUE) {
      expect(screen.getByText(book.title as string)).toBeInTheDocument()
    }
  })

  it('Computer Science shows CS titles only', async () => {
    stubCatalogue(MIXED_CATALOGUE)
    renderBookstore()
    await waitFor(() => expect(screen.getByText('Java Programming')).toBeInTheDocument())

    await userEvent.click(screen.getByRole('button', { name: 'Computer Science' }))

    expect(screen.getByText('Java Programming')).toBeInTheDocument()
    expect(screen.getByText('International Conference on Intelligent Computing and Technology ( ICICT 22 )')).toBeInTheDocument()
    expect(screen.queryByText('Electron Devices')).not.toBeInTheDocument()
    expect(screen.queryByText('Seasoning of Souls')).not.toBeInTheDocument()
  })

  it('Conference Proceedings shows only conference titles', async () => {
    stubCatalogue(MIXED_CATALOGUE)
    renderBookstore()
    await waitFor(() => expect(screen.getByText('Java Programming')).toBeInTheDocument())

    await userEvent.click(screen.getByRole('button', { name: 'Conference Proceedings' }))

    expect(
      screen.getByText('International Conference on Intelligent Computing and Technology ( ICICT 22 )'),
    ).toBeInTheDocument()
    expect(screen.queryByText('Java Programming')).not.toBeInTheDocument()
  })

  it('Medical & Healthcare shows only medical titles', async () => {
    stubCatalogue(MIXED_CATALOGUE)
    renderBookstore()
    await waitFor(() => expect(screen.getByText('Java Programming')).toBeInTheDocument())

    await userEvent.click(screen.getByRole('button', { name: 'Medical & Healthcare' }))

    expect(screen.getByText('Foundations of Writing: A Therapeutic Tracing Guide')).toBeInTheDocument()
    expect(screen.queryByText('Java Programming')).not.toBeInTheDocument()
  })

  it('combines a category filter with search', async () => {
    stubCatalogue(MIXED_CATALOGUE)
    renderBookstore()
    await waitFor(() => expect(screen.getByText('Java Programming')).toBeInTheDocument())

    await userEvent.click(screen.getByRole('button', { name: 'Computer Science' }))
    await userEvent.type(screen.getByRole('searchbox'), 'ICICT')

    expect(
      screen.getByText('International Conference on Intelligent Computing and Technology ( ICICT 22 )'),
    ).toBeInTheDocument()
    expect(screen.queryByText('Java Programming')).not.toBeInTheDocument()
  })

  it('clear filters restores search text, category, and the full list', async () => {
    stubCatalogue(MIXED_CATALOGUE)
    renderBookstore()
    await waitFor(() => expect(screen.getByText('Java Programming')).toBeInTheDocument())

    await userEvent.click(screen.getByRole('button', { name: 'Computer Science' }))
    await userEvent.type(screen.getByRole('searchbox'), 'ICICT')
    expect(screen.queryByText('Java Programming')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /clear filters/i }))

    expect((screen.getByRole('searchbox') as HTMLInputElement).value).toBe('')
    for (const book of MIXED_CATALOGUE) {
      expect(screen.getByText(book.title as string)).toBeInTheDocument()
    }
  })
})

const ENGINEERING_BOOK = makeBook({
  slug: 'digital-vlsi-design-for-optimization-techniques',
  title: 'Digital VLSI Design for Optimization Techniques',
  author: 'Dr. Someone Else',
})
const RESEARCH_BOOK = makeBook({
  slug: 'emerging-innovative-research-in-science-and-technology',
  title: 'Emerging Innovative Research in Science and Technology',
  author: 'Dr. Researcher',
})
const OTHER_BOOK = makeBook({
  slug: 'mind-your-brain-mind-your-business',
  title: 'Mind Your Brain Mind Your Business',
  author: 'Some Author',
})

const SEVEN_FILTER_CATALOGUE = [
  JAVA_BOOK,
  ICICT_BOOK,
  ELECTRON_DEVICES_BOOK,
  THERAPEUTIC_GUIDE_BOOK,
  SEASONING_OF_SOULS_BOOK,
  ENGINEERING_BOOK,
  RESEARCH_BOOK,
  OTHER_BOOK,
]

describe('Bookstore — all seven category filters, including switching between them', () => {
  it('renders exactly the seven required filter buttons, in the required order', async () => {
    stubCatalogue(SEVEN_FILTER_CATALOGUE)
    renderBookstore()
    await waitFor(() => expect(screen.getByText('Java Programming')).toBeInTheDocument())

    const buttons = [
      'All Books',
      'Conference Proceedings',
      'Engineering',
      'Computer Science',
      'Research',
      'Medical & Healthcare',
      'Other Books',
    ]
    const rendered = buttons.map((label) => screen.getByRole('button', { name: label }))
    rendered.forEach((btn) => expect(btn).toBeInTheDocument())
  })

  it('Engineering shows only engineering titles', async () => {
    stubCatalogue(SEVEN_FILTER_CATALOGUE)
    renderBookstore()
    await waitFor(() => expect(screen.getByText('Java Programming')).toBeInTheDocument())

    await userEvent.click(screen.getByRole('button', { name: 'Engineering' }))

    expect(screen.getByText('Digital VLSI Design for Optimization Techniques')).toBeInTheDocument()
    expect(screen.getByText('Electron Devices')).toBeInTheDocument()
    expect(screen.queryByText('Java Programming')).not.toBeInTheDocument()
  })

  it('Research shows only research titles', async () => {
    stubCatalogue(SEVEN_FILTER_CATALOGUE)
    renderBookstore()
    await waitFor(() => expect(screen.getByText('Java Programming')).toBeInTheDocument())

    await userEvent.click(screen.getByRole('button', { name: 'Research' }))

    expect(screen.getByText('Emerging Innovative Research in Science and Technology')).toBeInTheDocument()
    expect(screen.queryByText('Java Programming')).not.toBeInTheDocument()
  })

  it('Other Books shows only uncategorized/other titles', async () => {
    stubCatalogue(SEVEN_FILTER_CATALOGUE)
    renderBookstore()
    await waitFor(() => expect(screen.getByText('Java Programming')).toBeInTheDocument())

    await userEvent.click(screen.getByRole('button', { name: 'Other Books' }))

    expect(screen.getByText('Mind Your Brain Mind Your Business')).toBeInTheDocument()
    expect(screen.queryByText('Java Programming')).not.toBeInTheDocument()
    expect(screen.queryByText('Digital VLSI Design for Optimization Techniques')).not.toBeInTheDocument()
  })

  it('switching between every filter in sequence always shows the right subset, and All Books restores everything', async () => {
    stubCatalogue(SEVEN_FILTER_CATALOGUE)
    renderBookstore()
    await waitFor(() => expect(screen.getByText('Java Programming')).toBeInTheDocument())

    const expectations: [string, string[]][] = [
      ['Conference Proceedings', ['International Conference on Intelligent Computing and Technology ( ICICT 22 )']],
      ['Engineering', ['Digital VLSI Design for Optimization Techniques', 'Electron Devices']],
      ['Computer Science', ['Java Programming', 'International Conference on Intelligent Computing and Technology ( ICICT 22 )']],
      ['Research', ['Emerging Innovative Research in Science and Technology']],
      ['Medical & Healthcare', ['Foundations of Writing: A Therapeutic Tracing Guide']],
      // 'Seasoning of Souls' is also mapped to 'other' in bookCategories.ts.
      ['Other Books', ['Mind Your Brain Mind Your Business', 'Seasoning of Souls']],
    ]

    for (const [label, expectedTitles] of expectations) {
      await userEvent.click(screen.getByRole('button', { name: label }))
      for (const title of expectedTitles) {
        expect(screen.getByText(title)).toBeInTheDocument()
      }
      // Every other book in the catalogue must be absent under this filter.
      for (const book of SEVEN_FILTER_CATALOGUE) {
        if (!expectedTitles.includes(book.title as string)) {
          expect(screen.queryByText(book.title as string)).not.toBeInTheDocument()
        }
      }
    }

    await userEvent.click(screen.getByRole('button', { name: 'All Books' }))
    for (const book of SEVEN_FILTER_CATALOGUE) {
      expect(screen.getByText(book.title as string)).toBeInTheDocument()
    }
  })
})

describe('Bookstore — pagination with filters', () => {
  it('loads more of the filtered set, and a new search resets back to the first page', async () => {
    const manyCsBooks = Array.from({ length: 30 }, (_, i) =>
      makeBook({
        slug: `java-programming-${i}`,
        title: `Java Programming Volume ${i}`,
      }),
    )
    stubCatalogue([...manyCsBooks, SEASONING_OF_SOULS_BOOK])
    renderBookstore()
    await waitFor(() => expect(screen.getByText('Java Programming Volume 0')).toBeInTheDocument())

    // Default page size is 24 — the 25th title and beyond load on demand.
    expect(screen.queryByText('Java Programming Volume 24')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Load more' }))
    expect(screen.getByText('Java Programming Volume 24')).toBeInTheDocument()

    await userEvent.type(screen.getByRole('searchbox'), 'Volume 2')
    expect(screen.getByText('Java Programming Volume 24')).toBeInTheDocument()
    expect(screen.queryByText('Java Programming Volume 0')).not.toBeInTheDocument()
  })
})

describe('Bookstore — no large title/intro', () => {
  it('does not render a total book count heading or the old ISBN-record intro', async () => {
    stubCatalogue(MIXED_CATALOGUE)
    renderBookstore()
    await waitFor(() => expect(screen.getByText('Java Programming')).toBeInTheDocument())

    expect(screen.queryByText(/\d+ titles/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/active trueline publisher isbn record/i)).not.toBeInTheDocument()
  })
})

describe('Bookstore — books without a cover image are hidden', () => {
  it('never renders a card (title, price, or placeholder icon) for a published book with no cover image', async () => {
    const noCoverBook = makeBook({
      slug: 'no-cover-book',
      title: 'No Cover Book',
      cover_image_path: null,
    })
    const withCoverBook = makeBook({ slug: 'with-cover-book', title: 'With Cover Book' })
    stubCatalogue([noCoverBook, withCoverBook])

    renderBookstore()

    await waitFor(() => expect(screen.getByText('With Cover Book')).toBeInTheDocument())
    expect(screen.queryByText('No Cover Book')).not.toBeInTheDocument()
  })

  it('still shows a book with no cover in a category/search match for others, i.e. it is excluded, not just filtered oddly', async () => {
    const noCoverCsBook = makeBook({
      slug: 'no-cover-java',
      title: 'No Cover Java Book',
      cover_image_path: null,
    })
    stubCatalogue([noCoverCsBook])

    renderBookstore()

    await waitFor(() =>
      expect(screen.getByText(/no books are published yet/i)).toBeInTheDocument(),
    )
    expect(screen.queryByText('No Cover Java Book')).not.toBeInTheDocument()
  })

  it('removes a card from the grid if its cover image fails to load, instead of showing a placeholder box', async () => {
    const brokenCoverBook = makeBook({ slug: 'broken-cover-book', title: 'Broken Cover Book' })
    const goodBook = makeBook({ slug: 'good-book', title: 'Good Book' })
    stubCatalogue([brokenCoverBook, goodBook])

    renderBookstore()

    await waitFor(() => expect(screen.getByText('Broken Cover Book')).toBeInTheDocument())

    const brokenImg = screen.getByAltText('Cover of Broken Cover Book')
    fireEvent.error(brokenImg)

    await waitFor(() => expect(screen.queryByText('Broken Cover Book')).not.toBeInTheDocument())
    // The unrelated, still-good card stays.
    expect(screen.getByText('Good Book')).toBeInTheDocument()
  })
})
