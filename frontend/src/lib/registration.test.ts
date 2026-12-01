import { afterEach, describe, expect, it, vi } from 'vitest'
import { RegistrationError, submitRegistration, type RegistrationPayload } from './registration'

afterEach(() => vi.restoreAllMocks())

const PAYLOAD: RegistrationPayload = {
  full_name: 'Jane Customer',
  email: 'jane@example.com',
  phone: '9876543210',
  address_line1: '12 Example Street',
  city: 'Salem',
  state: 'Tamil Nadu',
  country: 'India',
  postal_code: '637103',
  consent_privacy_policy: true,
}

describe('submitRegistration', () => {
  it('POSTs the payload and resolves with the new id', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'r1', status: 'received' }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const id = await submitRegistration(PAYLOAD)

    expect(id).toBe('r1')
    const [url, opts] = fetchMock.mock.calls[0]
    expect(String(url)).toContain('/v1/registrations')
    expect(opts.method).toBe('POST')
    expect(JSON.parse(opts.body)).toEqual(PAYLOAD)
  })

  it('throws RegistrationError with the envelope message on a 409 duplicate', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 409,
        json: async () => ({
          error: { message: "You already have a registration in progress — we'll be in touch." },
        }),
      }),
    )

    await expect(submitRegistration(PAYLOAD)).rejects.toThrow(
      "You already have a registration in progress — we'll be in touch.",
    )
  })

  it('throws RegistrationError with the envelope message on a 422 (e.g. missing consent)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 422,
        json: async () => ({
          error: { message: 'You must agree to the Privacy Policy to register.' },
        }),
      }),
    )

    await expect(submitRegistration({ ...PAYLOAD, consent_privacy_policy: false })).rejects.toBeInstanceOf(
      RegistrationError,
    )
  })

  it('throws a network RegistrationError when fetch rejects', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('boom')))
    await expect(submitRegistration(PAYLOAD)).rejects.toBeInstanceOf(RegistrationError)
  })
})
