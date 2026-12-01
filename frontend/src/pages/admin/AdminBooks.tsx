import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Check, ChevronLeft, ChevronRight, Loader2, Plus } from 'lucide-react'
import AdminLayout from '../../components/admin/AdminLayout'
import {
  AdminApiError,
  fetchAdminBooks,
  updateAdminBook,
  type AdminBookOut,
  type StockStatus,
} from '../../lib/admin'

const STOCK_STATUSES: StockStatus[] = ['instock', 'outofstock', 'onbackorder']
const PAGE_SIZE = 25

const PUBLISHED_FILTERS: { label: string; value: 'true' | 'false' | '' }[] = [
  { label: 'All', value: '' },
  { label: 'Published', value: 'true' },
  { label: 'Unpublished', value: 'false' },
]

interface RowState {
  stock_quantity: string
  stock_status: StockStatus
  is_published: boolean
  saving: boolean
  saved: boolean
  error: string | null
}

function rowStateFrom(book: AdminBookOut): RowState {
  return {
    stock_quantity: String(book.stock_quantity),
    stock_status: book.stock_status,
    is_published: book.is_published,
    saving: false,
    saved: false,
    error: null,
  }
}

const isbnBadgeClass: Record<AdminBookOut['isbn_verification'], string> = {
  verified: 'border-brand-200 bg-brand-50 text-brand-700',
  unresolved: 'border-gold/30 bg-gold/10 text-ink-soft',
  missing: 'text-ink-faint',
}

