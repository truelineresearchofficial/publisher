import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import Checkout from './Checkout'
import { CartProvider } from '../context/CartContext'
import { loadCart, saveCart, type CartItem } from '../lib/cart'
import { setBuyNow, clearBuyNow, peekBuyNow } from '../lib/buyNow'
import * as ordersLib from '../lib/orders'

const CART_ITEM: CartItem = {
  bookId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  slug: 'already-in-cart',
  title: 'Already In Cart',
  price: '100.00',
  coverImagePath: null,
  quantity: 2,
}

const BUY_NOW_ITEM = {
  bookId: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
  slug: 'buy-now-book',
  title: 'Buy Now Book',
  price: '750.00',
  coverImagePath: null,
  quantity: 3,
}

function renderCheckout() {
  return render(
    <MemoryRouter initialEntries={['/checkout']}>
      <CartProvider>
        <Checkout />
      </CartProvider>
    </MemoryRouter>,
  )
}

function labelField(label: string) {
  return screen.getByLabelText(label, { exact: false })
}

async function fillRequiredFields() {
  await userEvent.type(labelField('Full name'), 'Test Customer')
  await userEvent.type(labelField('Email'), 'test@example.com')
  await userEvent.type(labelField('Phone'), '9999999999')
  await userEvent.type(labelField('Address line 1'), '1 Main St')
  await userEvent.type(labelField('City'), 'Chennai')
  await userEvent.type(labelField('State'), 'TN')
  await userEvent.type(labelField('Postal code'), '600001')
}

async function fillAndSubmit() {
  await fillRequiredFields()
  await userEvent.click(screen.getByRole('button', { name: /place order/i }))
}

beforeEach(() => {
  window.localStorage.clear()
  clearBuyNow()
})

afterEach(() => {
  vi.restoreAllMocks()
  window.localStorage.clear()
  clearBuyNow()
})

describe('Checkout — Buy Now override', () => {
  it('checks out only the Buy Now book/quantity, ignoring whatever is in the persistent cart', async () => {
    saveCart([CART_ITEM])
    setBuyNow(BUY_NOW_ITEM)

    renderCheckout()

    await waitFor(() => expect(screen.getByText('Buy Now Book')).toBeInTheDocument())
    expect(screen.queryByText('Already In Cart')).not.toBeInTheDocument()
    expect(screen.getByText(/× 3/)).toBeInTheDocument()

    // The buy-now item is consumed from storage on mount so it can't leak into a later checkout.
    expect(peekBuyNow()).toBeNull()
  })

  it('does not clear the persistent cart after placing a Buy Now order', async () => {
    saveCart([CART_ITEM])
    setBuyNow(BUY_NOW_ITEM)
    vi.spyOn(ordersLib, 'createOrder').mockResolvedValue({
      id: 'order-1',
      status: 'AWAITING_PAYMENT',
      total: '2250.00',
      customer_name: 'Test Customer',
      customer_email: 'test@example.com',
      created_at: '2026-11-20T00:00:00Z',
      items: [],
    })

    renderCheckout()
    await waitFor(() => expect(screen.getByText('Buy Now Book')).toBeInTheDocument())

    await fillAndSubmit()

    await waitFor(() => expect(screen.getByText(/choose a payment method/i)).toBeInTheDocument())

    expect(ordersLib.createOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        items: [{ book_id: BUY_NOW_ITEM.bookId, quantity: BUY_NOW_ITEM.quantity }],
      }),
    )
    // The pre-existing cart item must still be there — Buy Now must not clear the cart.
    expect(loadCart()).toEqual([CART_ITEM])
  })

  it('falls back to the normal cart checkout when there is no pending Buy Now item', async () => {
    saveCart([CART_ITEM])

    renderCheckout()

    await waitFor(() => expect(screen.getByText('Already In Cart')).toBeInTheDocument())
  })
})

