/// <reference types="vite/client" />

// Same-origin in production (host nginx routes /api -> backend container).
const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? '/api'

export class OrderApiError extends Error {}

export interface DeliveryAddressInput {
  line1: string
  line2?: string
  city: string
  state: string
  postal_code: string
  country?: string
}

export interface CheckoutItemInput {
  book_id: string
  quantity: number
}

export interface CheckoutPayload {
  customer_name: string
  customer_email: string
  customer_phone: string
  address: DeliveryAddressInput
  items: CheckoutItemInput[]
}

export interface OrderItemOut {
  book_id: string
  title_snapshot: string
  unit_price_snapshot: string
  quantity: number
  line_total: string
}

export interface OrderOut {
  id: string
  status: string
  total: string
  customer_name: string
  customer_email: string
  created_at: string
  items: OrderItemOut[]
}

/**
 * POST a checkout payload to the orders API. Resolves with the created order
 * (always status AWAITING_PAYMENT — there is no payment gateway); throws
 * OrderApiError (with a user-facing message) on validation/stock conflicts
 * or network failure.
 */
export async function createOrder(payload: CheckoutPayload): Promise<OrderOut> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 15000)
  try {
    const res = await fetch(`${API_BASE}/v1/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, website: '' }),
      signal: controller.signal,
    })
    if (!res.ok) {
      let message = 'Something went wrong placing your order. Please try again.'
      try {
        const body = await res.json()
        if (body?.error?.message) message = body.error.message
      } catch {
        /* non-JSON error body — keep the default message */
      }
      throw new OrderApiError(message)
    }
    return (await res.json()) as OrderOut
  } catch (err) {
    if (err instanceof OrderApiError) throw err
    throw new OrderApiError('Network error. Please check your connection and try again.')
  } finally {
    clearTimeout(timeout)
  }
}
