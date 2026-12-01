import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { loadCart, saveCart, type CartItem } from './cart'

const ITEM: CartItem = {
  bookId: '11111111-1111-1111-1111-111111111111',
  slug: 'a-book',
  title: 'A Book',
  price: '259.00',
  coverImagePath: '/books/a-book.jpg',
  quantity: 2,
}

beforeEach(() => window.localStorage.clear())
afterEach(() => window.localStorage.clear())

describe('loadCart', () => {
  it('returns an empty array when nothing is stored', () => {
    expect(loadCart()).toEqual([])
  })

  it('round-trips items saved via saveCart', () => {
    saveCart([ITEM])
    expect(loadCart()).toEqual([ITEM])
  })

  it('ignores malformed JSON instead of throwing', () => {
    window.localStorage.setItem('tlp_cart_v1', '{not json')
    expect(loadCart()).toEqual([])
  })

  it('ignores a stored value that is not an array', () => {
    window.localStorage.setItem('tlp_cart_v1', JSON.stringify({ not: 'an array' }))
    expect(loadCart()).toEqual([])
  })

  it('filters out malformed entries (missing fields, zero/negative quantity)', () => {
    window.localStorage.setItem(
      'tlp_cart_v1',
      JSON.stringify([
        ITEM,
        { bookId: 'x' }, // missing required fields
        { ...ITEM, bookId: 'y', quantity: 0 }, // invalid quantity
        { ...ITEM, bookId: 'z', quantity: -1 },
      ]),
    )
    expect(loadCart()).toEqual([ITEM])
  })
})

describe('saveCart', () => {
  it('persists items as JSON under the expected key', () => {
    saveCart([ITEM])
    const raw = window.localStorage.getItem('tlp_cart_v1')
    expect(raw).not.toBeNull()
    expect(JSON.parse(raw!)).toEqual([ITEM])
  })

  it('overwrites previously stored items', () => {
    saveCart([ITEM])
    saveCart([])
    expect(loadCart()).toEqual([])
  })
})
