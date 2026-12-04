import { useEffect } from 'react'

/** Canonical production origin — every canonical/OG/Twitter URL is built
 * from this, never from `window.location`, so a page always declares the
 * same canonical regardless of which host actually served the request
 * (www/non-www, staging domain, etc). */
export const SITE_URL = 'https://www.truelinepublisher.in'
export const SITE_NAME = 'Trueline Publisher'
export const DEFAULT_OG_IMAGE = `${SITE_URL}/logo.png`

export function absoluteUrl(path: string): string {
  return `${SITE_URL}${path.startsWith('/') ? path : `/${path}`}`
}

/** Plain text for a meta description / JSON-LD `description` from a
 * `description_html` field — strips tags and collapses whitespace, never
 * invents content when there isn't any. */
export function stripHtml(html: string): string {
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Truncates at a word boundary near `max` chars, for meta descriptions
 * built from longer source copy (e.g. a book's full description_html). */
export function truncate(text: string, max = 160): string {
  if (text.length <= max) return text
  const cut = text.slice(0, max)
  const lastSpace = cut.lastIndexOf(' ')
  return `${cut.slice(0, lastSpace > 0 ? lastSpace : max)}…`
}

type RobotsDirective = 'index,follow' | 'noindex,follow' | 'noindex,nofollow'

export interface SeoProps {
  /** Page-specific title segment; rendered as "`title` | Trueline Publisher". */
  title: string
  description: string
  /** Site-relative path (e.g. `/bookstore/some-slug`) used to build the
   * canonical URL and the OG/Twitter `url` fields. */
  path: string
  /** Defaults to `'website'`; book detail pages pass `'book'`. */
  ogType?: string
  image?: string
  /** Defaults to indexable. Pass `'noindex,follow'` for thin/transactional
   * pages (cart, checkout) that are publicly reachable but have nothing
   * worth ranking, or `'noindex,nofollow'` for admin/private pages — robots.txt
   * disallows admin crawling too, but a page reached via a stray external
   * link still shouldn't be indexed, so this is defence in depth rather
   * than the only protection. */
  robots?: RobotsDirective
}

const HEAD_TAG_IDS = {
  description: 'seo-meta-description',
  canonical: 'seo-link-canonical',
  robots: 'seo-meta-robots',
  ogTitle: 'seo-meta-og-title',
  ogDescription: 'seo-meta-og-description',
  ogType: 'seo-meta-og-type',
  ogUrl: 'seo-meta-og-url',
  ogImage: 'seo-meta-og-image',
  ogSiteName: 'seo-meta-og-site-name',
  twitterCard: 'seo-meta-twitter-card',
  twitterTitle: 'seo-meta-twitter-title',
  twitterDescription: 'seo-meta-twitter-description',
  twitterImage: 'seo-meta-twitter-image',
} as const

function upsertMeta(id: string, attr: 'name' | 'property', key: string, content: string) {
  let el = document.getElementById(id) as HTMLMetaElement | null
  if (!el) {
    el = document.createElement('meta')
    el.id = id
    el.setAttribute(attr, key)
    document.head.appendChild(el)
  }
  el.setAttribute('content', content)
}

function upsertLink(id: string, rel: string, href: string) {
  let el = document.getElementById(id) as HTMLLinkElement | null
  if (!el) {
    el = document.createElement('link')
    el.id = id
    el.setAttribute('rel', rel)
    document.head.appendChild(el)
  }
  el.setAttribute('href', href)
}

/**
 * Per-page SEO tags for a client-rendered SPA. No new dependency (no
 * react-helmet) — every tag is a single real DOM element, upserted in
 * place on every render, so navigating between pages never accumulates
 * duplicate/stale `<meta>`/`<link>` tags from the previous route.
 */
export function Seo({
  title,
  description,
  path,
  ogType = 'website',
  image = DEFAULT_OG_IMAGE,
  robots = 'index,follow',
}: SeoProps) {
  useEffect(() => {
    const fullTitle = `${title} | ${SITE_NAME}`
    document.title = fullTitle
    const url = absoluteUrl(path)

    upsertMeta(HEAD_TAG_IDS.description, 'name', 'description', description)
    upsertMeta(HEAD_TAG_IDS.robots, 'name', 'robots', robots)
    upsertLink(HEAD_TAG_IDS.canonical, 'canonical', url)

    upsertMeta(HEAD_TAG_IDS.ogTitle, 'property', 'og:title', fullTitle)
    upsertMeta(HEAD_TAG_IDS.ogDescription, 'property', 'og:description', description)
    upsertMeta(HEAD_TAG_IDS.ogType, 'property', 'og:type', ogType)
    upsertMeta(HEAD_TAG_IDS.ogUrl, 'property', 'og:url', url)
    upsertMeta(HEAD_TAG_IDS.ogImage, 'property', 'og:image', image)
    upsertMeta(HEAD_TAG_IDS.ogSiteName, 'property', 'og:site_name', SITE_NAME)

    upsertMeta(HEAD_TAG_IDS.twitterCard, 'name', 'twitter:card', 'summary_large_image')
    upsertMeta(HEAD_TAG_IDS.twitterTitle, 'name', 'twitter:title', fullTitle)
    upsertMeta(HEAD_TAG_IDS.twitterDescription, 'name', 'twitter:description', description)
    upsertMeta(HEAD_TAG_IDS.twitterImage, 'name', 'twitter:image', image)
  }, [title, description, path, ogType, image, robots])

  return null
}

/**
 * Injects/updates a single JSON-LD `<script>` tag by id. Multiple call
 * sites can each own a distinct `id` (e.g. one for Organization/WebSite,
 * one for BreadcrumbList, one for Book) without clobbering each other;
 * each upserts its own tag in place the same way `Seo` does for meta tags.
 */
export function JsonLd({ id, data }: { id: string; data: Record<string, unknown> }) {
  useEffect(() => {
    let el = document.getElementById(id) as HTMLScriptElement | null
    if (!el) {
      el = document.createElement('script')
      el.id = id
      el.type = 'application/ld+json'
      document.head.appendChild(el)
    }
    el.textContent = JSON.stringify(data)
    return () => {
      // Only this exact tag is removed, and only on unmount of the page
      // that owns it — a differently-keyed id elsewhere is never touched.
      el?.remove()
    }
  }, [id, data])

  return null
}
