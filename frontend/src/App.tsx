import { useEffect } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import Nav from './components/Nav'
import Footer from './components/Footer'
import Home from './pages/Home'
import About from './pages/About'
import EditorialStandards from './pages/EditorialStandards'
import Indexing from './pages/Indexing'
import Books from './pages/Books'
import Bookstore from './pages/Bookstore'
import BookDetailPage from './pages/BookDetailPage'
import Cart from './pages/Cart'
import Checkout from './pages/Checkout'
import AuthorServices from './pages/AuthorServices'
import ServiceCategoryPage from './components/ServiceCategoryPage'
import { AUTHOR_SERVICE_CATEGORIES } from './lib/authorServices'
import Institutions from './pages/Institutions'
import InstitutionHighlightPage from './pages/InstitutionHighlightPage'
import { INSTITUTION_HIGHLIGHTS_DETAIL } from './lib/institutionHighlights'
import Contact from './pages/Contact'
import TermsAndConditions from './pages/TermsAndConditions'
import PrivacyPolicy from './pages/PrivacyPolicy'
import CustomerRegistration from './pages/CustomerRegistration'
import NotFound from './pages/NotFound'
import AdminLogin from './pages/admin/AdminLogin'
import AdminBooks from './pages/admin/AdminBooks'
import AdminBookForm from './pages/admin/AdminBookForm'
import AdminOrders from './pages/admin/AdminOrders'
import AdminOrderDetail from './pages/admin/AdminOrderDetail'
import AdminRegistrations from './pages/admin/AdminRegistrations'
import AdminRegistrationDetail from './pages/admin/AdminRegistrationDetail'
import AdminAuditLog from './pages/admin/AdminAuditLog'
import RequireAdminAuth from './components/admin/RequireAdminAuth'
import { JsonLd, Seo, SITE_URL, SITE_NAME } from './lib/seo'
import { BRAND } from './lib/content'

function ScrollManager() {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    if (hash) {
      const el = document.getElementById(hash.slice(1))
      if (el) {
        const y = el.getBoundingClientRect().top + window.scrollY - 96
        window.scrollTo({ top: y, behavior: 'smooth' })
        return
      }
    }
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [pathname, hash])
  return null
}

/** Organization + WebSite JSON-LD, rendered once site-wide (not per admin
 * page — admin gets its own noindex below instead). Only real, published
 * contact/brand facts from `lib/content.ts` — nothing invented. */
function SiteJsonLd() {
  return (
    <JsonLd
      id="site-jsonld"
      data={{
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'Organization',
            '@id': `${SITE_URL}/#organization`,
            name: SITE_NAME,
            url: SITE_URL,
            logo: `${SITE_URL}/logo.png`,
            email: BRAND.email,
            telephone: BRAND.phone1.replace(/^[A-Z]+\s*:\s*/, ''),
            address: {
              '@type': 'PostalAddress',
              streetAddress: BRAND.hq,
            },
          },
          {
            '@type': 'WebSite',
            '@id': `${SITE_URL}/#website`,
            name: SITE_NAME,
            url: SITE_URL,
            publisher: { '@id': `${SITE_URL}/#organization` },
          },
        ],
      }}
    />
  )
}

export default function App() {
  const { pathname } = useLocation()
  // Admin pages get their own minimal chrome — no public nav/footer, and
  // nothing here advertises /admin anywhere in the public site.
  const isAdmin = pathname.startsWith('/admin')

  return (
    <div className="flex min-h-screen flex-col">
      <ScrollManager />
      <SiteJsonLd />
      {isAdmin && (
        // robots.txt already disallows crawling /admin outright — this is
        // defence in depth per the project's indexing-protection policy,
        // for the case a bot reaches an admin URL via a stray external link
        // rather than by crawling it directly.
        <Seo
          title="Admin"
          description="Trueline Publisher admin — authentication required."
          path={pathname}
          robots="noindex,nofollow"
        />
      )}
      {!isAdmin && <Nav />}
      <main className="flex-1">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/about" element={<About />} />
          <Route path="/editorial-standards" element={<EditorialStandards />} />
          <Route path="/indexing" element={<Indexing />} />
          <Route path="/books" element={<Books />} />
          <Route path="/bookstore" element={<Bookstore />} />
          <Route path="/bookstore/:slug" element={<BookDetailPage />} />
          <Route path="/cart" element={<Cart />} />
          <Route path="/checkout" element={<Checkout />} />
          <Route path="/author-services" element={<AuthorServices />} />
          {AUTHOR_SERVICE_CATEGORIES.map((c) => (
            <Route key={c.slug} path={c.route} element={<ServiceCategoryPage category={c} />} />
          ))}
          <Route path="/institutions" element={<Institutions />} />
          {INSTITUTION_HIGHLIGHTS_DETAIL.map((h) => (
            <Route key={h.slug} path={h.route} element={<InstitutionHighlightPage highlight={h} />} />
          ))}
          <Route path="/contact" element={<Contact />} />
          <Route path="/terms" element={<TermsAndConditions />} />
          <Route path="/privacy" element={<PrivacyPolicy />} />
          <Route path="/register" element={<CustomerRegistration />} />
          <Route path="/admin/login" element={<AdminLogin />} />
          {/* The Dashboard page was removed from the admin interface; an
              old bookmark or link to the bare /admin path still lands
              signed-in admins somewhere useful instead of a dead page. */}
          <Route
            path="/admin"
            element={
              <RequireAdminAuth>
                <Navigate to="/admin/books" replace />
              </RequireAdminAuth>
            }
          />
          <Route
            path="/admin/books"
            element={
              <RequireAdminAuth>
                <AdminBooks />
              </RequireAdminAuth>
            }
          />
          <Route
            path="/admin/books/new"
            element={
              <RequireAdminAuth>
                <AdminBookForm />
              </RequireAdminAuth>
            }
          />
          <Route
            path="/admin/books/:id/edit"
            element={
              <RequireAdminAuth>
                <AdminBookForm />
              </RequireAdminAuth>
            }
          />
          <Route
            path="/admin/registrations"
            element={
              <RequireAdminAuth>
                <AdminRegistrations />
              </RequireAdminAuth>
            }
          />
          <Route
            path="/admin/registrations/:id"
            element={
              <RequireAdminAuth>
                <AdminRegistrationDetail />
              </RequireAdminAuth>
            }
          />
          <Route
            path="/admin/orders"
            element={
              <RequireAdminAuth>
                <AdminOrders />
              </RequireAdminAuth>
            }
          />
          <Route
            path="/admin/orders/:orderId"
            element={
              <RequireAdminAuth>
                <AdminOrderDetail />
              </RequireAdminAuth>
            }
          />
          <Route
            path="/admin/audit-log"
            element={
              <RequireAdminAuth>
                <AdminAuditLog />
              </RequireAdminAuth>
            }
          />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      {!isAdmin && <Footer />}
    </div>
  )
}
