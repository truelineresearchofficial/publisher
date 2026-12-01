import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Loader2, Trash2 } from 'lucide-react'
import AdminLayout from '../../components/admin/AdminLayout'
import ConfirmDialog from '../../components/admin/ConfirmDialog'
import {
  AdminApiError,
  deleteAdminRegistration,
  fetchAdminRegistrations,
  type AdminRegistrationOut,
  type RegistrationStatus,
} from '../../lib/admin'

const PAGE_SIZE = 25

const STATUS_FILTERS: { label: string; value: RegistrationStatus | '' }[] = [
  { label: 'All', value: '' },
  { label: 'Pending', value: 'pending' },
  { label: 'In progress', value: 'in_progress' },
  { label: 'Approved', value: 'approved' },
  { label: 'Rejected', value: 'rejected' },
]

const statusBadgeClass: Record<RegistrationStatus, string> = {
  pending: 'border-gold/30 bg-gold/10 text-ink-soft',
  in_progress: 'border-brand-200 bg-brand-50 text-brand-700',
  approved: 'border-brand-200 bg-brand-50 text-brand-700',
  rejected: 'text-ink-faint',
}

export default function AdminRegistrations() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  const qParam = searchParams.get('q') ?? ''
  const statusParam = (searchParams.get('status') ?? '') as RegistrationStatus | ''
  const offset = Number(searchParams.get('offset') ?? '0') || 0

  const [qInput, setQInput] = useState(qParam)
  const [items, setItems] = useState<AdminRegistrationOut[] | null>(null)
  const [total, setTotal] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pendingDelete, setPendingDelete] = useState<AdminRegistrationOut | null>(null)

  useEffect(() => setQInput(qParam), [qParam])

  const load = () => {
    setItems(null)
    fetchAdminRegistrations({
      limit: PAGE_SIZE,
      offset,
      q: qParam || undefined,
      status: statusParam || undefined,
    })
      .then((res) => {
        setItems(res.items)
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

  useEffect(load, [navigate, qParam, statusParam, offset])

  const handleDelete = async () => {
    if (!pendingDelete) return
    await deleteAdminRegistration(pendingDelete.id)
    setPendingDelete(null)
    load()
  }

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams)
    if (value) next.set(key, value)
    else next.delete(key)
    next.delete('offset')
    setSearchParams(next)
  }

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault()
    setParam('q', qInput.trim())
  }

  const goToOffset = (next: number) => {
    const params = new URLSearchParams(searchParams)
    if (next > 0) params.set('offset', String(next))
    else params.delete('offset')
    setSearchParams(params)
  }

  const hasNextPage = total != null && offset + PAGE_SIZE < total
  const hasPrevPage = offset > 0

  return (
    <AdminLayout>
      <h2 className="font-display text-[15px] font-semibold text-ink">
        Registered Customers {total != null ? `(${total})` : ''}
      </h2>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
          <input
            type="text"
            placeholder="Search name, email, phone…"
            value={qInput}
            onChange={(e) => setQInput(e.target.value)}
            className="h-9 w-64 rounded-lg border border-line-2 bg-white px-3 text-[13px]"
          />
          <button type="submit" className="btn-ghost h-9 px-3 text-[12.5px]">
            Search
          </button>
        </form>

        <div className="flex gap-1.5">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.label}
              type="button"
              onClick={() => setParam('status', f.value)}
              className={`rounded-full border px-3 py-1.5 text-[12.5px] font-medium transition-colors ${
                statusParam === f.value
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

      {!items && !error && (
        <div className="mt-10 flex items-center justify-center gap-2 py-10 text-ink-soft">
          <Loader2 className="h-5 w-5 animate-spin" /> Loading…
        </div>
      )}

      {items && items.length === 0 && !error && (
        <div className="mt-4 card p-8 text-center text-[14px] text-ink-soft">
          No registrations match these filters.
        </div>
      )}

      {items && items.length > 0 && (
        <div className="card mt-4 overflow-x-auto">
          <table className="w-full text-left text-[13.5px]">
            <thead>
              <tr className="border-b border-line text-ink-faint">
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Email</th>
                <th className="px-4 py-3 font-medium">Phone</th>
                <th className="px-4 py-3 font-medium">City</th>
                <th className="px-4 py-3 font-medium">State</th>
                <th className="px-4 py-3 font-medium">Country</th>
                <th className="px-4 py-3 font-medium">Registered</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((reg) => (
                <tr key={reg.id} className="border-b border-line last:border-0 hover:bg-canvas">
                  <td className="px-4 py-3">
                    <Link
                      to={`/admin/registrations/${reg.id}`}
                      className="font-medium text-ink hover:text-brand-700"
                    >
                      {reg.full_name}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-ink-soft">{reg.email}</td>
                  <td className="px-4 py-3 text-ink-soft">{reg.phone}</td>
                  <td className="px-4 py-3 text-ink-soft">{reg.city}</td>
                  <td className="px-4 py-3 text-ink-soft">{reg.state}</td>
                  <td className="px-4 py-3 text-ink-soft">{reg.country}</td>
                  <td className="px-4 py-3 text-ink-soft">
                    {new Date(reg.created_at).toLocaleDateString('en-IN')}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`badge ${statusBadgeClass[reg.status]}`}>
                      {reg.status.replace('_', ' ')}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => setPendingDelete(reg)}
                      aria-label={`Delete registration for ${reg.full_name}`}
                      className="rounded-lg p-1.5 text-ink-faint hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {total != null && total > PAGE_SIZE && (
        <div className="mt-4 flex items-center justify-between">
          <p className="text-[13px] text-ink-soft">
            Showing {offset + 1}–{Math.min(offset + PAGE_SIZE, total)} of {total}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={!hasPrevPage}
              onClick={() => goToOffset(Math.max(0, offset - PAGE_SIZE))}
              className="btn-ghost h-9 px-3 text-[12.5px] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Prev
            </button>
            <button
              type="button"
              disabled={!hasNextPage}
              onClick={() => goToOffset(offset + PAGE_SIZE)}
              className="btn-ghost h-9 px-3 text-[12.5px] disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {pendingDelete && (
        <ConfirmDialog
          title="Delete this registration?"
          description={
            <>
              You're about to permanently delete the registration for{' '}
              <strong className="text-ink">{pendingDelete.full_name}</strong> (
              {pendingDelete.email}). This cannot be undone.
            </>
          }
          confirmLabel="Delete"
          onCancel={() => setPendingDelete(null)}
          onConfirm={handleDelete}
        />
      )}
    </AdminLayout>
  )
}
