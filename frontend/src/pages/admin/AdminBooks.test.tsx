import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import AdminBooks from './AdminBooks'
import * as adminLib from '../../lib/admin'
import type { AdminBookOut } from '../../lib/admin'

afterEach(() => vi.restoreAllMocks())

const ALL_VISIBLE = {
  title_visible: true,
  author_visible: true,
  book_format_visible: true,
  edition_visible: true,
  isbn_visible: true,
  language_visible: true,
  cover_visible: true,
}

function makeAdminBook(overrides: Partial<AdminBookOut>): AdminBookOut {
  return {
    ...ALL_VISIBLE,
    id: 'b1',
    source_id: 1,
    title: 'Untitled',
    slug: 'untitled',
    author: 'Dr. Someone',
    isbn: '9789391977245',
    isbn_formatted: '978-93-91977-24-5',
    isbn_match_confidence: 'exact',
    edition: null,
    book_format: null,
    language: 'English',
    price: '259.00',
    regular_price: '300.00',
    stock_status: 'instock',
    stock_quantity: 5,
    is_published: true,
    cover_image_path: '/books/untitled.jpg',
    updated_at: '2026-01-01T00:00:00Z',
    isbn_verification: 'verified',
    ...overrides,
  }
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/admin/books']}>
      <AdminBooks />
    </MemoryRouter>,
  )
}

describe('AdminBooks — missing cover images', () => {
  it('keeps a published book with no cover image visible in the admin list, flagged with a label', async () => {
    const withCover = makeAdminBook({ id: 'b1', title: 'Has A Cover', cover_image_path: '/books/has-a-cover.jpg' })
    const withoutCover = makeAdminBook({ id: 'b2', title: 'Missing Its Cover', cover_image_path: null })

    vi.spyOn(adminLib, 'fetchAdminBooks').mockResolvedValue({
      items: [withCover, withoutCover],
      total: 2,
      limit: 25,
      offset: 0,
    })

    renderPage()

    await waitFor(() => expect(screen.getByText('Has A Cover')).toBeInTheDocument())
    expect(screen.getByText('Missing Its Cover')).toBeInTheDocument()

    const coverRow = screen.getByText('Has A Cover').closest('tr')!
    const noCoverRow = screen.getByText('Missing Its Cover').closest('tr')!

    expect(coverRow.textContent).not.toContain('Cover image required')
    expect(noCoverRow.textContent).toContain('Cover image required')
  })

  it('does not unpublish or remove a book just because its cover is missing', async () => {
    const withoutCover = makeAdminBook({
      id: 'b2',
      title: 'Missing Its Cover',
      cover_image_path: null,
      is_published: true,
    })

    vi.spyOn(adminLib, 'fetchAdminBooks').mockResolvedValue({
      items: [withoutCover],
      total: 1,
      limit: 25,
      offset: 0,
    })

    renderPage()

    await waitFor(() => expect(screen.getByText('Missing Its Cover')).toBeInTheDocument())

    const row = screen.getByText('Missing Its Cover').closest('tr')!
    const publishedCheckbox = within(row).getByRole('checkbox') as HTMLInputElement
    expect(publishedCheckbox.checked).toBe(true)
  })
})
