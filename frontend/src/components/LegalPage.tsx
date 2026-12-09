import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { Container, Reveal } from '../lib/ui'
import { Seo, JsonLd, SITE_URL, absoluteUrl } from '../lib/seo'

export interface LegalSection {
  number: number
  heading: string
  /** Each entry renders as its own paragraph, in order. */
  paragraphs: string[]
  /** Optional bullet list rendered after the paragraphs. */
  bullets?: string[]
}

// Shared orange/red accent for every numbered section heading, per the
// long-form legal-document reference style — distinct from the site's teal
// brand accent, used only on these two pages.
const ACCENT_TEXT = 'text-[#C2410C]'
const ACCENT_DOT = 'bg-[#C2410C]'

export function LegalPage({
  title,
  description,
  path,
  lastUpdated,
  sections,
}: {
  title: string
  description: string
  path: string
  lastUpdated: string
  sections: LegalSection[]
}) {
  return (
    <>
      <Seo title={title} description={description} path={path} />
      <JsonLd
        id={`legal-breadcrumb-jsonld-${path.replace(/\//g, '')}`}
        data={{
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: SITE_URL },
            { '@type': 'ListItem', position: 2, name: title, item: absoluteUrl(path) },
          ],
        }}
      />

      {/* Banner — full-width, light background, title + breadcrumb */}
      <section className="relative overflow-hidden border-b border-line bg-canvas pt-[112px]">
        <div className="pointer-events-none absolute inset-0 bg-grid opacity-50" />
        <Container className="relative py-12 sm:py-16">
          <Reveal>
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[13px] text-ink-faint">
              <Link to="/" className="transition-colors hover:text-brand-600">
                Home
              </Link>
              <ChevronRight className="h-3.5 w-3.5" />
              <span className="font-medium text-ink-soft">{title}</span>
            </nav>
          </Reveal>
          <Reveal delay={0.05}>
            <h1 className="mt-4 font-display text-4xl font-bold text-ink sm:text-5xl">{title}</h1>
          </Reveal>
          <Reveal delay={0.1}>
            <p className="mt-3 text-sm font-medium text-ink-faint">Last updated: {lastUpdated}</p>
          </Reveal>
        </Container>
      </section>

      {/* Document body — continuous legal-document layout, not cards */}
      <section className="bg-paper py-16 sm:py-20">
        <Container>
          <div className="mx-auto max-w-[760px]">
            {sections.map((s, i) => (
              <Reveal
                key={s.number}
                delay={Math.min(i * 0.02, 0.3)}
                className={i === 0 ? '' : 'mt-10 border-t border-line pt-10'}
              >
                <h2 className={`font-display text-xl font-bold sm:text-[22px] ${ACCENT_TEXT}`}>
                  {s.number}. {s.heading}
                </h2>
                <div className="prose-tl mt-3">
                  {s.paragraphs.map((p, pi) => (
                    <p key={pi}>{p}</p>
                  ))}
                  {s.bullets && (
                    <ul className="mt-1 space-y-2.5">
                      {s.bullets.map((b, bi) => (
                        <li key={bi} className="flex gap-2.5">
                          <span className={`mt-[9px] h-1.5 w-1.5 flex-shrink-0 rounded-full ${ACCENT_DOT}`} />
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </Reveal>
            ))}
          </div>
        </Container>
      </section>
    </>
  )
}
