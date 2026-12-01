import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  AdminApiError,
  adminLogin,
  adminLogout,
  createAdminBook,
  fetchAdminBook,
  fetchAdminBooks,
  fetchAdminDashboard,
  fetchAdminMe,
  fetchAdminOrder,
  fetchAdminOrders,
  fetchAdminRegistration,
  fetchAdminRegistrations,
  fetchAuditLog,
  updateAdminBook,
  updateAdminOrderStatus,
  updateAdminRegistration,
  uploadAdminBookCover,
} from './admin'

afterEach(() => vi.restoreAllMocks())

describe('adminLogin', () => {
  it('POSTs credentials to the login endpoint', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'a1', username: 'admin@example.com', last_login_at: null }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const admin = await adminLogin('admin@example.com', 'secret')

    expect(admin.username).toBe('admin@example.com')
    const [url, opts] = fetchMock.mock.calls[0]
    expect(String(url)).toContain('/v1/admin/login')
    expect(opts.method).toBe('POST')
    expect(JSON.parse(opts.body)).toEqual({ username: 'admin@example.com', password: 'secret' })
  })

  it('throws AdminApiError with status 401 on invalid credentials', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        json: async () => ({ error: { message: 'Invalid username or password.' } }),
      }),
    )

    await expect(adminLogin('admin@example.com', 'wrong')).rejects.toMatchObject({
      status: 401,
      message: 'Invalid username or password.',
    })
  })

  it('throws a network AdminApiError when fetch rejects', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('boom')))
    await expect(adminLogin('a', 'b')).rejects.toBeInstanceOf(AdminApiError)
  })
})

describe('fetchAdminMe', () => {
  it('throws status 401 when not authenticated', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: false, status: 401, json: async () => ({}) }),
    )
    await expect(fetchAdminMe()).rejects.toMatchObject({ status: 401 })
  })
})

describe('fetchAdminDashboard', () => {
  it('GETs the dashboard summary', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        total_books: 48,
        published_books: 48,
        total_orders: 0,
        orders_awaiting_payment: 0,
        recent_orders: [],
      }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const summary = await fetchAdminDashboard()

    expect(summary.total_books).toBe(48)
    expect(String(fetchMock.mock.calls[0][0])).toContain('/v1/admin/dashboard')
  })
})

describe('adminLogout', () => {
  it('POSTs to the logout endpoint and resolves on a 204', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 204 })
    vi.stubGlobal('fetch', fetchMock)

    await expect(adminLogout()).resolves.toBeUndefined()
    expect(fetchMock.mock.calls[0][1].method).toBe('POST')
  })
})

describe('fetchAdminBooks', () => {
  it('GETs the books list with pagination params', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ items: [], total: 48, limit: 100, offset: 0 }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const res = await fetchAdminBooks({ limit: 100, offset: 0 })

    expect(res.total).toBe(48)
    const [url] = fetchMock.mock.calls[0]
    expect(String(url)).toContain('/v1/admin/books')
    expect(String(url)).toContain('limit=100')
  })
})

describe('updateAdminBook', () => {
  it('PATCHes the given book with only the provided fields', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        id: 'b1',
        source_id: 1,
        title: 'A Book',
        slug: 'a-book',
        author: null,
        isbn: null,
        isbn_match_confidence: null,
        price: '100.00',
        stock_status: 'instock',
        stock_quantity: 10,
        is_published: true,
        updated_at: '2026-01-01T00:00:00Z',
      }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const book = await updateAdminBook('b1', { stock_quantity: 10 })

    expect(book.stock_quantity).toBe(10)
    const [url, opts] = fetchMock.mock.calls[0]
    expect(String(url)).toContain('/v1/admin/books/b1')
    expect(opts.method).toBe('PATCH')
    expect(JSON.parse(opts.body)).toEqual({ stock_quantity: 10 })
  })

  it('throws AdminApiError with the envelope message on a 422 (e.g. negative stock)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 422,
        json: async () => ({ error: { message: 'Provide at least one of stock_quantity, stock_status, is_published.' } }),
      }),
    )

    await expect(updateAdminBook('b1', {})).rejects.toMatchObject({ status: 422 })
  })
})

describe('fetchAdminBooks filters', () => {
  it('includes q/is_published/stock_status in the query string', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ items: [], total: 0, limit: 100, offset: 0 }),
    })
    vi.stubGlobal('fetch', fetchMock)

    await fetchAdminBooks({ q: 'python', isPublished: true, stockStatus: 'instock' })

    const [url] = fetchMock.mock.calls[0]
    expect(String(url)).toContain('q=python')
    expect(String(url)).toContain('is_published=true')
    expect(String(url)).toContain('stock_status=instock')
  })
})

describe('fetchAdminBook', () => {
  it('GETs a single book by id', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'b1', title: 'A Book' }),
    })
    vi.stubGlobal('fetch', fetchMock)

    await fetchAdminBook('b1')

    expect(String(fetchMock.mock.calls[0][0])).toContain('/v1/admin/books/b1')
  })
})

