import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import AdminLayout from '../../components/admin/AdminLayout'
import ConfirmDialog from '../../components/admin/ConfirmDialog'
import {
  AdminApiError,
  deleteAdminRegistration,
  fetchAdminRegistration,
  fetchAuditLog,
  updateAdminRegistration,
  type AdminRegistrationOut,
  type AuditLogEntry,
  type RegistrationStatus,
} from '../../lib/admin'

const STATUSES: RegistrationStatus[] = ['pending', 'in_progress', 'approved', 'rejected']

export default function AdminRegistrationDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [registration, setRegistration] = useState<AdminRegistrationOut | null>(null)
  const [history, setHistory] = useState<AuditLogEntry[]>([])
  const [error, setError] = useState<string | null>(null)

  const [status, setStatus] = useState<RegistrationStatus>('pending')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)

  const load = () => {
    if (!id) return
    fetchAdminRegistration(id)
      .then((reg) => {
        setRegistration(reg)
        setStatus(reg.status)
        setNotes(reg.admin_notes ?? '')
      })
      .catch((err) => {
        if (err instanceof AdminApiError && err.status === 401) {
          navigate('/admin/login', { replace: true })
          return
        }
        setError(err instanceof AdminApiError ? err.message : 'Something went wrong.')
      })
    fetchAuditLog({ entityType: 'registration', entityId: id })
      .then((res) => setHistory(res.items))
      .catch(() => {
        /* audit history is supplementary; a failure here shouldn't block the page */
      })
  }

  useEffect(load, [id, navigate])

  const isDirty = registration && (status !== registration.status || notes !== (registration.admin_notes ?? ''))

  const handleSave = async () => {
    if (!registration) return
    setSaving(true)
    setSaveError(null)
    try {
      const updated = await updateAdminRegistration(registration.id, {
        status: status !== registration.status ? status : undefined,
        admin_notes: notes !== (registration.admin_notes ?? '') ? notes : undefined,
      })
      setRegistration(updated)
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
      load()
    } catch (err) {
      setSaveError(err instanceof AdminApiError ? err.message : 'Something went wrong.')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!registration) return
    await deleteAdminRegistration(registration.id)
    navigate('/admin/registrations', { replace: true })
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

  if (!registration) {
    return (
      <AdminLayout>
        <div className="flex items-center justify-center gap-2 py-10 text-ink-soft">
          <Loader2 className="h-5 w-5 animate-spin" /> Loading…
        </div>
      </AdminLayout>
    )
  }

  return (
    <AdminLayout>
      <h2 className="font-display text-[15px] font-semibold text-ink">{registration.full_name}</h2>
      <p className="mt-1 text-[13px] text-ink-faint">
        Registered {new Date(registration.created_at).toLocaleString('en-IN')}
      </p>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <div className="card p-5">
          <h3 className="font-display text-[14px] font-semibold text-ink">Contact details</h3>
          <dl className="mt-3 space-y-1.5 text-[13.5px]">
            <div className="flex justify-between gap-4">
              <dt className="text-ink-faint">Email</dt>
              <dd className="text-ink">{registration.email}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-ink-faint">Phone</dt>
              <dd className="text-ink">{registration.phone}</dd>
            </div>
          </dl>
        </div>

        <div className="card p-5">
          <h3 className="font-display text-[14px] font-semibold text-ink">Address</h3>
          <p className="mt-3 text-[13.5px] leading-relaxed text-ink">
            {registration.address_line1}
            <br />
            {registration.city}, {registration.state} {registration.postal_code}
            <br />
            {registration.country}
          </p>
        </div>
      </div>

      <div className="mt-6 card p-5">
        <h3 className="font-display text-[14px] font-semibold text-ink">Review</h3>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-[12.5px] font-medium text-ink-soft">Registration status</span>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as RegistrationStatus)}
              className="mt-1.5 h-10 w-full rounded-lg border border-line-2 bg-white px-3 text-[13.5px]"
            >
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s.replace('_', ' ')}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="mt-4 block">
          <span className="text-[12.5px] font-medium text-ink-soft">
            Internal admin notes (never shown publicly)
          </span>
          <textarea
            rows={4}
            maxLength={5000}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-line-2 bg-white px-3 py-2 text-[13.5px]"
          />
        </label>

        {saveError && <p className="mt-2 text-[13px] text-red-600">{saveError}</p>}

        <button
          type="button"
          disabled={!isDirty || saving}
          onClick={handleSave}
          className="btn-brand mt-4 h-10 px-5 text-[13.5px] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : saved ? 'Saved' : 'Save changes'}
        </button>
      </div>

      {history.length > 0 && (
        <div className="mt-6">
          <h3 className="font-display text-[14px] font-semibold text-ink">History</h3>
          <ul className="card mt-3 divide-y divide-line">
            {history.map((entry) => (
              <li key={entry.id} className="px-4 py-3 text-[13px]">
                <span className="text-ink">{entry.admin_username}</span>{' '}
                <span className="text-ink-soft">
                  {entry.before?.status !== undefined && entry.after?.status !== undefined && (
                    <>
                      changed status {String(entry.before?.status)} → {String(entry.after?.status)}
                    </>
                  )}
                  {entry.after?.admin_notes !== undefined && <>updated notes</>}
                </span>{' '}
                <span className="text-ink-faint">
                  ({new Date(entry.created_at).toLocaleString('en-IN')})
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-6 rounded-xl border border-red-200 bg-red-50 p-5">
        <h3 className="font-display text-[14px] font-semibold text-red-700">Danger zone</h3>
        <p className="mt-1 text-[13px] text-red-700/80">
          Permanently delete this registration. This cannot be undone.
        </p>
        <button
          type="button"
          onClick={() => setShowDeleteConfirm(true)}
          className="btn mt-3 h-9 bg-red-600 px-4 text-[13px] text-white hover:bg-red-700"
        >
          Delete registration
        </button>
      </div>

      {showDeleteConfirm && (
        <ConfirmDialog
          title="Delete this registration?"
          description={
            <>
              You're about to permanently delete the registration for{' '}
              <strong className="text-ink">{registration.full_name}</strong> (
              {registration.email}). This cannot be undone.
            </>
          }
          confirmLabel="Delete"
          onCancel={() => setShowDeleteConfirm(false)}
          onConfirm={handleDelete}
        />
      )}
    </AdminLayout>
  )
}
