/// <reference types="vite/client" />

// Same-origin in production (host nginx routes /api -> backend container).
const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? '/api'

export class AdminApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

export interface AdminOut {
  id: string
  username: string
  last_login_at: string | null
}

export interface AdminOrderSummary {
  id: string
  customer_name: string
  customer_email: string
  status: string
  total: string
  created_at: string
}

export interface AdminDashboardSummary {
  total_books: number
  published_books: number
  unpublished_books: number
  out_of_stock_books: number
  total_orders: number
  orders_awaiting_payment: number
  total_customers: number
  pending_registrations: number
  in_progress_registrations: number
  approved_registrations: number
  rejected_registrations: number
  recent_orders: AdminOrderSummary[]
}

export type StockStatus = 'instock' | 'outofstock' | 'onbackorder'
export type BookFormat = 'Paperback' | 'Hardcover' | 'eBook' | 'Other'
export type IsbnVerification = 'verified' | 'unresolved' | 'missing'

/** All seven visibility flags, keyed by the field they gate. Always the
 * real, un-nulled admin view regardless of these flags. */
export interface FieldVisibility {
  title_visible: boolean
  author_visible: boolean
  book_format_visible: boolean
  edition_visible: boolean
  isbn_visible: boolean
  language_visible: boolean
  cover_visible: boolean
}

export interface AdminBookOut extends FieldVisibility {
  id: string
  source_id: number
  title: string
  slug: string
  author: string | null
  isbn: string | null
  isbn_formatted: string | null
  isbn_match_confidence: string | null
  edition: string | null
  book_format: string | null
  /** Import-sourced only — not part of the create/edit field list, shown
   * for context next to its own visibility toggle. */
  language: string | null
  price: string | null
  regular_price: string | null
  stock_status: StockStatus
  stock_quantity: number
  is_published: boolean
  cover_image_path: string | null
  updated_at: string
  isbn_verification: IsbnVerification
}

export interface AdminBookListResponse {
  items: AdminBookOut[]
  total: number
  limit: number
  offset: number
}

/** `author`/`edition`/`isbn` accept `null` to explicitly clear (empty
 * string works too and means the same thing server-side); `book_format`
 * is a Literal with no empty-string equivalent, so `null` is the only way
 * to clear it. `undefined` (omitted) always means "leave unchanged." */
export interface AdminBookUpdateInput extends Partial<FieldVisibility> {
  title?: string
  author?: string | null
  isbn?: string | null
  edition?: string | null
  book_format?: BookFormat | null
  price?: string | null
  regular_price?: string | null
  stock_quantity?: number
  stock_status?: StockStatus
  is_published?: boolean
}

export interface AdminBookCreateInput extends Partial<FieldVisibility> {
  title: string
  author?: string | null
  isbn?: string | null
  edition?: string | null
  book_format?: BookFormat | null
  price?: string | null
  regular_price?: string | null
  stock_quantity?: number
  stock_status?: StockStatus
  is_published?: boolean
}

export type RegistrationStatus = 'pending' | 'in_progress' | 'approved' | 'rejected'

export interface AdminRegistrationOut {
  id: string
  full_name: string
  email: string
  phone: string
  address_line1: string
  city: string
  state: string
  country: string
  postal_code: string
  status: RegistrationStatus
  admin_notes: string | null
  created_at: string
  updated_at: string
}

export interface AdminRegistrationListResponse {
  items: AdminRegistrationOut[]
  total: number
  limit: number
  offset: number
}

export interface AdminRegistrationUpdateInput {
  status?: RegistrationStatus
  admin_notes?: string
}

export type AdminSettableOrderStatus = 'AWAITING_PAYMENT' | 'CANCELLED'

export interface AdminOrderListItem {
  id: string
  customer_name: string
  customer_email: string
  status: string
  total: string
  item_count: number
  created_at: string
}

export interface AdminOrderListResponse {
  items: AdminOrderListItem[]
  total: number
  limit: number
  offset: number
}

export interface AdminOrderItem {
  book_id: string
  title_snapshot: string
  unit_price_snapshot: string
  quantity: number
  line_total: string
}

export interface AdminOrderDetail {
  id: string
  status: string
  total: string
  customer_name: string
  customer_email: string
  customer_phone: string
  address_line1: string
  address_line2: string | null
  address_city: string
  address_state: string
  address_postal_code: string
  address_country: string
  created_at: string
  updated_at: string
  items: AdminOrderItem[]
}

export interface AuditLogEntry {
  id: string
  admin_username: string
  action: string
  entity_type: string
  entity_id: string
  before: Record<string, unknown> | null
  after: Record<string, unknown> | null
  created_at: string
}

export interface AuditLogResponse {
  items: AuditLogEntry[]
  total: number
  limit: number
  offset: number
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 15000)
  // FormData bodies (cover upload) must NOT get a Content-Type header — the
  // browser sets its own multipart boundary; forcing JSON here would break it.
  const isFormData = typeof FormData !== 'undefined' && init?.body instanceof FormData
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      credentials: 'same-origin',
      ...init,
      headers: isFormData ? init?.headers : { 'Content-Type': 'application/json', ...init?.headers },
      signal: controller.signal,
    })
    if (!res.ok) {
      let message =
        res.status === 401 ? 'Please log in to continue.' : 'Something went wrong. Please try again.'
      try {
        const body = await res.json()
        if (body?.error?.message) message = body.error.message
      } catch {
        /* non-JSON error body — keep the default message */
      }
      throw new AdminApiError(message, res.status)
    }
    if (res.status === 204) return undefined as T
    return (await res.json()) as T
  } catch (err) {
    if (err instanceof AdminApiError) throw err
    throw new AdminApiError('Network error. Please check your connection and try again.', 0)
  } finally {
    clearTimeout(timeout)
  }
}

