import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import AdminRegistrationDetail from './AdminRegistrationDetail'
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
    <MemoryRouter initialEntries={['/admin/registrations/r1']}>
      <Routes>
        <Route path="/admin/registrations/:id" element={<AdminRegistrationDetail />} />
        <Route path="/admin/registrations" element={<div>Registrations list</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('AdminRegistrationDetail delete flow', () => {
  it('confirms, identifying the registrant, before deleting and navigating back to the list', async () => {
    const user = userEvent.setup()
    vi.spyOn(adminLib, 'fetchAdminRegistration').mockResolvedValue(REGISTRATION)
    vi.spyOn(adminLib, 'fetchAuditLog').mockResolvedValue({ items: [], total: 0, limit: 50, offset: 0 })
    const deleteSpy = vi.spyOn(adminLib, 'deleteAdminRegistration').mockResolvedValue(undefined)

    renderPage()

    await waitFor(() => expect(screen.getByText('Jane Customer')).toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Delete registration' }))

    const dialog = screen.getByRole('dialog')
    expect(dialog).toBeInTheDocument()
    expect(dialog.textContent).toContain('Jane Customer')
    expect(dialog.textContent).toContain('jane@example.com')
    expect(deleteSpy).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Delete' }))

    await waitFor(() => expect(deleteSpy).toHaveBeenCalledWith('r1'))
    await waitFor(() => expect(screen.getByText('Registrations list')).toBeInTheDocument())
  })

  it('cancelling the confirmation keeps the registration', async () => {
    const user = userEvent.setup()
    vi.spyOn(adminLib, 'fetchAdminRegistration').mockResolvedValue(REGISTRATION)
    vi.spyOn(adminLib, 'fetchAuditLog').mockResolvedValue({ items: [], total: 0, limit: 50, offset: 0 })
    const deleteSpy = vi.spyOn(adminLib, 'deleteAdminRegistration').mockResolvedValue(undefined)

    renderPage()

    await waitFor(() => expect(screen.getByText('Jane Customer')).toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Delete registration' }))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(deleteSpy).not.toHaveBeenCalled()
  })
})
