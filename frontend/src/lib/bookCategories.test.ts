import { describe, expect, it } from 'vitest'
import { CATEGORIES, getBookCategories, matchesCategory } from './bookCategories'

describe('CATEGORIES — filter order and labels', () => {
  it('lists exactly the seven required filters, in the required order', () => {
    expect(CATEGORIES.map((c) => c.label)).toEqual([
      'All Books',
      'Conference Proceedings',
      'Engineering',
      'Computer Science',
      'Research',
      'Medical & Healthcare',
      'Other Books',
    ])
  })
})

describe('getBookCategories — previously-unmapped titles now classify correctly', () => {
  // Regression coverage: these slugs used to fall through to the 'other'
  // default purely because nobody had classified them yet, not because
  // 'other' was actually correct.
  it('a numbered conference proceedings title is "conference" + "engineering", not "other"', () => {
    const cats = getBookCategories(
      '4th-international-conference-on-building-a-sustainable-future-with-recent-trends-in-science-and-technology',
    )
    expect(cats).toEqual(['conference', 'engineering'])
    expect(cats).not.toContain('other')
  })

  it('a plain CS textbook is "cs", not "other"', () => {
    expect(getBookCategories('computer-organization-and-architecture')).toEqual(['cs'])
  })

  it('a "Beyond Labels" special-education guide is "medical", not "other"', () => {
    expect(
      getBookCategories(
        'beyond-labels-an-academic-guide-for-special-educators-physical-fitness-move-play-thrive-a-fitness-guide',
      ),
    ).toEqual(['medical'])
  })

  it('a title with no real-world fit still falls back to "other", not disappearing', () => {
    expect(getBookCategories('a-slug-with-no-entry-at-all')).toEqual(['other'])
  })
})

describe('matchesCategory', () => {
  it('"all" matches every book regardless of its real category', () => {
    expect(matchesCategory('computer-organization-and-architecture', 'all')).toBe(true)
    expect(matchesCategory('a-slug-with-no-entry-at-all', 'all')).toBe(true)
  })

  it('a specific filter only matches books that actually carry that category', () => {
    expect(matchesCategory('computer-organization-and-architecture', 'cs')).toBe(true)
    expect(matchesCategory('computer-organization-and-architecture', 'medical')).toBe(false)
  })

  it('a book with multiple categories matches every one of them', () => {
    expect(matchesCategory('artificial-organs-and-biomedical-devices', 'medical')).toBe(true)
    expect(matchesCategory('artificial-organs-and-biomedical-devices', 'engineering')).toBe(true)
    expect(matchesCategory('artificial-organs-and-biomedical-devices', 'cs')).toBe(false)
  })
})
