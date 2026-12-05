import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  CheckCircle2,
  CreditCard,
  Loader2,
  MoreHorizontal,
  QrCode,
  Smartphone,
  Wallet,
} from 'lucide-react'
import { Container, Reveal } from '../lib/ui'
import { useCart } from '../context/CartContext'
import { createOrder, OrderApiError, type OrderOut } from '../lib/orders'
import { formatPrice } from '../lib/books'
import { consumeBuyNow, type BuyNowItem } from '../lib/buyNow'
import { Seo } from '../lib/seo'

// Transactional, per-visitor page — never worth ranking. Order numbers,
// names and addresses entered here are never put into any SEO/meta tag.
const CHECKOUT_SEO = (
  <Seo
    title="Checkout"
    description="Complete your Trueline Publisher bookstore order."
    path="/checkout"
    robots="noindex,follow"
  />
)

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE_RE = /^[0-9+\-\s()]{7,20}$/
const POSTAL_RE = /^[A-Za-z0-9\- ]{3,12}$/
const NAME_RE = /^[\p{L}\p{M}\s'.-]+$/u
const EMOJI_RE = /\p{Extended_Pictographic}/u

type FieldName =
  | 'customer_name'
  | 'customer_email'
  | 'customer_phone'
  | 'line1'
  | 'city'
  | 'state'
  | 'postal_code'
  | 'country'

type FieldErrors = Partial<Record<FieldName, string>>

function validate(form: FormData): FieldErrors {
  const get = (name: string) => String(form.get(name) ?? '').trim()
  const errors: FieldErrors = {}

  const name = get('customer_name')
  if (!name) errors.customer_name = 'Please enter your full name.'
  else if (/\d/.test(name)) errors.customer_name = 'Name cannot contain numbers.'
  else if (EMOJI_RE.test(name)) errors.customer_name = 'Name cannot contain emojis.'
  else if (!NAME_RE.test(name)) errors.customer_name = 'Please enter a valid name (letters only).'

  const email = get('customer_email')
  if (!email) errors.customer_email = 'Please enter your email address.'
  else if (!EMAIL_RE.test(email)) errors.customer_email = 'Please enter a valid email address.'

  const phone = get('customer_phone')
  if (!phone) errors.customer_phone = 'Please enter your mobile number.'
  else if (!PHONE_RE.test(phone)) errors.customer_phone = 'Please enter a valid mobile number.'

  if (!get('line1')) errors.line1 = 'Please enter your address line 1.'
  if (!get('city')) errors.city = 'Please enter your city.'
  if (!get('state')) errors.state = 'Please enter your state.'

  const postal = get('postal_code')
  if (!postal) errors.postal_code = 'Please enter your PIN code.'
  else if (!POSTAL_RE.test(postal)) errors.postal_code = 'Please enter a valid PIN code.'

  if (!get('country')) errors.country = 'Please enter your country.'

  return errors
}

/** Visual-only — this site has no payment gateway. Picking any option just shows a
 * demo-only notice; it never changes the order's AWAITING_PAYMENT status. */
const PAYMENT_METHODS = [
  { id: 'gpay', label: 'Google Pay (GPay)', icon: Smartphone },
  { id: 'phonepe', label: 'PhonePe', icon: Wallet },
  { id: 'paytm', label: 'Paytm', icon: CreditCard },
  { id: 'upi-id', label: 'UPI ID', icon: QrCode },
  { id: 'other-upi', label: 'Other UPI app', icon: MoreHorizontal },
] as const

function RequiredMark() {
  return (
    <span aria-hidden="true" className="text-red-600">
      {' '}
      *
    </span>
  )
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null
  return (
    <p id={id} role="alert" className="mt-1.5 text-[12.5px] text-red-600">
      {message}
    </p>
  )
}

export default function Checkout() {
  const { items: cartItems, clear } = useCart()
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [placedOrder, setPlacedOrder] = useState<OrderOut | null>(null)
  const [paymentMessage, setPaymentMessage] = useState<string | null>(null)
  const [buyNowItem, setBuyNowItem] = useState<BuyNowItem | null>(null)
  const [checkingBuyNow, setCheckingBuyNow] = useState(true)
  const buyNowRead = useRef(false)

  useEffect(() => {
    if (buyNowRead.current) return
    buyNowRead.current = true
    setBuyNowItem(consumeBuyNow())
    setCheckingBuyNow(false)
  }, [])

  // Buy Now bypasses the persistent cart entirely: only the selected book and quantity checkout.
  const items = buyNowItem
    ? [{ bookId: buyNowItem.bookId, title: buyNowItem.title, price: buyNowItem.price, quantity: buyNowItem.quantity }]
    : cartItems

  const subtotal = items.reduce((sum, item) => sum + Number(item.price ?? 0) * item.quantity, 0)

  if (checkingBuyNow) {
    return <section className="min-h-[60vh] bg-canvas pt-[96px]" />
  }

  const clearFieldError = (name: FieldName) => (_e: ChangeEvent<HTMLInputElement>) => {
    setFieldErrors((prev) => {
      if (!prev[name]) return prev
      const next = { ...prev }
      delete next[name]
      return next
    })
  }

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setError(null)
    const form = new FormData(e.currentTarget)
    const get = (name: string) => String(form.get(name) ?? '').trim()

    const errors = validate(form)
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors)
      const firstInvalid = Object.keys(errors)[0]
      const el = e.currentTarget.elements.namedItem(firstInvalid)
      if (el instanceof HTMLInputElement) el.focus()
      return
    }
    setFieldErrors({})

    setSubmitting(true)
    try {
      const order = await createOrder({
        customer_name: get('customer_name'),
        customer_email: get('customer_email'),
        customer_phone: get('customer_phone'),
        address: {
          line1: get('line1'),
          line2: get('line2') || undefined,
          city: get('city'),
          state: get('state'),
          postal_code: get('postal_code'),
          country: get('country') || 'India',
        },
        items: items.map((item) => ({ book_id: item.bookId, quantity: item.quantity })),
      })
      if (!buyNowItem) clear()
      setPlacedOrder(order)
    } catch (err) {
      setError(err instanceof OrderApiError ? err.message : 'Something went wrong. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  if (items.length === 0 && !placedOrder) {
    return (
      <section className="grid min-h-[60vh] place-items-center bg-canvas pt-[96px]">
        {CHECKOUT_SEO}
        <Container className="text-center">
          <p className="font-display text-2xl font-semibold text-ink">Your cart is empty.</p>
          <Link to="/bookstore" className="btn-brand mt-7 inline-flex h-11 px-6">
            Browse the bookstore
          </Link>
        </Container>
      </section>
    )
  }

  if (placedOrder) {
    const orderNumber = placedOrder.id.slice(0, 8).toUpperCase()
    const bookTitle =
      placedOrder.items.length > 0
        ? placedOrder.items.map((i) => i.title_snapshot).join(', ')
        : items.map((i) => i.title).join(', ')
    const total = formatPrice(placedOrder.total)

    return (
      <section className="bg-canvas pb-20 pt-[112px]">
        {CHECKOUT_SEO}
        <Container className="max-w-lg">
          <Reveal>
            <div className="card p-6 text-center sm:p-8">
              <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-brand-50">
                <CheckCircle2 className="h-7 w-7 text-brand-600" />
              </div>
              <h1 className="mt-5 font-display text-2xl font-semibold text-ink">
                Order placed — choose a payment method
              </h1>

              <dl className="mt-6 space-y-2.5 rounded-xl border border-line bg-white/60 p-4 text-left text-[13.5px]">
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-soft">Order number</dt>
                  <dd className="font-mono font-medium text-ink">{orderNumber}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-soft">Book</dt>
                  <dd className="text-right font-medium text-ink">{bookTitle}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-soft">Total amount</dt>
                  <dd className="font-semibold text-ink">{total}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-soft">Status</dt>
                  <dd className="font-medium text-ink">Awaiting payment</dd>
                </div>
              </dl>

              <p className="mt-6 text-[13.5px] font-medium text-ink">Pay with</p>
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {PAYMENT_METHODS.map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setPaymentMessage(label)}
                    className="flex flex-col items-center gap-2 rounded-xl border border-line-2 bg-white px-3 py-4 text-[12.5px] font-medium text-ink transition-colors hover:border-brand-400 hover:bg-brand-50"
                  >
                    <Icon className="h-6 w-6 text-brand-600" aria-hidden="true" />
                    {label}
                  </button>
                ))}
              </div>

              {paymentMessage && (
                <div role="alert" className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-left text-[13px] text-amber-800">
                  <p className="font-semibold">{paymentMessage} selected</p>
                  <p className="mt-1">
                    Online payment is not available yet. This is a demonstration only. No payment
                    has been processed.
                  </p>
                </div>
              )}

              <p className="mt-6 text-[13px] leading-relaxed text-ink-soft">
                Your order stays <strong className="text-ink">awaiting payment</strong> — our team
                will reach out at <strong className="text-ink">{placedOrder.customer_email}</strong>{' '}
                to arrange payment and delivery.
              </p>

              <Link to="/bookstore" className="btn-brand mt-7 inline-flex h-11 px-6">
                Return to bookstore
              </Link>
            </div>
          </Reveal>
        </Container>
      </section>
    )
  }

  return (
    <section className="bg-canvas pb-20 pt-[112px]">
      {CHECKOUT_SEO}
      <Container>
        <Reveal>
          <h1 className="font-display text-3xl font-semibold text-ink">Checkout</h1>
          <p className="mt-2 max-w-xl text-[14.5px] text-ink-soft">
            We collect your order details below — there's no payment to complete here. Your order
            is saved as <strong className="text-ink">awaiting payment</strong> and our team will
            follow up to confirm payment and delivery.
          </p>
        </Reveal>

        <div className="mt-8 grid gap-10 lg:grid-cols-[1fr,340px]">
          <Reveal delay={0.05}>
            <form onSubmit={handleSubmit} noValidate className="card space-y-5 p-6 sm:p-8">
              <div>
                <h2 className="font-display text-[15px] font-semibold text-ink">Contact details</h2>
                <div className="mt-3 grid gap-4 sm:grid-cols-2">
                  <label className="block">
                    <span className="text-[13px] font-medium text-ink-soft">
                      Full name
                      <RequiredMark />
                    </span>
                    <input
                      name="customer_name"
                      placeholder="Enter your full name"
                      maxLength={120}
                      aria-invalid={Boolean(fieldErrors.customer_name)}
                      aria-describedby={fieldErrors.customer_name ? 'customer_name-error' : undefined}
                      onChange={clearFieldError('customer_name')}
                      className="mt-1.5 h-11 w-full rounded-xl border border-line-2 bg-white px-3.5 text-[14px] outline-none focus:border-brand-400 aria-invalid:border-red-400"
                    />
                    <FieldError id="customer_name-error" message={fieldErrors.customer_name} />
                  </label>
                  <label className="block">
                    <span className="text-[13px] font-medium text-ink-soft">
                      Email
                      <RequiredMark />
                    </span>
                    <input
                      name="customer_email"
                      type="email"
                      placeholder="Enter your email address"
                      aria-invalid={Boolean(fieldErrors.customer_email)}
                      aria-describedby={fieldErrors.customer_email ? 'customer_email-error' : undefined}
                      onChange={clearFieldError('customer_email')}
                      className="mt-1.5 h-11 w-full rounded-xl border border-line-2 bg-white px-3.5 text-[14px] outline-none focus:border-brand-400 aria-invalid:border-red-400"
                    />
                    <FieldError id="customer_email-error" message={fieldErrors.customer_email} />
                  </label>
                  <label className="block sm:col-span-2">
                    <span className="text-[13px] font-medium text-ink-soft">
                      Phone
                      <RequiredMark />
                    </span>
                    <input
                      name="customer_phone"
                      type="tel"
                      placeholder="Enter your mobile number"
                      maxLength={32}
                      aria-invalid={Boolean(fieldErrors.customer_phone)}
                      aria-describedby={fieldErrors.customer_phone ? 'customer_phone-error' : undefined}
                      onChange={clearFieldError('customer_phone')}
                      className="mt-1.5 h-11 w-full rounded-xl border border-line-2 bg-white px-3.5 text-[14px] outline-none focus:border-brand-400 aria-invalid:border-red-400"
                    />
                    <FieldError id="customer_phone-error" message={fieldErrors.customer_phone} />
                  </label>
                </div>
              </div>

              <div>
                <h2 className="font-display text-[15px] font-semibold text-ink">Delivery address</h2>
                <div className="mt-3 grid gap-4">
                  <label className="block">
                    <span className="text-[13px] font-medium text-ink-soft">
                      Address line 1
                      <RequiredMark />
                    </span>
                    <input
                      name="line1"
                      placeholder="Enter your house number, street and area"
                      maxLength={255}
                      aria-invalid={Boolean(fieldErrors.line1)}
                      aria-describedby={fieldErrors.line1 ? 'line1-error' : undefined}
                      onChange={clearFieldError('line1')}
                      className="mt-1.5 h-11 w-full rounded-xl border border-line-2 bg-white px-3.5 text-[14px] outline-none focus:border-brand-400 aria-invalid:border-red-400"
                    />
                    <FieldError id="line1-error" message={fieldErrors.line1} />
                  </label>
                  <label className="block">
                    <span className="text-[13px] font-medium text-ink-soft">
                      Address line 2 <span className="text-ink-faint">(Optional)</span>
                    </span>
                    <input
                      name="line2"
                      placeholder="Apartment, landmark or additional address details"
                      maxLength={255}
                      className="mt-1.5 h-11 w-full rounded-xl border border-line-2 bg-white px-3.5 text-[14px] outline-none focus:border-brand-400"
                    />
                  </label>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block">
                      <span className="text-[13px] font-medium text-ink-soft">
                        City
                        <RequiredMark />
                      </span>
                      <input
                        name="city"
                        placeholder="Enter your city"
                        maxLength={120}
                        aria-invalid={Boolean(fieldErrors.city)}
                        aria-describedby={fieldErrors.city ? 'city-error' : undefined}
                        onChange={clearFieldError('city')}
                        className="mt-1.5 h-11 w-full rounded-xl border border-line-2 bg-white px-3.5 text-[14px] outline-none focus:border-brand-400 aria-invalid:border-red-400"
                      />
                      <FieldError id="city-error" message={fieldErrors.city} />
                    </label>
                    <label className="block">
                      <span className="text-[13px] font-medium text-ink-soft">
                        State
                        <RequiredMark />
                      </span>
                      <input
                        name="state"
                        placeholder="Enter your state"
                        maxLength={120}
                        aria-invalid={Boolean(fieldErrors.state)}
                        aria-describedby={fieldErrors.state ? 'state-error' : undefined}
                        onChange={clearFieldError('state')}
                        className="mt-1.5 h-11 w-full rounded-xl border border-line-2 bg-white px-3.5 text-[14px] outline-none focus:border-brand-400 aria-invalid:border-red-400"
                      />
                      <FieldError id="state-error" message={fieldErrors.state} />
                    </label>
                    <label className="block">
                      <span className="text-[13px] font-medium text-ink-soft">
                        Postal code
                        <RequiredMark />
                      </span>
                      <input
                        name="postal_code"
                        placeholder="Enter your PIN code"
                        maxLength={20}
                        aria-invalid={Boolean(fieldErrors.postal_code)}
                        aria-describedby={fieldErrors.postal_code ? 'postal_code-error' : undefined}
                        onChange={clearFieldError('postal_code')}
                        className="mt-1.5 h-11 w-full rounded-xl border border-line-2 bg-white px-3.5 text-[14px] outline-none focus:border-brand-400 aria-invalid:border-red-400"
                      />
                      <FieldError id="postal_code-error" message={fieldErrors.postal_code} />
                    </label>
                    <label className="block">
                      <span className="text-[13px] font-medium text-ink-soft">
                        Country
                        <RequiredMark />
                      </span>
                      <input
                        name="country"
                        defaultValue="India"
                        placeholder="Enter your country"
                        maxLength={120}
                        aria-invalid={Boolean(fieldErrors.country)}
                        aria-describedby={fieldErrors.country ? 'country-error' : undefined}
                        onChange={clearFieldError('country')}
                        className="mt-1.5 h-11 w-full rounded-xl border border-line-2 bg-white px-3.5 text-[14px] outline-none focus:border-brand-400 aria-invalid:border-red-400"
                      />
                      <FieldError id="country-error" message={fieldErrors.country} />
                    </label>
                  </div>
                </div>
              </div>

              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13.5px] text-red-700">
                  {error}
                </div>
              )}

              <button type="submit" disabled={submitting} className="btn-brand h-12 w-full disabled:opacity-60">
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Placing order…
                  </>
                ) : (
                  'Place order'
                )}
              </button>
              <p className="text-center text-[12px] text-ink-faint">
                No payment is collected now. Placing this order does not charge you anything.
              </p>
            </form>
          </Reveal>

          <Reveal delay={0.1}>
            <div className="card sticky top-28 p-6">
              <h2 className="font-display text-lg font-semibold text-ink">Order summary</h2>
              <ul className="mt-4 space-y-3">
                {items.map((item) => (
                  <li key={item.bookId} className="flex justify-between gap-3 text-[13.5px]">
                    <span className="text-ink-soft">
                      {item.title} <span className="text-ink-faint">× {item.quantity}</span>
                    </span>
                    <span className="shrink-0 font-medium text-ink">
                      {formatPrice((Number(item.price ?? 0) * item.quantity).toFixed(2))}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-[15px] font-semibold text-ink">
                <span>Total</span>
                <span>{formatPrice(subtotal.toFixed(2))}</span>
              </div>
            </div>
          </Reveal>
        </div>
      </Container>
    </section>
  )
}
