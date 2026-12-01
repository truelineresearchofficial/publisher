import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Loader2, Lock } from 'lucide-react'
import { adminLogin, fetchAdminMe, AdminApiError } from '../../lib/admin'

export default function AdminLogin() {
  const navigate = useNavigate()
  const [checking, setChecking] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    fetchAdminMe()
      .then(() => {
        if (!cancelled) navigate('/admin/books', { replace: true })
      })
      .catch(() => {
        if (!cancelled) setChecking(false)
      })
    return () => {
      cancelled = true
    }
  }, [navigate])

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setError(null)
    const form = new FormData(e.currentTarget)
    const username = String(form.get('username') ?? '').trim()
    const password = String(form.get('password') ?? '')

    setSubmitting(true)
    try {
      await adminLogin(username, password)
      navigate('/admin', { replace: true })
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'Something went wrong. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  if (checking) {
    return (
      <div className="grid min-h-screen place-items-center bg-canvas">
        <Loader2 className="h-6 w-6 animate-spin text-ink-faint" />
      </div>
    )
  }

  return (
    <div className="grid min-h-screen place-items-center bg-canvas px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="grid h-12 w-12 place-items-center rounded-2xl bg-ink text-white">
            <Lock className="h-5 w-5" />
          </div>
          <h1 className="mt-4 font-display text-xl font-semibold text-ink">Admin sign in</h1>
          <p className="mt-1 text-[13.5px] text-ink-soft">Trueline Publisher — internal access only.</p>
        </div>

        <form onSubmit={handleSubmit} className="card space-y-4 p-6">
          <label className="block">
            <span className="text-[13px] font-medium text-ink-soft">Username</span>
            <input
              name="username"
              required
              autoFocus
              autoComplete="username"
              className="mt-1.5 h-11 w-full rounded-xl border border-line-2 bg-white px-3.5 text-[14px] outline-none focus:border-brand-400"
            />
          </label>
          <label className="block">
            <span className="text-[13px] font-medium text-ink-soft">Password</span>
            <input
              name="password"
              type="password"
              required
              autoComplete="current-password"
              className="mt-1.5 h-11 w-full rounded-xl border border-line-2 bg-white px-3.5 text-[14px] outline-none focus:border-brand-400"
            />
          </label>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13.5px] text-red-700">
              {error}
            </div>
          )}

          <button type="submit" disabled={submitting} className="btn-primary h-11 w-full disabled:opacity-60">
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Signing in…
              </>
            ) : (
              'Sign in'
            )}
          </button>
        </form>
      </div>
    </div>
  )
}
