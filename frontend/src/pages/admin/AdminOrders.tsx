import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import AdminLayout from '../../components/admin/AdminLayout'
import ConfirmDialog from '../../components/admin/ConfirmDialog'
import {
  AdminApiError,
  fetchAdminOrders,
  updateAdminOrderStatus,
  type AdminOrderListItem,
  type AdminSettableOrderStatus,
} from '../../lib/admin'

const STATUS_FILTERS: { label: string; value: AdminSettableOrderStatus | null }[] = [
  { label: 'All', value: null },
  { label: 'Awaiting payment', value: 'AWAITING_PAYMENT' },
  { label: 'Cancelled', value: 'CANCELLED' },
]

export default function AdminOrders() {
  const navigate = useNavigate()
  const [orders, setOrders] = useState<AdminOrderListItem[] | null>(null)
  const [total, setTotal] = useState<number | null>(null)
  const [statusFilter, setStatusFilter] = useState<AdminSettableOrderStatus | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pendingRemove, setPendingRemove] = useState<AdminOrderListItem | null>(null)
  const [removeError, setRemoveError] = useState<string | null>(null)

  const load = () => {
    setOrders(null)
    fetchAdminOrders({ limit: 100, status: statusFilter ?? undefined })
      .then((res) => {
        setOrders(res.items)
        setTotal(res.total)
      })
      .catch((err) => {
        if (err instanceof AdminApiError && err.status === 401) {
          navigate('/admin/login', { replace: true })
          return
        }
        setError(err instanceof AdminApiError ? err.message : 'Something went wrong.')
      })
  }

  useEffect(load, [navigate, statusFilter])

  // Soft-delete/archive, not a destructive delete: reuses the existing
  // AWAITING_PAYMENT -> CANCELLED transition (audit-logged, reversible,
  // scoped to this one order only — see services/orders_admin.py). Nothing
  // is removed from the database and the customer's registration/other
  // orders are untouched.
  const handleRemove = async () => {
    if (!pendingRemove) return
    setRemoveError(null)
    try {
      await updateAdminOrderStatus(pendingRemove.id, 'CANCELLED')
      setPendingRemove(null)
      load()
    } catch (err) {
      setRemoveError(err instanceof AdminApiError ? err.message : 'Something went wrong.')
      throw err
    }
  }

  return (
    <AdminLayout>
      <div className="flex items-center justify-between">
        <h2 className="font-display text-[15px] font-semibold text-ink">
          Orders {total != null ? `(${total})` : ''}
        </h2>
        <div className="flex gap-1.5">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.label}
              type="button"
              onClick={() => setStatusFilter(f.value)}
              className={`rounded-full border px-3 py-1.5 text-[12.5px] font-medium transition-colors ${
                statusFilter === f.value
                  ? 'border-brand-500 bg-brand-50 text-brand-700'
                  : 'border-line text-ink-soft hover:border-ink/40'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13.5px] text-red-700">
          {error}
        </div>
      )}

      {!orders && !error && (
        <div className="mt-10 flex items-center justify-center gap-2 py-10 text-ink-soft">
          <Loader2 className="h-5 w-5 animate-spin" /> Loading…
        </div>
      )}

      {orders && (
        <div className="card mt-4 overflow-x-auto">
          {orders.length === 0 ? (
            <p className="p-6 text-[14px] text-ink-soft">No orders match this filter.</p>
          ) : (
            <table className="w-full text-left text-[13.5px]">
              <thead>
                <tr className="border-b border-line text-ink-faint">
                  <th className="px-5 py-3 font-medium">Customer</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Items</th>
                  <th className="px-5 py-3 font-medium">Total</th>
                  <th className="px-5 py-3 font-medium">Placed</th>
                  <th className="px-5 py-3 font-medium">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => (
                  <tr key={order.id} className="border-b border-line last:border-0 hover:bg-canvas">
                    <td className="px-5 py-3">
                      <Link
                        to={`/admin/orders/${order.id}`}
                        className="font-medium text-ink hover:text-brand-700"
                      >
                        {order.customer_name}
                      </Link>
                      <div className="text-ink-faint">{order.customer_email}</div>
                    </td>
                    <td className="px-5 py-3">
                      <span className="badge">{order.status}</span>
                    </td>
                    <td className="px-5 py-3 text-ink-soft">{order.item_count}</td>
                    <td className="px-5 py-3 font-medium text-ink">₹{order.total}</td>
                    <td className="px-5 py-3 text-ink-soft">
                      {new Date(order.created_at).toLocaleString('en-IN')}
                    </td>
                    <td className="px-5 py-3 text-right">
                      {order.status === 'AWAITING_PAYMENT' && (
                        <button
                          type="button"
                          onClick={() => {
                            setRemoveError(null)
                            setPendingRemove(order)
                          }}
                          className="rounded-full border border-red-200 px-3 py-1.5 text-[12.5px] font-medium text-red-600 transition-colors hover:bg-red-50"
                        >
                          Remove
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {pendingRemove && (
        <ConfirmDialog
          title="Remove this order?"
          description={
            <>
              Are you sure you want to remove this order? This cancels the order placed by{' '}
              <strong>{pendingRemove.customer_name}</strong> ({pendingRemove.customer_email}) —
              it stays on record and can be reopened later, and the customer's registration and
              other orders are not affected.
              {removeError && <span className="mt-2 block text-red-600">{removeError}</span>}
            </>
          }
          confirmLabel="Remove"
          onCancel={() => setPendingRemove(null)}
          onConfirm={handleRemove}
        />
      )}
    </AdminLayout>
  )
}
