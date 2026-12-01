import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import AdminRegistrations from './AdminRegistrations'
import * as adminLib from '../../lib/admin'

afterEach(() => vi.restoreAllMocks())

const REGISTRATION = {
  id: 'r1',
  full_name: 'Jane Customer',
  email: 'jane@example.com',
  phone: '9876543210',
  address_line1: '12 Example Street',
  city: 'Salem',
  state: 'Tamil Nadu',
  country: 'India',
  postal_code: '637103',
  status: 'pending' as const,
  admin_notes: null,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/admin/registrations']}>
      <AdminRegistrations />
    </MemoryRouter>,
  )
}

describe('AdminRegistrations delete flow', () => {
  it('shows a confirmation naming the registrant before deleting, then refreshes the list', async () => {
    const user = userEvent.setup()
    vi.spyOn(adminLib, 'fetchAdminRegistrations')
      .mockResolvedValueOnce({ items: [REGISTRATION], total: 1, limit: 25, offset: 0 })
      .mockResolvedValueOnce({ items: [], total: 0, limit: 25, offset: 0 })
    const deleteSpy = vi.spyOn(adminLib, 'deleteAdminRegistration').mockResolvedValue(undefined)

    renderPage()

    await waitFor(() => expect(screen.getByText('Jane Customer')).toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: /delete registration for jane customer/i }))

    const dialog = screen.getByRole('dialog')
    expect(dialog.textContent).toContain('Jane Customer')
    expect(dialog.textContent).toContain('jane@example.com')
    expect(deleteSpy).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Delete' }))

    await waitFor(() => expect(deleteSpy).toHaveBeenCalledWith('r1'))
    expect(adminLib.fetchAdminRegistrations).toHaveBeenCalledTimes(2)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('cancelling the confirmation does not delete', async () => {
    const user = userEvent.setup()
    vi.spyOn(adminLib, 'fetchAdminRegistrations').mockResolvedValue({
      items: [REGISTRATION],
      total: 1,
      limit: 25,
      offset: 0,
    })
    const deleteSpy = vi.spyOn(adminLib, 'deleteAdminRegistration').mockResolvedValue(undefined)

    renderPage()

    await waitFor(() => expect(screen.getByText('Jane Customer')).toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: /delete registration for jane customer/i }))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(deleteSpy).not.toHaveBeenCalled()
  })

  it('shows an error and keeps the row if deletion fails', async () => {
    const user = userEvent.setup()
    vi.spyOn(adminLib, 'fetchAdminRegistrations').mockResolvedValue({
      items: [REGISTRATION],
      total: 1,
      limit: 25,
      offset: 0,
    })
    vi.spyOn(adminLib, 'deleteAdminRegistration').mockRejectedValue(
      new adminLib.AdminApiError('Registration not found.', 404),
    )

    renderPage()

    await waitFor(() => expect(screen.getByText('Jane Customer')).toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: /delete registration for jane customer/i }))
    await user.click(screen.getByRole('button', { name: 'Delete' }))

    await waitFor(() => expect(screen.getByText('Registration not found.')).toBeInTheDocument())
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })
})
