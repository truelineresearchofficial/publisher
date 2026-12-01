

import type { ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { LogOut } from 'lucide-react'
import { adminLogout } from '../../lib/admin'

const NAV_ITEMS = [
  { label: 'Books', to: '/admin/books' },
  { label: 'Orders', to: '/admin/orders' },
  { label: 'Registrations', to: '/admin/registrations' },
  { label: 'Audit log', to: '/admin/audit-log' },
]

export default function AdminLayout({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  const { pathname } = useLocation()

  const handleLogout = async () => {
    try {
      await adminLogout()
    } finally {
      navigate('/admin/login', { replace: true })
    }
  }

  return (
    <div className="min-h-screen bg-canvas">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <h1 className="font-display text-lg font-semibold text-ink">Admin</h1>
          <button type="button" onClick={handleLogout} className="btn-ghost h-10 px-4 text-[13.5px]">
            <LogOut className="h-4 w-4" /> Log out
          </button>
        </div>
        <nav className="mx-auto flex max-w-6xl gap-1 px-6">
          {NAV_ITEMS.map((item) => {
            const active = pathname.startsWith(item.to)
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`border-b-2 px-3 py-2.5 text-[13.5px] font-medium transition-colors ${
                  active
                    ? 'border-brand-500 text-ink'
                    : 'border-transparent text-ink-soft hover:text-ink'
                }`}
              >
                {item.label}
              </Link>
            )
          })}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-10">{children}</main>
    </div>
  )
}
