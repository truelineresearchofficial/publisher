import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import AdminOrders from './AdminOrders'
import * as adminLib from '../../lib/admin'

afterEach(() => vi.restoreAllMocks())

const ORDER = {
  id: 'o1',
  customer_name: 'Jane Customer',
  customer_email: 'jane@example.com',
  status: 'AWAITING_PAYMENT' as const,
  total: '499.00',
  item_count: 1,
  created_at: '2026-01-01T00:00:00Z',
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/admin/orders']}>
      <AdminOrders />
    </MemoryRouter>,
  )
}

describe('AdminOrders remove flow', () => {
  it('shows a confirmation before removing an order, then refreshes the list', async () => {
    const user = userEvent.setup()
    vi.spyOn(adminLib, 'fetchAdminOrders')
      .mockResolvedValueOnce({ items: [ORDER], total: 1, limit: 100, offset: 0 })
      .mockResolvedValueOnce({ items: [], total: 0, limit: 100, offset: 0 })
    const updateSpy = vi
      .spyOn(adminLib, 'updateAdminOrderStatus')
      .mockResolvedValue({ ...ORDER, status: 'CANCELLED' } as never)

    renderPage()

    await waitFor(() => expect(screen.getByText('Jane Customer')).toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Remove' }))

    const dialog = screen.getByRole('dialog')
    expect(dialog.textContent).toContain('Are you sure you want to remove this order?')
    expect(dialog.textContent).toContain('Jane Customer')
    expect(updateSpy).not.toHaveBeenCalled()

    await user.click(within(dialog).getByRole('button', { name: 'Remove' }))

    await waitFor(() => expect(updateSpy).toHaveBeenCalledWith('o1', 'CANCELLED'))
    expect(adminLib.fetchAdminOrders).toHaveBeenCalledTimes(2)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('cancelling the confirmation does not remove the order', async () => {
    const user = userEvent.setup()
    vi.spyOn(adminLib, 'fetchAdminOrders').mockResolvedValue({
      items: [ORDER],
      total: 1,
      limit: 100,
      offset: 0,
    })
    const updateSpy = vi.spyOn(adminLib, 'updateAdminOrderStatus').mockResolvedValue(ORDER as never)

    renderPage()

    await waitFor(() => expect(screen.getByText('Jane Customer')).toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Remove' }))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(updateSpy).not.toHaveBeenCalled()
  })

  it('does not show a Remove button for an already-cancelled order', async () => {
    vi.spyOn(adminLib, 'fetchAdminOrders').mockResolvedValue({
      items: [{ ...ORDER, status: 'CANCELLED' }],
      total: 1,
      limit: 100,
      offset: 0,
    })

    renderPage()

    await waitFor(() => expect(screen.getByText('Jane Customer')).toBeInTheDocument())

    expect(screen.queryByRole('button', { name: 'Remove' })).not.toBeInTheDocument()
  })
})
