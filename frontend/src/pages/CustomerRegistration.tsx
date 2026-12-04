import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CheckCircle2 } from 'lucide-react'
import { Container, Reveal, SectionHead } from '../lib/ui'
import { submitRegistration, RegistrationError } from '../lib/registration'
import { Seo } from '../lib/seo'

const FIELD_BASE =
  'h-11 w-full rounded-xl border border-line-2 bg-canvas px-4 text-[14.5px] text-ink focus:border-brand-400 focus:bg-white focus:outline-none'

export default function CustomerRegistration() {
  const [values, setValues] = useState<Record<string, string>>({})
  const [consent, setConsent] = useState(false)
  const [hp, setHp] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)

  const set = (key: string, val: string) => setValues((v) => ({ ...v, [key]: val }))

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      await submitRegistration({
        full_name: values.full_name ?? '',
        email: values.email ?? '',
        phone: values.phone ?? '',
        address_line1: values.address_line1 ?? '',
        city: values.city ?? '',
        state: values.state ?? '',
        country: values.country ?? '',
        postal_code: values.postal_code ?? '',
        consent_privacy_policy: consent,
        website: hp,
      })
      setSent(true)
    } catch (err) {
      setError(err instanceof RegistrationError ? err.message : 'Something went wrong. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="bg-canvas pb-20 pt-[112px] sm:pb-24">
      <Seo
        title="Customer Registration"
        description="Register your details with Trueline Publisher. Our team reviews every registration before it's approved."
        path="/register"
        robots="noindex,follow"
      />
      <Container>
        <SectionHead
          as="h1"
          eyebrow="Register"
          title="Customer Registration"
          intro="Register your details with Trueline Publisher. Our team reviews every registration before it's approved."
        />

        <div className="mx-auto mt-10 max-w-2xl rounded-4xl border border-line bg-white p-7 shadow-card sm:p-10">
          {sent ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <div className="grid h-14 w-14 place-items-center rounded-full bg-brand-50">
                <CheckCircle2 className="h-7 w-7 text-brand-600" />
              </div>
              <h3 className="mt-5 font-display text-xl font-semibold text-ink">
                Thanks — we'll review your registration.
              </h3>
              <p className="mt-2 max-w-sm text-[14.5px] text-ink-soft">
                Our team will get in touch once it's been reviewed.
              </p>
              <Link to="/" className="btn-brand mt-7 inline-flex h-11 px-6">
                Back to home
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
              {/* honeypot — off-screen; bots fill it and are silently dropped */}
              <input
                type="text"
                name="website"
                tabIndex={-1}
                autoComplete="off"
                aria-hidden="true"
                value={hp}
                onChange={(e) => setHp(e.target.value)}
                className="absolute left-[-9999px] h-0 w-0 opacity-0"
              />

              <label className="block sm:col-span-2">
                <span className="text-[13px] font-medium text-ink-soft">Full Name *</span>
                <input
                  required
                  type="text"
                  maxLength={255}
                  value={values.full_name ?? ''}
                  onChange={(e) => set('full_name', e.target.value)}
                  className={`mt-1.5 ${FIELD_BASE}`}
                />
              </label>

              <label className="block">
                <span className="text-[13px] font-medium text-ink-soft">Email Address *</span>
                <input
                  required
                  type="email"
                  value={values.email ?? ''}
                  onChange={(e) => set('email', e.target.value)}
                  className={`mt-1.5 ${FIELD_BASE}`}
                />
              </label>

              <label className="block">
                <span className="text-[13px] font-medium text-ink-soft">Phone Number *</span>
                <input
                  required
                  type="tel"
                  minLength={7}
                  maxLength={32}
                  value={values.phone ?? ''}
                  onChange={(e) => set('phone', e.target.value)}
                  className={`mt-1.5 ${FIELD_BASE}`}
                />
              </label>

              <label className="block sm:col-span-2">
                <span className="text-[13px] font-medium text-ink-soft">Address *</span>
                <input
                  required
                  type="text"
                  maxLength={255}
                  value={values.address_line1 ?? ''}
                  onChange={(e) => set('address_line1', e.target.value)}
                  className={`mt-1.5 ${FIELD_BASE}`}
                />
              </label>

              <label className="block">
                <span className="text-[13px] font-medium text-ink-soft">City *</span>
                <input
                  required
                  type="text"
                  maxLength={120}
                  value={values.city ?? ''}
                  onChange={(e) => set('city', e.target.value)}
                  className={`mt-1.5 ${FIELD_BASE}`}
                />
              </label>

              <label className="block">
                <span className="text-[13px] font-medium text-ink-soft">State *</span>
                <input
                  required
                  type="text"
                  maxLength={120}
                  value={values.state ?? ''}
                  onChange={(e) => set('state', e.target.value)}
                  className={`mt-1.5 ${FIELD_BASE}`}
                />
              </label>

              <label className="block">
                <span className="text-[13px] font-medium text-ink-soft">Country *</span>
                <input
                  required
                  type="text"
                  maxLength={120}
                  value={values.country ?? ''}
                  onChange={(e) => set('country', e.target.value)}
                  className={`mt-1.5 ${FIELD_BASE}`}
                />
              </label>

              <label className="block">
                <span className="text-[13px] font-medium text-ink-soft">PIN / Postal Code *</span>
                <input
                  required
                  type="text"
                  minLength={3}
                  maxLength={20}
                  value={values.postal_code ?? ''}
                  onChange={(e) => set('postal_code', e.target.value)}
                  className={`mt-1.5 ${FIELD_BASE}`}
                />
              </label>

              <label className="flex items-start gap-2.5 sm:col-span-2">
                <input
                  required
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0"
                />
                <span className="text-[13.5px] text-ink-soft">
                  I agree to the{' '}
                  <Link to="/privacy" className="font-medium text-ink underline hover:text-brand-600">
                    Privacy Policy
                  </Link>
                  . *
                </span>
              </label>

              {error && (
                <p className="sm:col-span-2 text-sm font-medium text-red-600" role="alert">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="btn-brand h-12 px-7 sm:col-span-2 disabled:opacity-60"
              >
                {submitting ? 'Submitting…' : 'Register'} <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          )}
        </div>
      </Container>
    </section>
  )
}
