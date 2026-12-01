import { afterEach, describe, expect, it, vi } from 'vitest'
import { createOrder, OrderApiError } from './orders'

afterEach(() => vi.restoreAllMocks())

const PAYLOAD = {
  customer_name: 'Asha Rao',
  customer_email: 'asha@example.com',
  customer_phone: '+91 98765 43210',
  address: {
    line1: '12 MG Road',
    city: 'Chennai',
    state: 'Tamil Nadu',
    postal_code: '600001',
    country: 'India',
  },
  items: [{ book_id: '11111111-1111-1111-1111-111111111111', quantity: 2 }],
}

describe('createOrder', () => {
  it('POSTs JSON to the orders endpoint with an empty honeypot field', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        id: 'order-1',
        status: 'AWAITING_PAYMENT',
        total: '518.00',
        customer_name: 'Asha Rao',
        customer_email: 'asha@example.com',
        created_at: '2026-01-01T00:00:00Z',
        items: [],
      }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const order = await createOrder(PAYLOAD)

    expect(order.status).toBe('AWAITING_PAYMENT')
    const [url, opts] = fetchMock.mock.calls[0]
    expect(String(url)).toContain('/v1/orders')
    expect(opts.method).toBe('POST')
    const body = JSON.parse(opts.body)
    expect(body).toMatchObject(PAYLOAD)
    expect(body.website).toBe('')
  })

  it('throws OrderApiError with the envelope message on a 409 (e.g. unpriced book)', async () => {
    // Stock no longer blocks checkout (unlimited-ordering policy) — the
    // remaining 409 case is a book with no price set yet.
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 409,
        json: async () => ({
          error: { message: '"A Book" does not have a price set yet — please contact us to order it.' },
        }),
      }),
    )

    await expect(createOrder(PAYLOAD)).rejects.toBeInstanceOf(OrderApiError)
    await expect(createOrder(PAYLOAD)).rejects.toThrow('does not have a price set yet')
  })

  it('throws a network OrderApiError when fetch rejects', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('boom')))
    await expect(createOrder(PAYLOAD)).rejects.toBeInstanceOf(OrderApiError)
  })
})
