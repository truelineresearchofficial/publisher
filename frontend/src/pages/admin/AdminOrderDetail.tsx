import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import AdminLayout from '../../components/admin/AdminLayout'
import ConfirmDialog from '../../components/admin/ConfirmDialog'
import {
  AdminApiError,
  fetchAdminOrder,
  fetchAuditLog,
  updateAdminOrderStatus,
  type AdminOrderDetail as AdminOrderDetailType,
  type AdminSettableOrderStatus,
  type AuditLogEntry,
} from '../../lib/admin'

// Mirrors the backend's documented transition policy (services/orders_admin.py)
// for UI purposes only — the backend is the real authority and re-validates.
const NEXT_STATUS: Record<string, AdminSettableOrderStatus | undefined> = {
  AWAITING_PAYMENT: 'CANCELLED',
  CANCELLED: 'AWAITING_PAYMENT',
}
const NEXT_STATUS_LABEL: Record<AdminSettableOrderStatus, string> = {
  AWAITING_PAYMENT: 'Reopen order',
  CANCELLED: 'Cancel order',
}

export default function AdminOrderDetail() {
  const { orderId } = useParams<{ orderId: string }>()
  const navigate = useNavigate()
  const [order, setOrder] = useState<AdminOrderDetailType | null>(null)
  const [history, setHistory] = useState<AuditLogEntry[]>([])
  const [error, setError] = useState<string | null>(null)
  const [statusError, setStatusError] = useState<string | null>(null)
  const [changingStatus, setChangingStatus] = useState(false)
  const [confirmingCancel, setConfirmingCancel] = useState(false)

  const load = () => {
    if (!orderId) return
    fetchAdminOrder(orderId)
      .then(setOrder)
      .catch((err) => {
        if (err instanceof AdminApiError && err.status === 401) {
          navigate('/admin/login', { replace: true })
          return
        }
        setError(err instanceof AdminApiError ? err.message : 'Something went wrong.')
      })
    fetchAuditLog({ entityType: 'order', entityId: orderId })
      .then((res) => setHistory(res.items))
      .catch(() => {
        /* audit history is supplementary; a failure here shouldn't block the page */
      })
  }

  useEffect(load, [orderId, navigate])

  const handleStatusChange = async () => {
    if (!order) return
    const next = NEXT_STATUS[order.status]
    if (!next) return

    setChangingStatus(true)
    setStatusError(null)
    try {
      const updated = await updateAdminOrderStatus(order.id, next)
      setOrder(updated)
      setConfirmingCancel(false)
      load()
    } catch (err) {
      setStatusError(err instanceof AdminApiError ? err.message : 'Something went wrong.')
      throw err
    } finally {
      setChangingStatus(false)
    }
  }

  // Cancelling (removing) an order is confirmed first; reopening a
  // mistakenly-cancelled one is not destructive and stays one click.
  const handleStatusButtonClick = () => {
    if (!order) return
    const next = NEXT_STATUS[order.status]
    if (next === 'CANCELLED') {
      setConfirmingCancel(true)
      return
    }
    handleStatusChange()
  }

  if (error) {
    return (
      <AdminLayout>
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13.5px] text-red-700">
          {error}
        </div>
      </AdminLayout>
    )
  }

  if (!order) {
    return (
      <AdminLayout>
        <div className="flex items-center justify-center gap-2 py-10 text-ink-soft">
          <Loader2 className="h-5 w-5 animate-spin" /> Loading…
        </div>
      </AdminLayout>
    )
  }

  const next = NEXT_STATUS[order.status]

  return (
    <AdminLayout>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-[15px] font-semibold text-ink">
          Order <span className="font-mono text-ink-soft">{order.id.slice(0, 8)}</span>
        </h2>
        <div className="flex items-center gap-3">
          <span className="badge">{order.status}</span>
          {next && (
            <button
              type="button"
              onClick={handleStatusButtonClick}
              disabled={changingStatus}
              className="btn-ghost h-9 px-4 text-[13px] disabled:opacity-60"
            >
              {changingStatus ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : NEXT_STATUS_LABEL[next]}
            </button>
          )}
        </div>
      </div>
      {statusError && <p className="mt-2 text-[13px] text-red-600">{statusError}</p>}

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <div className="card p-5">
          <h3 className="font-display text-[14px] font-semibold text-ink">Customer</h3>
          <dl className="mt-3 space-y-1.5 text-[13.5px]">
            <div className="flex justify-between gap-4">
              <dt className="text-ink-faint">Name</dt>
              <dd className="text-ink">{order.customer_name}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-ink-faint">Email</dt>
              <dd className="text-ink">{order.customer_email}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-ink-faint">Phone</dt>
              <dd className="text-ink">{order.customer_phone}</dd>
            </div>
          </dl>
        </div>

        <div className="card p-5">
          <h3 className="font-display text-[14px] font-semibold text-ink">Delivery address</h3>
          <p className="mt-3 text-[13.5px] leading-relaxed text-ink">
            {order.address_line1}
            {order.address_line2 && <>, {order.address_line2}</>}
            <br />
            {order.address_city}, {order.address_state} {order.address_postal_code}
            <br />
            {order.address_country}
          </p>
        </div>
      </div>

      <div className="mt-6">
        <h3 className="font-display text-[14px] font-semibold text-ink">Items</h3>
        <div className="card mt-3 overflow-x-auto">
          <table className="w-full text-left text-[13.5px]">
            <thead>
              <tr className="border-b border-line text-ink-faint">
                <th className="px-4 py-3 font-medium">Title (at time of order)</th>
                <th className="px-4 py-3 font-medium">Unit price</th>
                <th className="px-4 py-3 font-medium">Qty</th>
                <th className="px-4 py-3 font-medium">Line total</th>
              </tr>
            </thead>
            <tbody>
              {order.items.map((item) => (
                <tr key={item.book_id} className="border-b border-line last:border-0">
                  <td className="px-4 py-3 text-ink">{item.title_snapshot}</td>
                  <td className="px-4 py-3 text-ink-soft">₹{item.unit_price_snapshot}</td>
                  <td className="px-4 py-3 text-ink-soft">{item.quantity}</td>
                  <td className="px-4 py-3 font-medium text-ink">₹{item.line_total}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={3} className="px-4 py-3 text-right font-medium text-ink-soft">
                  Total
                </td>
                <td className="px-4 py-3 font-display font-semibold text-ink">₹{order.total}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {history.length > 0 && (
        <div className="mt-6">
          <h3 className="font-display text-[14px] font-semibold text-ink">History</h3>
          <ul className="card mt-3 divide-y divide-line">
            {history.map((entry) => (
              <li key={entry.id} className="px-4 py-3 text-[13px]">
                <span className="text-ink">{entry.admin_username}</span>{' '}
                <span className="text-ink-soft">
                  changed status {entry.before?.status as string} →{' '}
                  {entry.after?.status as string}
                </span>{' '}
                <span className="text-ink-faint">
                  ({new Date(entry.created_at).toLocaleString('en-IN')})
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {confirmingCancel && (
        <ConfirmDialog
          title="Remove this order?"
          description={
            <>
              Are you sure you want to remove this order? It stays on record and can be reopened
              later — the customer's registration and other orders are not affected.
            </>
          }
          confirmLabel="Remove"
          onCancel={() => setConfirmingCancel(false)}
          onConfirm={handleStatusChange}
        />
      )}
    </AdminLayout>
  )
}