describe('createAdminBook', () => {
  it('POSTs the new book payload', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'b2', title: 'New Book', slug: 'new-book' }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const book = await createAdminBook({ title: 'New Book' })

    expect(book.title).toBe('New Book')
    const [url, opts] = fetchMock.mock.calls[0]
    expect(String(url)).toContain('/v1/admin/books')
    expect(opts.method).toBe('POST')
    expect(JSON.parse(opts.body)).toEqual({ title: 'New Book' })
  })

  it('throws AdminApiError on a 422 (e.g. bad ISBN)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 422,
        json: async () => ({ error: { message: 'ISBN must be exactly 13 digits.' } }),
      }),
    )

    await expect(createAdminBook({ title: 'x', isbn: '123' })).rejects.toMatchObject({
      status: 422,
    })
  })
})

describe('uploadAdminBookCover', () => {
  it('POSTs a multipart FormData body with no Content-Type override', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'b1', cover_image_path: '/api/uploads/covers/x.jpg' }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const file = new File([new Uint8Array([1, 2, 3])], 'cover.jpg', { type: 'image/jpeg' })
    const book = await uploadAdminBookCover('b1', file)

    expect(book.cover_image_path).toBe('/api/uploads/covers/x.jpg')
    const [url, opts] = fetchMock.mock.calls[0]
    expect(String(url)).toContain('/v1/admin/books/b1/cover')
    expect(opts.method).toBe('POST')
    expect(opts.body).toBeInstanceOf(FormData)
    expect(opts.headers?.['Content-Type']).toBeUndefined()
  })
})

describe('fetchAdminRegistrations', () => {
  it('GETs the registrations list with search and status filters', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ items: [], total: 0, limit: 50, offset: 0 }),
    })
    vi.stubGlobal('fetch', fetchMock)

    await fetchAdminRegistrations({ q: 'jane', status: 'pending' })

    const [url] = fetchMock.mock.calls[0]
    expect(String(url)).toContain('/v1/admin/registrations')
    expect(String(url)).toContain('q=jane')
    expect(String(url)).toContain('status=pending')
  })
})

describe('fetchAdminRegistration', () => {
  it('GETs a single registration by id', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'r1', full_name: 'Jane Customer' }),
    })
    vi.stubGlobal('fetch', fetchMock)

    await fetchAdminRegistration('r1')

    expect(String(fetchMock.mock.calls[0][0])).toContain('/v1/admin/registrations/r1')
  })
})

describe('updateAdminRegistration', () => {
  it('PATCHes status and admin_notes', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'r1', status: 'approved' }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const reg = await updateAdminRegistration('r1', { status: 'approved', admin_notes: 'ok' })

    expect(reg.status).toBe('approved')
    const [url, opts] = fetchMock.mock.calls[0]
    expect(String(url)).toContain('/v1/admin/registrations/r1')
    expect(opts.method).toBe('PATCH')
    expect(JSON.parse(opts.body)).toEqual({ status: 'approved', admin_notes: 'ok' })
  })
})

describe('fetchAdminOrders', () => {
  it('GETs the orders list with an optional status filter', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ items: [], total: 0, limit: 50, offset: 0 }),
    })
    vi.stubGlobal('fetch', fetchMock)

    await fetchAdminOrders({ status: 'CANCELLED' })

    const [url] = fetchMock.mock.calls[0]
    expect(String(url)).toContain('status=CANCELLED')
  })
})

describe('fetchAdminOrder', () => {
  it('GETs a single order by id', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'o1', status: 'AWAITING_PAYMENT', items: [] }),
    })
    vi.stubGlobal('fetch', fetchMock)

    await fetchAdminOrder('o1')

    expect(String(fetchMock.mock.calls[0][0])).toContain('/v1/admin/orders/o1')
  })
})

describe('updateAdminOrderStatus', () => {
  it('PATCHes the order status', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'o1', status: 'CANCELLED', items: [] }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const order = await updateAdminOrderStatus('o1', 'CANCELLED')

    expect(order.status).toBe('CANCELLED')
    const [url, opts] = fetchMock.mock.calls[0]
    expect(String(url)).toContain('/v1/admin/orders/o1/status')
    expect(JSON.parse(opts.body)).toEqual({ status: 'CANCELLED' })
  })

  it('throws AdminApiError on an invalid transition (409)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 409,
        json: async () => ({ error: { message: 'Cannot change order status.' } }),
      }),
    )

    await expect(updateAdminOrderStatus('o1', 'CANCELLED')).rejects.toMatchObject({ status: 409 })
  })
})

describe('fetchAuditLog', () => {
  it('GETs the audit log with entity filters', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ items: [], total: 0, limit: 50, offset: 0 }),
    })
    vi.stubGlobal('fetch', fetchMock)

    await fetchAuditLog({ entityType: 'order', entityId: 'o1' })

    const [url] = fetchMock.mock.calls[0]
    expect(String(url)).toContain('entity_type=order')
    expect(String(url)).toContain('entity_id=o1')
  })
})
