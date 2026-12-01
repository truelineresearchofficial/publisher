import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import RequireAdminAuth from './RequireAdminAuth'
import * as adminLib from '../../lib/admin'
import { AdminApiError } from '../../lib/admin'

afterEach(() => vi.restoreAllMocks())

function renderGuarded() {
  return render(
    <MemoryRouter initialEntries={['/admin']}>
      <Routes>
        <Route
          path="/admin"
          element={
            <RequireAdminAuth>
              <div>Protected dashboard content</div>
            </RequireAdminAuth>
          }
        />
        <Route path="/admin/login" element={<div>Login page</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('RequireAdminAuth', () => {
  it('renders protected content once the session check succeeds', async () => {
    vi.spyOn(adminLib, 'fetchAdminMe').mockResolvedValue({
      id: 'a1',
      username: 'admin@example.com',
      last_login_at: null,
    })

    renderGuarded()

    await waitFor(() => expect(screen.getByText('Protected dashboard content')).toBeInTheDocument())
  })

  it('redirects to /admin/login when the session check fails', async () => {
    vi.spyOn(adminLib, 'fetchAdminMe').mockRejectedValue(new AdminApiError('Please log in.', 401))

    renderGuarded()

    await waitFor(() => expect(screen.getByText('Login page')).toBeInTheDocument())
    expect(screen.queryByText('Protected dashboard content')).not.toBeInTheDocument()
  })
})