export function adminLogin(username: string, password: string): Promise<AdminOut> {
  return request<AdminOut>('/v1/admin/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  })
}

export function adminLogout(): Promise<void> {
  return request<void>('/v1/admin/logout', { method: 'POST' })
}

export function fetchAdminMe(): Promise<AdminOut> {
  return request<AdminOut>('/v1/admin/me')
}

export function fetchAdminDashboard(): Promise<AdminDashboardSummary> {
  return request<AdminDashboardSummary>('/v1/admin/dashboard')
}

export function fetchAdminBooks(
  params: {
    limit?: number
    offset?: number
    q?: string
    isPublished?: boolean
    stockStatus?: StockStatus
  } = {},
): Promise<AdminBookListResponse> {
  const q = new URLSearchParams()
  if (params.limit != null) q.set('limit', String(params.limit))
  if (params.offset != null) q.set('offset', String(params.offset))
  if (params.q) q.set('q', params.q)
  if (params.isPublished != null) q.set('is_published', String(params.isPublished))
  if (params.stockStatus) q.set('stock_status', params.stockStatus)
  const qs = q.toString()
  return request<AdminBookListResponse>(`/v1/admin/books${qs ? `?${qs}` : ''}`)
}

export function fetchAdminBook(bookId: string): Promise<AdminBookOut> {
  return request<AdminBookOut>(`/v1/admin/books/${bookId}`)
}

export function createAdminBook(payload: AdminBookCreateInput): Promise<AdminBookOut> {
  return request<AdminBookOut>('/v1/admin/books', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function updateAdminBook(
  bookId: string,
  patch: AdminBookUpdateInput,
): Promise<AdminBookOut> {
  return request<AdminBookOut>(`/v1/admin/books/${bookId}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  })
}

export function uploadAdminBookCover(bookId: string, file: File): Promise<AdminBookOut> {
  const form = new FormData()
  form.append('file', file)
  return request<AdminBookOut>(`/v1/admin/books/${bookId}/cover`, {
    method: 'POST',
    body: form,
  })
}

export function fetchAdminOrders(
  params: { limit?: number; offset?: number; status?: AdminSettableOrderStatus } = {},
): Promise<AdminOrderListResponse> {
  const q = new URLSearchParams()
  if (params.limit != null) q.set('limit', String(params.limit))
  if (params.offset != null) q.set('offset', String(params.offset))
  if (params.status) q.set('status', params.status)
  const qs = q.toString()
  return request<AdminOrderListResponse>(`/v1/admin/orders${qs ? `?${qs}` : ''}`)
}

export function fetchAdminOrder(orderId: string): Promise<AdminOrderDetail> {
  return request<AdminOrderDetail>(`/v1/admin/orders/${orderId}`)
}

export function updateAdminOrderStatus(
  orderId: string,
  status: AdminSettableOrderStatus,
): Promise<AdminOrderDetail> {
  return request<AdminOrderDetail>(`/v1/admin/orders/${orderId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  })
}

export function fetchAdminRegistrations(
  params: { limit?: number; offset?: number; q?: string; status?: RegistrationStatus } = {},
): Promise<AdminRegistrationListResponse> {
  const q = new URLSearchParams()
  if (params.limit != null) q.set('limit', String(params.limit))
  if (params.offset != null) q.set('offset', String(params.offset))
  if (params.q) q.set('q', params.q)
  if (params.status) q.set('status', params.status)
  const qs = q.toString()
  return request<AdminRegistrationListResponse>(`/v1/admin/registrations${qs ? `?${qs}` : ''}`)
}

export function fetchAdminRegistration(id: string): Promise<AdminRegistrationOut> {
  return request<AdminRegistrationOut>(`/v1/admin/registrations/${id}`)
}

export function updateAdminRegistration(
  id: string,
  patch: AdminRegistrationUpdateInput,
): Promise<AdminRegistrationOut> {
  return request<AdminRegistrationOut>(`/v1/admin/registrations/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  })
}

export function deleteAdminRegistration(id: string): Promise<void> {
  return request<void>(`/v1/admin/registrations/${id}`, { method: 'DELETE' })
}

export function fetchAuditLog(
  params: {
    limit?: number
    offset?: number
    entityType?: 'book' | 'order' | 'registration'
    entityId?: string
  } = {},
): Promise<AuditLogResponse> {
  const q = new URLSearchParams()
  if (params.limit != null) q.set('limit', String(params.limit))
  if (params.offset != null) q.set('offset', String(params.offset))
  if (params.entityType) q.set('entity_type', params.entityType)
  if (params.entityId) q.set('entity_id', params.entityId)
  const qs = q.toString()
  return request<AuditLogResponse>(`/v1/admin/audit-log${qs ? `?${qs}` : ''}`)
}
