import { createContext, useContext, useEffect, useMemo, useReducer, type ReactNode } from 'react'
import { loadCart, saveCart, type CartItem } from '../lib/cart'

type Action =
  | { type: 'ADD'; item: Omit<CartItem, 'quantity'>; quantity: number }
  | { type: 'SET_QUANTITY'; bookId: string; quantity: number }
  | { type: 'REMOVE'; bookId: string }
  | { type: 'CLEAR' }

function reducer(state: CartItem[], action: Action): CartItem[] {
  switch (action.type) {
    case 'ADD': {
      const existing = state.find((i) => i.bookId === action.item.bookId)
      if (existing) {
        return state.map((i) =>
          i.bookId === action.item.bookId
            ? { ...i, quantity: i.quantity + action.quantity }
            : i,
        )
      }
      return [...state, { ...action.item, quantity: action.quantity }]
    }
    case 'SET_QUANTITY':
      if (action.quantity <= 0) return state.filter((i) => i.bookId !== action.bookId)
      return state.map((i) =>
        i.bookId === action.bookId ? { ...i, quantity: action.quantity } : i,
      )
    case 'REMOVE':
      return state.filter((i) => i.bookId !== action.bookId)
    case 'CLEAR':
      return []
    default:
      return state
  }
}

interface CartContextValue {
  items: CartItem[]
  count: number
  addItem: (item: Omit<CartItem, 'quantity'>, quantity?: number) => void
  setQuantity: (bookId: string, quantity: number) => void
  removeItem: (bookId: string) => void
  clear: () => void
}

const CartContext = createContext<CartContextValue | null>(null)

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, dispatch] = useReducer(reducer, undefined, loadCart)

  useEffect(() => {
    saveCart(items)
  }, [items])

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      count: items.reduce((n, i) => n + i.quantity, 0),
      addItem: (item, quantity = 1) => dispatch({ type: 'ADD', item, quantity }),
      setQuantity: (bookId, quantity) => dispatch({ type: 'SET_QUANTITY', bookId, quantity }),
      removeItem: (bookId) => dispatch({ type: 'REMOVE', bookId }),
      clear: () => dispatch({ type: 'CLEAR' }),
    }),
    [items],
  )

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart must be used within a CartProvider')
  return ctx
}