describe('Checkout — required field validation', () => {
  it('shows a validation message for each missing required field and does not submit', async () => {
    saveCart([CART_ITEM])
    const createOrderSpy = vi.spyOn(ordersLib, 'createOrder')

    renderCheckout()
    await waitFor(() => expect(screen.getByText('Already In Cart')).toBeInTheDocument())

    await userEvent.click(screen.getByRole('button', { name: /place order/i }))

    expect(await screen.findByText('Please enter your full name.')).toBeInTheDocument()
    expect(screen.getByText('Please enter your email address.')).toBeInTheDocument()
    expect(screen.getByText('Please enter your mobile number.')).toBeInTheDocument()
    expect(screen.getByText('Please enter your address line 1.')).toBeInTheDocument()
    expect(screen.getByText('Please enter your city.')).toBeInTheDocument()
    expect(screen.getByText('Please enter your state.')).toBeInTheDocument()
    expect(screen.getByText('Please enter your PIN code.')).toBeInTheDocument()
    expect(createOrderSpy).not.toHaveBeenCalled()
  })

  it('flags an invalid email instead of a missing-field message', async () => {
    saveCart([CART_ITEM])
    renderCheckout()
    await waitFor(() => expect(screen.getByText('Already In Cart')).toBeInTheDocument())

    await userEvent.type(labelField('Full name'), 'Test Customer')
    await userEvent.type(labelField('Email'), 'not-an-email')
    await userEvent.type(labelField('Phone'), '9999999999')
    await userEvent.type(labelField('Address line 1'), '1 Main St')
    await userEvent.type(labelField('City'), 'Chennai')
    await userEvent.type(labelField('State'), 'TN')
    await userEvent.type(labelField('Postal code'), '600001')
    await userEvent.click(screen.getByRole('button', { name: /place order/i }))

    expect(await screen.findByText('Please enter a valid email address.')).toBeInTheDocument()
  })

  it('clears a field error as soon as the user corrects it', async () => {
    saveCart([CART_ITEM])
    renderCheckout()
    await waitFor(() => expect(screen.getByText('Already In Cart')).toBeInTheDocument())

    await userEvent.click(screen.getByRole('button', { name: /place order/i }))
    expect(await screen.findByText('Please enter your full name.')).toBeInTheDocument()

    await userEvent.type(labelField('Full name'), 'Test Customer')
    expect(screen.queryByText('Please enter your full name.')).not.toBeInTheDocument()
  })

  it('does not require Address line 2', async () => {
    saveCart([CART_ITEM])
    vi.spyOn(ordersLib, 'createOrder').mockResolvedValue({
      id: 'order-2',
      status: 'AWAITING_PAYMENT',
      total: '200.00',
      customer_name: 'Test Customer',
      customer_email: 'test@example.com',
      created_at: '2026-11-20T00:00:00Z',
      items: [
        { book_id: CART_ITEM.bookId, title_snapshot: 'Already In Cart', unit_price_snapshot: '100.00', quantity: 2, line_total: '200.00' },
      ],
    })

    renderCheckout()
    await waitFor(() => expect(screen.getByText('Already In Cart')).toBeInTheDocument())

    // Address line 2 is left blank on purpose.
    await fillAndSubmit()

    await waitFor(() => expect(screen.getByText(/choose a payment method/i)).toBeInTheDocument())
    expect(ordersLib.createOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        address: expect.objectContaining({ line2: undefined }),
      }),
    )
  })
})

describe('Checkout — demo payment screen', () => {
  function mockOrder() {
    vi.spyOn(ordersLib, 'createOrder').mockResolvedValue({
      id: '12345678-aaaa-bbbb-cccc-000000000000',
      status: 'AWAITING_PAYMENT',
      total: '200.00',
      customer_name: 'Test Customer',
      customer_email: 'test@example.com',
      created_at: '2026-11-20T00:00:00Z',
      items: [
        { book_id: CART_ITEM.bookId, title_snapshot: 'Already In Cart', unit_price_snapshot: '100.00', quantity: 2, line_total: '200.00' },
      ],
    })
  }

  it('navigates to the payment screen with order number, book title and total after a successful order', async () => {
    saveCart([CART_ITEM])
    mockOrder()

    renderCheckout()
    await waitFor(() => expect(screen.getByText('Already In Cart')).toBeInTheDocument())
    await fillAndSubmit()

    await waitFor(() => expect(screen.getByText(/choose a payment method/i)).toBeInTheDocument())
    expect(screen.getByText('12345678')).toBeInTheDocument()
    expect(screen.getByText('Already In Cart')).toBeInTheDocument()
    expect(screen.getByText('Awaiting payment')).toBeInTheDocument()

    for (const label of ['Google Pay (GPay)', 'PhonePe', 'Paytm', 'UPI ID', 'Other UPI app']) {
      expect(screen.getByRole('button', { name: label })).toBeInTheDocument()
    }
  })

  it('shows the demo-only notice for each payment option and never claims success', async () => {
    saveCart([CART_ITEM])
    mockOrder()

    renderCheckout()
    await waitFor(() => expect(screen.getByText('Already In Cart')).toBeInTheDocument())
    await fillAndSubmit()
    await waitFor(() => expect(screen.getByText(/choose a payment method/i)).toBeInTheDocument())

    for (const label of ['Google Pay (GPay)', 'PhonePe', 'Paytm', 'UPI ID', 'Other UPI app']) {
      await userEvent.click(screen.getByRole('button', { name: label }))
      expect(
        screen.getByText(
          'Online payment is not available yet. This is a demonstration only. No payment has been processed.',
        ),
      ).toBeInTheDocument()
      expect(screen.queryByText(/payment successful/i)).not.toBeInTheDocument()
    }

    // Order stays pending throughout — no "paid" status ever appears.
    expect(screen.getByText('Awaiting payment')).toBeInTheDocument()
    expect(screen.queryByText(/paid/i, { selector: 'dd' })).not.toBeInTheDocument()
  })

  it('offers a way back to the bookstore from the payment screen', async () => {
    saveCart([CART_ITEM])
    mockOrder()

    renderCheckout()
    await waitFor(() => expect(screen.getByText('Already In Cart')).toBeInTheDocument())
    await fillAndSubmit()
    await waitFor(() => expect(screen.getByText(/choose a payment method/i)).toBeInTheDocument())

    expect(screen.getByRole('link', { name: /return to bookstore/i })).toHaveAttribute('href', '/bookstore')
  })
})
