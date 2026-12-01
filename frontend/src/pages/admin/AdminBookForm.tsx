import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Eye, EyeOff, ImagePlus, Loader2, Minus, Plus } from 'lucide-react'
import AdminLayout from '../../components/admin/AdminLayout'
import {
  AdminApiError,
  createAdminBook,
  fetchAdminBook,
  updateAdminBook,
  uploadAdminBookCover,
  type AdminBookOut,
  type BookFormat,
  type StockStatus,
} from '../../lib/admin'
import { resolveCoverUrl } from '../../lib/books'
import { ImageTooLargeError, resizeImageForUpload } from '../../lib/imageResize'

const BOOK_FORMATS: BookFormat[] = ['Paperback', 'Hardcover', 'eBook', 'Other']
const STOCK_STATUSES: StockStatus[] = ['instock', 'outofstock', 'onbackorder']

const FIELD =
  'h-10 w-full rounded-lg border border-line-2 bg-white px-3 text-[13.5px] text-ink focus:border-brand-400 focus:outline-none'
const LABEL = 'text-[12.5px] font-medium text-ink-soft'

function isbnDigitsOrEmpty(raw: string): string {
  return raw.replace(/[^0-9]/g, '')
}

/** Eye / eye-off toggle, placed beside a field's own label. Never disables
 * the field itself — hiding something from the public page must never
 * stop the admin from seeing/editing it here. */
