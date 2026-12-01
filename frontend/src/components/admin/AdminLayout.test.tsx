import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import AdminLayout from './AdminLayout'

function renderNav(initialPath = '/admin/books') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <AdminLayout>
        <p>content</p>
      </AdminLayout>
    </MemoryRouter>,
  )
}

describe('AdminLayout navigation', () => {
  it('does not render a Dashboard tab', () => {
    renderNav()
    expect(screen.queryByRole('link', { name: 'Dashboard' })).not.toBeInTheDocument()
  })

  it('lists Books, Orders, Registrations, Audit log in that order, with Books first', () => {
    renderNav()
    const links = screen.getAllByRole('link')
    expect(links.map((l) => l.textContent)).toEqual(['Books', 'Orders', 'Registrations', 'Audit log'])
  })

  it('highlights Books as active when on /admin/books', () => {
    renderNav('/admin/books')
    expect(screen.getByRole('link', { name: 'Books' })).toHaveClass('border-brand-500')
  })

  it('highlights Orders as active when on an order detail page', () => {
    renderNav('/admin/orders/o1')
    expect(screen.getByRole('link', { name: 'Orders' })).toHaveClass('border-brand-500')
    expect(screen.getByRole('link', { name: 'Books' })).not.toHaveClass('border-brand-500')
  })
})
