import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { CartProvider, useCart } from './CartContext'
import { loadCart } from '../lib/cart'

const BOOK_A = {
  bookId: '11111111-1111-1111-1111-111111111111',
  slug: 'book-a',
  title: 'Book A',
  price: '100.00',
  coverImagePath: null,
}
const BOOK_B = {
  bookId: '22222222-2222-2222-2222-222222222222',
  slug: 'book-b',
  title: 'Book B',
  price: '50.00',
  coverImagePath: null,
}

beforeEach(() => window.localStorage.clear())
afterEach(() => window.localStorage.clear())

function setup() {
  return renderHook(() => useCart(), { wrapper: CartProvider })
}

describe('CartContext', () => {
  it('starts empty', () => {
    const { result } = setup()
    expect(result.current.items).toEqual([])
    expect(result.current.count).toBe(0)
  })

  it('adds a new item with the given quantity', () => {
    const { result } = setup()
    act(() => result.current.addItem(BOOK_A, 2))
    expect(result.current.items).toHaveLength(1)
    expect(result.current.items[0]).toMatchObject({ bookId: BOOK_A.bookId, quantity: 2 })
    expect(result.current.count).toBe(2)
  })

  it('adding the same book again increments quantity instead of duplicating', () => {
    const { result } = setup()
    act(() => result.current.addItem(BOOK_A, 1))
    act(() => result.current.addItem(BOOK_A, 3))
    expect(result.current.items).toHaveLength(1)
    expect(result.current.items[0].quantity).toBe(4)
  })

  it('tracks multiple distinct books separately', () => {
    const { result } = setup()
    act(() => result.current.addItem(BOOK_A, 1))
    act(() => result.current.addItem(BOOK_B, 2))
    expect(result.current.items).toHaveLength(2)
    expect(result.current.count).toBe(3)
  })

  it('setQuantity updates an item quantity', () => {
    const { result } = setup()
    act(() => result.current.addItem(BOOK_A, 1))
    act(() => result.current.setQuantity(BOOK_A.bookId, 5))
    expect(result.current.items[0].quantity).toBe(5)
  })

  it('setQuantity to zero or below removes the item', () => {
    const { result } = setup()
    act(() => result.current.addItem(BOOK_A, 1))
    act(() => result.current.setQuantity(BOOK_A.bookId, 0))
    expect(result.current.items).toEqual([])
  })

  it('removeItem removes only the targeted book', () => {
    const { result } = setup()
    act(() => result.current.addItem(BOOK_A, 1))
    act(() => result.current.addItem(BOOK_B, 1))
    act(() => result.current.removeItem(BOOK_A.bookId))
    expect(result.current.items).toHaveLength(1)
    expect(result.current.items[0].bookId).toBe(BOOK_B.bookId)
  })

  it('clear empties the cart', () => {
    const { result } = setup()
    act(() => result.current.addItem(BOOK_A, 1))
    act(() => result.current.clear())
    expect(result.current.items).toEqual([])
  })

  it('persists to localStorage so a fresh provider picks up the same state', () => {
    const first = setup()
    act(() => first.result.current.addItem(BOOK_A, 2))

    expect(loadCart()).toHaveLength(1)

    const second = setup()
    expect(second.result.current.items).toHaveLength(1)
    expect(second.result.current.items[0]).toMatchObject({ bookId: BOOK_A.bookId, quantity: 2 })
  })
})
