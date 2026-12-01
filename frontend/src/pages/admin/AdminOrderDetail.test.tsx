import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import AdminOrderDetail from './AdminOrderDetail'
import * as adminLib from '../../lib/admin'

afterEach(() => vi.restoreAllMocks())

const ORDER = {
  id: 'o1',
  status: 'AWAITING_PAYMENT',
  total: '499.00',
  customer_name: 'Jane Customer',
  customer_email: 'jane@example.com',
  customer_phone: '9876543210',
  address_line1: '12 Example Street',
  address_line2: null,
  address_city: 'Salem',
  address_state: 'Tamil Nadu',
  address_postal_code: '637103',
  address_country: 'India',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  items: [
    {
      book_id: 'b1',
      title_snapshot: 'Advances in Testing',
      unit_price_snapshot: '499.00',
      quantity: 1,
      line_total: '499.00',
    },
  ],
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/admin/orders/o1']}>
      <Routes>
        <Route path="/admin/orders/:orderId" element={<AdminOrderDetail />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('AdminOrderDetail cancel/remove flow', () => {
  it('confirms before cancelling an AWAITING_PAYMENT order', async () => {
    const user = userEvent.setup()
    vi.spyOn(adminLib, 'fetchAdminOrder').mockResolvedValue(ORDER)
    vi.spyOn(adminLib, 'fetchAuditLog').mockResolvedValue({ items: [], total: 0, limit: 25, offset: 0 })
    const updateSpy = vi
      .spyOn(adminLib, 'updateAdminOrderStatus')
      .mockResolvedValue({ ...ORDER, status: 'CANCELLED' })

    renderPage()

    await waitFor(() => expect(screen.getByRole('button', { name: 'Cancel order' })).toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Cancel order' }))

    const dialog = screen.getByRole('dialog')
    expect(dialog.textContent).toContain('Are you sure you want to remove this order?')
    expect(updateSpy).not.toHaveBeenCalled()

    await user.click(within(dialog).getByRole('button', { name: 'Remove' }))

    await waitFor(() => expect(updateSpy).toHaveBeenCalledWith('o1', 'CANCELLED'))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('cancelling the confirmation dialog does not change the order status', async () => {
    const user = userEvent.setup()
    vi.spyOn(adminLib, 'fetchAdminOrder').mockResolvedValue(ORDER)
    vi.spyOn(adminLib, 'fetchAuditLog').mockResolvedValue({ items: [], total: 0, limit: 25, offset: 0 })
    const updateSpy = vi.spyOn(adminLib, 'updateAdminOrderStatus').mockResolvedValue(ORDER)

    renderPage()

    await waitFor(() => expect(screen.getByRole('button', { name: 'Cancel order' })).toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Cancel order' }))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(updateSpy).not.toHaveBeenCalled()
  })

  it('reopening a cancelled order requires no confirmation', async () => {
    const user = userEvent.setup()
    vi.spyOn(adminLib, 'fetchAdminOrder').mockResolvedValue({ ...ORDER, status: 'CANCELLED' })
    vi.spyOn(adminLib, 'fetchAuditLog').mockResolvedValue({ items: [], total: 0, limit: 25, offset: 0 })
    const updateSpy = vi
      .spyOn(adminLib, 'updateAdminOrderStatus')
      .mockResolvedValue({ ...ORDER, status: 'AWAITING_PAYMENT' })

    renderPage()

    await waitFor(() => expect(screen.getByRole('button', { name: 'Reopen order' })).toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Reopen order' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await waitFor(() => expect(updateSpy).toHaveBeenCalledWith('o1', 'AWAITING_PAYMENT'))
  })
})
