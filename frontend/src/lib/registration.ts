/// <reference types="vite/client" />

// Same-origin in production (host nginx routes /api -> backend container).
const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? '/api'

export class RegistrationError extends Error {}

export interface RegistrationPayload {
  full_name: string
  email: string
  phone: string
  address_line1: string
  city: string
  state: string
  country: string
  postal_code: string
  consent_privacy_policy: boolean
  website?: string // honeypot
}

/**
 * POST a customer-registration submission. Resolves with the new
 * registration id on 2xx; throws RegistrationError (with a user-facing
 * message, e.g. the 409 "already registered" case) otherwise.
 *
 * Deliberately its own helper, not `submitForm` — that one is tied to the
 * closed `/v1/submissions` discriminated-union schema, which registrations
 * (their own table, their own admin status workflow) don't belong in.
 */
export async function submitRegistration(payload: RegistrationPayload): Promise<string> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 15000)
  try {
    const res = await fetch(`${API_BASE}/v1/registrations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    })
    if (!res.ok) {
      let message = 'Something went wrong. Please try again.'
      try {
        const body = await res.json()
        if (body?.error?.message) message = body.error.message
      } catch {
        /* non-JSON error body — keep the default message */
      }
      throw new RegistrationError(message)
    }
    const body = await res.json()
    return body.id as string
  } catch (err) {
    if (err instanceof RegistrationError) throw err
    throw new RegistrationError('Network error. Please check your connection and try again.')
  } finally {
    clearTimeout(timeout)
  }
}