export default function AdminBooks() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  const qParam = searchParams.get('q') ?? ''
  const isPublishedParam = (searchParams.get('is_published') ?? '') as 'true' | 'false' | ''
  const stockStatusParam = (searchParams.get('stock_status') ?? '') as StockStatus | ''
  const offset = Number(searchParams.get('offset') ?? '0') || 0

  const [qInput, setQInput] = useState(qParam)
  const [books, setBooks] = useState<AdminBookOut[] | null>(null)
  const [total, setTotal] = useState<number | null>(null)
  const [rows, setRows] = useState<Record<string, RowState>>({})
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => setQInput(qParam), [qParam])

  useEffect(() => {
    setBooks(null)
    fetchAdminBooks({
      limit: PAGE_SIZE,
      offset,
      q: qParam || undefined,
      isPublished: isPublishedParam === '' ? undefined : isPublishedParam === 'true',
      stockStatus: stockStatusParam || undefined,
    })
      .then((res) => {
        setBooks(res.items)
        setTotal(res.total)
        setRows(Object.fromEntries(res.items.map((b) => [b.id, rowStateFrom(b)])))
      })
      .catch((err) => {
        if (err instanceof AdminApiError && err.status === 401) {
          navigate('/admin/login', { replace: true })
          return
        }
        setLoadError(err instanceof AdminApiError ? err.message : 'Something went wrong.')
      })
  }, [navigate, qParam, isPublishedParam, stockStatusParam, offset])

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams)
    if (value) next.set(key, value)
    else next.delete(key)
    next.delete('offset') // any filter change resets to page 1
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

  const updateRow = (id: string, patch: Partial<RowState>) => {
    setRows((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }))
  }

  const isDirty = (book: AdminBookOut, row: RowState) =>
    row.stock_quantity !== String(book.stock_quantity) ||
    row.stock_status !== book.stock_status ||
    row.is_published !== book.is_published

  const handleSave = async (book: AdminBookOut) => {
    const row = rows[book.id]
    const qty = Number(row.stock_quantity)
    if (!Number.isInteger(qty) || qty < 0) {
      updateRow(book.id, { error: 'Stock quantity must be a whole number, 0 or more.' })
      return
    }

    updateRow(book.id, { saving: true, error: null, saved: false })
    try {
      const updated = await updateAdminBook(book.id, {
        stock_quantity: qty,
        stock_status: row.stock_status,
        is_published: row.is_published,
      })
      setBooks((prev) => prev && prev.map((b) => (b.id === book.id ? updated : b)))
      updateRow(book.id, { saving: false, saved: true })
      setTimeout(() => updateRow(book.id, { saved: false }), 1500)
    } catch (err) {
      updateRow(book.id, {
        saving: false,
        error: err instanceof AdminApiError ? err.message : 'Something went wrong.',
      })
    }
  }

  const hasNextPage = total != null && offset + PAGE_SIZE < total
  const hasPrevPage = offset > 0

  return (
    <AdminLayout>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-[15px] font-semibold text-ink">
            Inventory {total != null ? `(${total} books)` : ''}
          </h2>
          <p className="mt-1 text-[13px] text-ink-soft">
            Stock quantity is the single source of truth for checkout — it stays at 0 until you
            set a real number here.
          </p>
        </div>
        <Link to="/admin/books/new" className="btn-brand h-10 px-4 text-[13.5px]">
          <Plus className="h-4 w-4" /> Add New Book
        </Link>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
          <input
            type="text"
            placeholder="Search title, author, ISBN…"
            value={qInput}
            onChange={(e) => setQInput(e.target.value)}
            className="h-9 w-64 rounded-lg border border-line-2 bg-white px-3 text-[13px]"
          />
          <button type="submit" className="btn-ghost h-9 px-3 text-[12.5px]">
            Search
          </button>
        </form>

        <div className="flex gap-1.5">
          {PUBLISHED_FILTERS.map((f) => (
            <button
              key={f.label}
              type="button"
              onClick={() => setParam('is_published', f.value)}
              className={`rounded-full border px-3 py-1.5 text-[12.5px] font-medium transition-colors ${
                isPublishedParam === f.value
                  ? 'border-brand-500 bg-brand-50 text-brand-700'
                  : 'border-line text-ink-soft hover:border-ink/40'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <select
          value={stockStatusParam}
          onChange={(e) => setParam('stock_status', e.target.value)}
          className="h-9 rounded-lg border border-line-2 bg-white px-2 text-[13px]"
        >
          <option value="">All stock statuses</option>
          {STOCK_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {loadError && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13.5px] text-red-700">
          {loadError}
        </div>
      )}

      {!books && !loadError && (
        <div className="mt-10 flex items-center justify-center gap-2 py-10 text-ink-soft">
          <Loader2 className="h-5 w-5 animate-spin" /> Loading…
        </div>
      )}

      {books && books.length === 0 && !loadError && (
        <div className="mt-4 card p-8 text-center text-[14px] text-ink-soft">
          No books match these filters.
        </div>
      )}

      {books && books.length > 0 && (
        <div className="card mt-4 overflow-x-auto">
          <table className="w-full text-left text-[13.5px]">
            <thead>
              <tr className="border-b border-line text-ink-faint">
                <th className="px-4 py-3 font-medium">Title</th>
                <th className="px-4 py-3 font-medium">ISBN</th>
                <th className="px-4 py-3 font-medium">Price</th>
                <th className="px-4 py-3 font-medium">Stock status</th>
                <th className="px-4 py-3 font-medium">Stock qty</th>
                <th className="px-4 py-3 font-medium">Published</th>
                <th className="px-4 py-3 font-medium" />
              </tr>
            </thead>
            <tbody>
              {books.map((book) => {
                const row = rows[book.id]
                if (!row) return null
                const dirty = isDirty(book, row)
                return (
                  <tr key={book.id} className="border-b border-line align-top last:border-0">
                    <td className="max-w-xs px-4 py-3">
                      <Link
                        to={`/admin/books/${book.id}/edit`}
                        className="font-medium text-ink hover:text-brand-700"
                      >
                        {book.title}
                      </Link>
                      <div className="text-ink-faint">{book.slug}</div>
                      {!book.cover_image_path && (
                        <span className="badge mt-1 border-gold/30 bg-gold/10 text-[11px] text-ink-soft">
                          Cover image required
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`badge ${isbnBadgeClass[book.isbn_verification]}`}>
                        {book.isbn_formatted ?? book.isbn ?? 'pending'}
                        {book.isbn_verification === 'unresolved' && ' ⚠'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-ink">{book.price ? `₹${book.price}` : '—'}</td>
                    <td className="px-4 py-3">
                      <select
                        value={row.stock_status}
                        onChange={(e) =>
                          updateRow(book.id, { stock_status: e.target.value as StockStatus })
                        }
                        className="h-9 rounded-lg border border-line-2 bg-white px-2 text-[13px]"
                      >
                        {STOCK_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <input
                        type="number"
                        min={0}
                        value={row.stock_quantity}
                        onChange={(e) => updateRow(book.id, { stock_quantity: e.target.value })}
                        className="h-9 w-20 rounded-lg border border-line-2 bg-white px-2 text-[13px]"
                      />
                    </td>
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={row.is_published}
                        onChange={(e) => updateRow(book.id, { is_published: e.target.checked })}
                        className="h-4 w-4"
                      />
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        disabled={!dirty || row.saving}
                        onClick={() => handleSave(book)}
                        className="btn-ghost h-9 px-3 text-[12.5px] disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {row.saving ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : row.saved ? (
                          <>
                            <Check className="h-3.5 w-3.5" /> Saved
                          </>
                        ) : (
                          'Save'
                        )}
                      </button>
                      {row.error && <p className="mt-1 text-[12px] text-red-600">{row.error}</p>}
                    </td>
                  </tr>
                )
              })}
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
    </AdminLayout>
  )
}
