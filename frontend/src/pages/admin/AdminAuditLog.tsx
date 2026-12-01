import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import AdminLayout from '../../components/admin/AdminLayout'
import { AdminApiError, fetchAuditLog, type AuditLogEntry } from '../../lib/admin'

function formatSnapshot(snapshot: Record<string, unknown> | null): string {
  if (!snapshot) return '—'
  return Object.entries(snapshot)
    .map(([k, v]) => `${k}: ${String(v)}`)
    .join(', ')
}

export default function AdminAuditLog() {
  const navigate = useNavigate()
  const [entries, setEntries] = useState<AuditLogEntry[] | null>(null)
  const [total, setTotal] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetchAuditLog({ limit: 100 })
      .then((res) => {
        setEntries(res.items)
        setTotal(res.total)
      })
      .catch((err) => {
        if (err instanceof AdminApiError && err.status === 401) {
          navigate('/admin/login', { replace: true })
          return
        }
        setError(err instanceof AdminApiError ? err.message : 'Something went wrong.')
      })
  }, [navigate])

  return (
    <AdminLayout>
      <h2 className="font-display text-[15px] font-semibold text-ink">
        Audit log {total != null ? `(${total})` : ''}
      </h2>
      <p className="mt-1 text-[13px] text-ink-soft">
        Every inventory and order-status change made through the admin panel.
      </p>

      {error && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13.5px] text-red-700">
          {error}
        </div>
      )}

      {!entries && !error && (
        <div className="mt-10 flex items-center justify-center gap-2 py-10 text-ink-soft">
          <Loader2 className="h-5 w-5 animate-spin" /> Loading…
        </div>
      )}

      {entries && (
        <div className="card mt-4 overflow-x-auto">
          {entries.length === 0 ? (
            <p className="p-6 text-[14px] text-ink-soft">No changes logged yet.</p>
          ) : (
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-line text-ink-faint">
                  <th className="px-4 py-3 font-medium">When</th>
                  <th className="px-4 py-3 font-medium">Admin</th>
                  <th className="px-4 py-3 font-medium">Action</th>
                  <th className="px-4 py-3 font-medium">Entity</th>
                  <th className="px-4 py-3 font-medium">Before</th>
                  <th className="px-4 py-3 font-medium">After</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => (
                  <tr key={entry.id} className="border-b border-line last:border-0">
                    <td className="px-4 py-3 text-ink-soft">
                      {new Date(entry.created_at).toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3 text-ink">{entry.admin_username}</td>
                    <td className="px-4 py-3 text-ink-soft">{entry.action}</td>
                    <td className="px-4 py-3">
                      {entry.entity_type === 'order' ? (
                        <Link
                          to={`/admin/orders/${entry.entity_id}`}
                          className="text-brand-700 hover:underline"
                        >
                          {entry.entity_type}/{entry.entity_id.slice(0, 8)}
                        </Link>
                      ) : (
                        <span className="text-ink-soft">
                          {entry.entity_type}/{entry.entity_id.slice(0, 8)}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-ink-faint">{formatSnapshot(entry.before)}</td>
                    <td className="px-4 py-3 text-ink">{formatSnapshot(entry.after)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </AdminLayout>
  )
}
