import { useEffect, useState, type ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { fetchAdminMe } from '../../lib/admin'

/**
 * Frontend route guard — a UX convenience only. The real access-control
 * boundary is the backend's `require_admin` dependency on every admin API
 * route; this just avoids flashing admin UI before that check comes back.
 */
export default function RequireAdminAuth({ children }: { children: ReactNode }) {
  const [state, setState] = useState<'checking' | 'ok' | 'denied'>('checking')

  useEffect(() => {
    let cancelled = false
    fetchAdminMe()
      .then(() => {
        if (!cancelled) setState('ok')
      })
      .catch(() => {
        if (!cancelled) setState('denied')
      })
    return () => {
      cancelled = true
    }
  }, [])

  if (state === 'checking') {
    return (
      <div className="grid min-h-screen place-items-center bg-canvas">
        <Loader2 className="h-6 w-6 animate-spin text-ink-faint" />
      </div>
    )
  }
  if (state === 'denied') return <Navigate to="/admin/login" replace />
  return <>{children}</>
}
