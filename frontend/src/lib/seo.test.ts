import { afterEach, describe, expect, it } from 'vitest'
import { act } from '@testing-library/react'
import { createRoot, type Root } from 'react-dom/client'
import { createElement, type ComponentType } from 'react'
import { Seo, JsonLd, absoluteUrl, stripHtml, truncate } from './seo'

function mount<P extends object>(
  component: ComponentType<P>,
  props: P,
): { root: Root; container: HTMLDivElement } {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  act(() => {
    root.render(createElement(component, props))
  })
  return { root, container }
}

afterEach(() => {
  document.head.innerHTML = ''
  document.body.innerHTML = ''
})

describe('Seo', () => {
  it('sets document.title, meta description, canonical, OG and Twitter tags, defaulting to indexable', () => {
    mount(Seo, { title: 'My Page', description: 'A description.', path: '/my-page' })

    expect(document.title).toBe('My Page | Trueline Publisher')
    expect(document.querySelector('meta[name="description"]')?.getAttribute('content')).toBe(
      'A description.',
    )
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(
      'https://www.truelinepublisher.in/my-page',
    )
    expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe(
      'index,follow',
    )
    expect(document.querySelector('meta[property="og:title"]')?.getAttribute('content')).toBe(
      'My Page | Trueline Publisher',
    )
    expect(document.querySelector('meta[property="og:url"]')?.getAttribute('content')).toBe(
      'https://www.truelinepublisher.in/my-page',
    )
    expect(document.querySelector('meta[name="twitter:card"]')?.getAttribute('content')).toBe(
      'summary_large_image',
    )
  })

  it('respects an explicit noindex directive', () => {
    mount(Seo, {
      title: 'Admin',
      description: 'x',
      path: '/admin/books',
      robots: 'noindex,nofollow',
    })
    expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe(
      'noindex,nofollow',
    )
  })

  it('updates tags in place on re-render instead of accumulating duplicates (no stale tags from a previous route)', () => {
    const { root, container } = mount(Seo, {
      title: 'Page One',
      description: 'First',
      path: '/one',
    })
    act(() => {
      root.render(createElement(Seo, { title: 'Page Two', description: 'Second', path: '/two' }))
    })

    expect(document.title).toBe('Page Two | Trueline Publisher')
    expect(document.querySelectorAll('meta[name="description"]')).toHaveLength(1)
    expect(document.querySelectorAll('link[rel="canonical"]')).toHaveLength(1)
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(
      'https://www.truelinepublisher.in/two',
    )
    container.remove()
  })
})

describe('JsonLd', () => {
  it('injects a script[type=application/ld+json] with the given data, serialisable as valid JSON', () => {
    mount(JsonLd, { id: 'test-jsonld', data: { '@type': 'Organization', name: 'Trueline Publisher' } })

    const script = document.getElementById('test-jsonld') as HTMLScriptElement
    expect(script.type).toBe('application/ld+json')
    expect(JSON.parse(script.textContent ?? '')).toEqual({
      '@type': 'Organization',
      name: 'Trueline Publisher',
    })
  })

  it('two different ids coexist without clobbering each other', () => {
    mount(JsonLd, { id: 'a-jsonld', data: { '@type': 'Book', name: 'A' } })
    mount(JsonLd, { id: 'b-jsonld', data: { '@type': 'Book', name: 'B' } })

    expect(JSON.parse(document.getElementById('a-jsonld')!.textContent!).name).toBe('A')
    expect(JSON.parse(document.getElementById('b-jsonld')!.textContent!).name).toBe('B')
  })
})

describe('absoluteUrl / stripHtml / truncate', () => {
  it('absoluteUrl always builds from the canonical production origin', () => {
    expect(absoluteUrl('/bookstore/some-slug')).toBe(
      'https://www.truelinepublisher.in/bookstore/some-slug',
    )
    expect(absoluteUrl('no-leading-slash')).toBe('https://www.truelinepublisher.in/no-leading-slash')
  })

  it('stripHtml removes tags and collapses whitespace', () => {
    expect(stripHtml('<p>Hello <b>world</b>.</p>\n<p>More.</p>')).toBe('Hello world . More.')
  })

  it('truncate leaves short text untouched and cuts long text at a word boundary with an ellipsis', () => {
    expect(truncate('short text', 160)).toBe('short text')
    const long = 'word '.repeat(50).trim()
    const result = truncate(long, 20)
    expect(result.length).toBeLessThanOrEqual(21)
    expect(result.endsWith('…')).toBe(true)
  })
})