function VisibilityToggle({
  visible,
  onChange,
}: {
  visible: boolean
  onChange: (next: boolean) => void
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!visible)}
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors ${
        visible
          ? 'border-brand-200 bg-brand-50 text-brand-700'
          : 'border-line-2 bg-canvas text-ink-faint'
      }`}
      title={visible ? 'Visible on website' : 'Hidden on website'}
    >
      {visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
      {visible ? 'Visible on website' : 'Hidden on website'}
    </button>
  )
}

interface VisibilityState {
  titleVisible: boolean
  authorVisible: boolean
  bookFormatVisible: boolean
  editionVisible: boolean
  isbnVisible: boolean
  languageVisible: boolean
  coverVisible: boolean
}

const DEFAULT_VISIBILITY: VisibilityState = {
  titleVisible: true,
  authorVisible: true,
  bookFormatVisible: true,
  editionVisible: true,
  isbnVisible: true,
  languageVisible: true,
  coverVisible: true,
}

export default function AdminBookForm() {
  const { id } = useParams<{ id: string }>()
  const isEdit = Boolean(id)
  const navigate = useNavigate()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [loading, setLoading] = useState(isEdit)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [existing, setExisting] = useState<AdminBookOut | null>(null)

  const [title, setTitle] = useState('')
  const [authors, setAuthors] = useState<string[]>([''])
  const [bookFormat, setBookFormat] = useState<BookFormat | ''>('')
  const [edition, setEdition] = useState('')
  const [isbn, setIsbn] = useState('')
  const [price, setPrice] = useState('')
  const [regularPrice, setRegularPrice] = useState('')
  const [stockQuantity, setStockQuantity] = useState('0')
  const [stockStatus, setStockStatus] = useState<StockStatus>('outofstock')
  const [isPublished, setIsPublished] = useState(false)
  const [visibility, setVisibility] = useState<VisibilityState>(DEFAULT_VISIBILITY)

  const [coverFile, setCoverFile] = useState<File | null>(null)
  const [coverPreview, setCoverPreview] = useState<string | null>(null)
  const [coverError, setCoverError] = useState<string | null>(null)
  const [resizingCover, setResizingCover] = useState(false)

  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [isbnWarning, setIsbnWarning] = useState(false)
  const [savedBanner, setSavedBanner] = useState(false)

  /** Resyncs every local field from the authoritative server response —
   * used on initial load AND after every successful save, so the form
   * never shows stale/raw input once the server has normalized anything
   * (e.g. ISBN hyphens stripped). */
  const applyBook = (book: AdminBookOut) => {
    setExisting(book)
    setTitle(book.title)
    setAuthors(book.author ? book.author.split(',').map((a) => a.trim()) : [''])
    setBookFormat((book.book_format as BookFormat) || '')
    setEdition(book.edition ?? '')
    setIsbn(book.isbn ?? '')
    setPrice(book.price ?? '')
    setRegularPrice(book.regular_price ?? '')
    setStockQuantity(String(book.stock_quantity))
    setStockStatus(book.stock_status)
    setIsPublished(book.is_published)
    setVisibility({
      titleVisible: book.title_visible,
      authorVisible: book.author_visible,
      bookFormatVisible: book.book_format_visible,
      editionVisible: book.edition_visible,
      isbnVisible: book.isbn_visible,
      languageVisible: book.language_visible,
      coverVisible: book.cover_visible,
    })
    setCoverPreview(resolveCoverUrl(book.cover_image_path))
    setIsbnWarning(book.isbn_verification === 'unresolved')
  }

  useEffect(() => {
    if (!id) return
    fetchAdminBook(id)
      .then(applyBook)
      .catch((err) => {
        if (err instanceof AdminApiError && err.status === 401) {
          navigate('/admin/login', { replace: true })
          return
        }
        setLoadError(err instanceof AdminApiError ? err.message : 'Something went wrong.')
      })
      .finally(() => setLoading(false))
  }, [id, navigate])

  const handleFileChange = async (file: File | null) => {
    setCoverError(null)
    if (!file) {
      setCoverFile(null)
      setCoverPreview(resolveCoverUrl(existing?.cover_image_path ?? null))
      return
    }

    setResizingCover(true)
    try {
      const resized = await resizeImageForUpload(file)
      setCoverFile(resized)
      setCoverPreview(URL.createObjectURL(resized))
    } catch (err) {
      setCoverError(
        err instanceof ImageTooLargeError
          ? err.message
          : 'Could not process that image. Please try a different file.',
      )
      setCoverFile(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
    } finally {
      setResizingCover(false)
    }
  }

  const addAuthor = () => setAuthors((a) => [...a, ''])
  const removeAuthor = (i: number) => setAuthors((a) => a.filter((_, idx) => idx !== i))
  const setAuthor = (i: number, value: string) =>
    setAuthors((a) => a.map((v, idx) => (idx === i ? value : v)))

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setSaveError(null)
    setSavedBanner(false)

    const isbnDigits = isbnDigitsOrEmpty(isbn)
    if (isbn.trim() && isbnDigits.length !== 13) {
      setSaveError('ISBN must be exactly 13 digits.')
      return
    }

    const qty = Number(stockQuantity)
    if (!Number.isInteger(qty) || qty < 0) {
      setSaveError('Stock quantity must be a whole number, 0 or more.')
      return
    }

    const authorValue = authors.map((a) => a.trim()).filter(Boolean).join(', ')
    const sharedFields = {
      author: authorValue, // '' clears to null server-side — real current value, never dropped
      isbn: isbnDigits, // same — '' clears isbn (and its match confidence) to null
      edition: edition.trim(),
      book_format: bookFormat || null, // Literal type: explicit null is the only way to clear it
      price: price || undefined,
      regular_price: regularPrice || undefined,
      stock_quantity: qty,
      stock_status: stockStatus,
      is_published: isPublished,
      title_visible: visibility.titleVisible,
      author_visible: visibility.authorVisible,
      book_format_visible: visibility.bookFormatVisible,
      edition_visible: visibility.editionVisible,
      isbn_visible: visibility.isbnVisible,
      language_visible: visibility.languageVisible,
      cover_visible: visibility.coverVisible,
    }

    setSaving(true)
    try {
      let book: AdminBookOut
      if (isEdit && id) {
        book = await updateAdminBook(id, { title, ...sharedFields })
      } else {
        book = await createAdminBook({ title, ...sharedFields })
      }

      if (coverFile) {
        book = await uploadAdminBookCover(book.id, coverFile)
      }

      applyBook(book)
      setCoverFile(null)
      setSavedBanner(true)
      setTimeout(() => setSavedBanner(false), 4000)
      if (!isEdit) {
        navigate(`/admin/books/${book.id}/edit`, { replace: true })
      }
    } catch (err) {
      setSaveError(err instanceof AdminApiError ? err.message : 'Something went wrong.')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <AdminLayout>
        <div className="flex items-center justify-center gap-2 py-10 text-ink-soft">
          <Loader2 className="h-5 w-5 animate-spin" /> Loading…
        </div>
      </AdminLayout>
    )
  }

  if (loadError) {
    return (
      <AdminLayout>
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13.5px] text-red-700">
          {loadError}
        </div>
      </AdminLayout>
    )
  }

  return (
    <AdminLayout>
      <h2 className="font-display text-[15px] font-semibold text-ink">
        {isEdit ? `Edit book${existing ? `: ${existing.title}` : ''}` : 'Add New Book'}
      </h2>

      {savedBanner && (
        <div className="mt-4 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-[13.5px] font-medium text-brand-700">
          Saved — the public page now reflects these changes.
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-5 grid gap-6 lg:grid-cols-[220px,1fr]">
        {/* Cover */}
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className={LABEL}>Book Cover Image</span>
            <VisibilityToggle
              visible={visibility.coverVisible}
              onChange={(v) => setVisibility((s) => ({ ...s, coverVisible: v }))}
            />
          </div>
          <div className="mt-1.5 grid aspect-[3/4] w-full place-items-center overflow-hidden rounded-xl border border-dashed border-line-2 bg-canvas">
            {resizingCover ? (
              <Loader2 className="h-6 w-6 animate-spin text-ink-faint" />
            ) : coverPreview ? (
              // eslint-disable-next-line jsx-a11y/alt-text
              <img src={coverPreview} alt="Cover preview" className="h-full w-full object-cover" />
            ) : (
              <ImagePlus className="h-8 w-8 text-ink-faint" />
            )}
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => void handleFileChange(e.target.files?.[0] ?? null)}
            className="mt-2 w-full text-[12px]"
          />
          {coverError && <p className="mt-1 text-[12px] font-medium text-red-600">{coverError}</p>}
        </div>

        {/* Fields */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <div className="flex items-center justify-between gap-2">
              <span className={LABEL}>Book Title *</span>
              <VisibilityToggle
                visible={visibility.titleVisible}
                onChange={(v) => setVisibility((s) => ({ ...s, titleVisible: v }))}
              />
            </div>
            <input
              required
              type="text"
              maxLength={500}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className={`mt-1.5 ${FIELD}`}
            />
            <p className="mt-1 text-[11px] text-ink-faint">
              This only hides the duplicate "Book Title" line in Product Highlights — the main
              page heading, cart and checkout always show the title.
            </p>
          </div>

          <div className="sm:col-span-2">
            <div className="flex items-center justify-between gap-2">
              <span className={LABEL}>Author(s)</span>
              <VisibilityToggle
                visible={visibility.authorVisible}
                onChange={(v) => setVisibility((s) => ({ ...s, authorVisible: v }))}
              />
            </div>
            <div className="mt-1.5 space-y-2">
              {authors.map((a, i) => (
                <div key={i} className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={255}
                    placeholder={`Author ${i + 1}`}
                    value={a}
                    onChange={(e) => setAuthor(i, e.target.value)}
                    className={FIELD}
                  />
                  {authors.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeAuthor(i)}
                      className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-line-2 text-ink-soft hover:text-ink"
                      aria-label="Remove author"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
              <button
                type="button"
                onClick={addAuthor}
                className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-brand-600 hover:text-brand-700"
              >
                <Plus className="h-3.5 w-3.5" /> Add another author
              </button>
            </div>
          </div>

          <div className="block">
            <div className="flex items-center justify-between gap-2">
              <span className={LABEL}>Book Format</span>
              <VisibilityToggle
                visible={visibility.bookFormatVisible}
                onChange={(v) => setVisibility((s) => ({ ...s, bookFormatVisible: v }))}
              />
            </div>
            <select
              value={bookFormat}
              onChange={(e) => setBookFormat(e.target.value as BookFormat | '')}
              className={`mt-1.5 ${FIELD}`}
            >
              <option value="">Not specified</option>
              {BOOK_FORMATS.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </div>

          <div className="block">
            <div className="flex items-center justify-between gap-2">
              <span className={LABEL}>Edition</span>
              <VisibilityToggle
                visible={visibility.editionVisible}
                onChange={(v) => setVisibility((s) => ({ ...s, editionVisible: v }))}
              />
            </div>
            <input
              type="text"
              maxLength={120}
              placeholder="e.g. Second Edition"
              value={edition}
              onChange={(e) => setEdition(e.target.value)}
              className={`mt-1.5 ${FIELD}`}
            />
          </div>

          <div className="block sm:col-span-2">
            <div className="flex items-center justify-between gap-2">
              <span className={LABEL}>ISBN (13 digits)</span>
              <VisibilityToggle
                visible={visibility.isbnVisible}
                onChange={(v) => setVisibility((s) => ({ ...s, isbnVisible: v }))}
              />
            </div>
            <input
              type="text"
              maxLength={32}
              placeholder="e.g. 9788168776203"
              value={isbn}
              onChange={(e) => setIsbn(e.target.value)}
              className={`mt-1.5 ${FIELD}`}
            />
            {isbnWarning && (
              <p className="mt-1 text-[12px] font-medium text-gold">
                This ISBN appears to be used by another book — please verify before relying on it.
              </p>
            )}
          </div>

          <div className="block">
            <div className="flex items-center justify-between gap-2">
              <span className={LABEL}>Language</span>
              <VisibilityToggle
                visible={visibility.languageVisible}
                onChange={(v) => setVisibility((s) => ({ ...s, languageVisible: v }))}
              />
            </div>
            <p className="mt-1.5 flex h-10 items-center text-[13.5px] text-ink-soft">
              {existing?.language ?? 'Not specified'}
            </p>
            <p className="mt-1 text-[11px] text-ink-faint">
              Set from the original catalogue import — not editable here, only its visibility.
            </p>
          </div>

          <label className="block">
            <span className={LABEL}>Rate / Selling Price (₹)</span>
            <input
              type="number"
              min={0}
              step="0.01"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className={`mt-1.5 ${FIELD}`}
            />
          </label>

          <label className="block">
            <span className={LABEL}>Regular Price (₹)</span>
            <input
              type="number"
              min={0}
              step="0.01"
              value={regularPrice}
              onChange={(e) => setRegularPrice(e.target.value)}
              className={`mt-1.5 ${FIELD}`}
            />
          </label>

          <label className="block">
            <span className={LABEL}>Stock Quantity</span>
            <input
              type="number"
              min={0}
              value={stockQuantity}
              onChange={(e) => setStockQuantity(e.target.value)}
              className={`mt-1.5 ${FIELD}`}
            />
          </label>

          <label className="block">
            <span className={LABEL}>Stock Status</span>
            <select
              value={stockStatus}
              onChange={(e) => setStockStatus(e.target.value as StockStatus)}
              className={`mt-1.5 ${FIELD}`}
            >
              {STOCK_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-2.5 sm:col-span-2">
            <input
              type="checkbox"
              checked={isPublished}
              onChange={(e) => setIsPublished(e.target.checked)}
              className="h-4 w-4"
            />
            <span className="text-[13.5px] text-ink">
              Published — visible in the public bookstore
            </span>
          </label>

          {saveError && (
            <p className="sm:col-span-2 text-[13px] font-medium text-red-600" role="alert">
              {saveError}
            </p>
          )}

          <div className="sm:col-span-2 flex items-center gap-3">
            <button
              type="submit"
              disabled={saving || resizingCover}
              className="btn-brand h-11 px-6 disabled:opacity-60"
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Saving…
                </>
              ) : isEdit ? (
                'Save changes'
              ) : (
                'Create book'
              )}
            </button>
          </div>
        </div>
      </form>
    </AdminLayout>
  )
}
