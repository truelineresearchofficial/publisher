import { Link, useLocation } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { Container } from '../lib/ui'
import { JournalMark } from '../components/Marks'
import { Seo } from '../lib/seo'

export default function NotFound() {
  // Canonical/OG `url` reflects whatever path actually 404'd, not a fake
  // placeholder — a 404 page's canonical is moot for ranking either way
  // since it's noindex, but it should still describe the real request.
  const { pathname } = useLocation()

  return (
    <section className="grid min-h-[70vh] place-items-center bg-canvas pt-[112px]">
      <Seo
        title="Page Not Found"
        description="This page isn't in our catalogue. Browse our books & proceedings or head back to the homepage."
        path={pathname}
        robots="noindex,follow"
      />
      <Container className="text-center">
        <div className="mx-auto w-28 opacity-70">
          <JournalMark className="h-full w-full" />
        </div>
        <p className="mt-6 font-display text-6xl font-semibold text-ink">404</p>
        <h1 className="mt-3 font-display text-2xl font-semibold text-ink">This page isn't in our catalogue.</h1>
        <p className="mx-auto mt-3 max-w-md text-[15px] leading-relaxed text-ink-soft">
          The page you're looking for may have moved. Head back to the homepage or browse our
          books & proceedings.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link to="/" className="btn-brand h-11 px-6">Back to home</Link>
          <Link to="/books" className="btn-ghost h-11 px-6">
            Books & Proceedings <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </Container>
    </section>
  )
}
