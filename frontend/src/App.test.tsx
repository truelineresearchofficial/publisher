import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import App from './App'
import * as adminLib from './lib/admin'

afterEach(() => vi.restoreAllMocks())

describe('App — /admin (Dashboard removed)', () => {
  it('redirects a signed-in admin from /admin to /admin/books instead of a dashboard', async () => {
    vi.spyOn(adminLib, 'fetchAdminMe').mockResolvedValue({
      id: 'a1',
      username: 'admin',
      last_login_at: null,
    })
    vi.spyOn(adminLib, 'fetchAdminBooks').mockResolvedValue({
      items: [],
      total: 0,
      limit: 25,
      offset: 0,
    })

    render(
      <MemoryRouter initialEntries={['/admin']}>
        <App />
      </MemoryRouter>,
    )

    await waitFor(() => expect(screen.getByText(/Inventory/)).toBeInTheDocument())

    expect(screen.queryByText('Dashboard')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Dashboard' })).not.toBeInTheDocument()
  })

  it('still sends an unauthenticated visitor to /admin/login', async () => {
    vi.spyOn(adminLib, 'fetchAdminMe').mockRejectedValue(new adminLib.AdminApiError('Unauthorized', 401))

    render(
      <MemoryRouter initialEntries={['/admin']}>
        <App />
      </MemoryRouter>,
    )

    await waitFor(() => expect(screen.getByText('Admin sign in')).toBeInTheDocument())
  })
})
