/**
 * Bookstore category filters.
 *
 * There is no `category` column on `books` — categories are a frontend-only
 * classification, assigned per slug after reading each title's actual text,
 * author line and description in the catalogue (see backend `books` table).
 * A book can carry more than one category. Titles not covered here fall
 * back to 'other' rather than disappearing from "All Books".
 */
export type CategoryKey =
  | 'conference'
  | 'engineering'
  | 'cs'
  | 'research'
  | 'medical'
  | 'other'

export const CATEGORIES: { key: 'all' | CategoryKey; label: string }[] = [
  { key: 'all', label: 'All Books' },
  { key: 'conference', label: 'Conference Proceedings' },
  { key: 'engineering', label: 'Engineering' },
  { key: 'cs', label: 'Computer Science' },
  { key: 'research', label: 'Research' },
  { key: 'medical', label: 'Medical & Healthcare' },
  { key: 'other', label: 'Other Books' },
]

/** slug -> category keys, one entry per published title in the catalogue. */
const BOOK_CATEGORIES: Record<string, CategoryKey[]> = {
  '100-prompt-icebreaking-activity-for-all-groups': ['other'],
  'a-complete-guide-for-mariadb': ['cs'],
  'activity-based-learning-methods-for-management-education': ['other'],
  'artificial-intelligence-algorithm-and-its-applications': ['cs'],
  'clinical-research-engineering': ['medical', 'engineering', 'research'],
  'data-structure-and-computer-algorithm': ['cs'],
  'digital-computer-fundamentals-architecture': ['cs'],
  'digital-vlsi-design-for-optimization-techniques': ['engineering'],
  'electron-devices': ['engineering'],
  'electronic-devices-circuits': ['engineering'],
  'emerging-innovative-research-in-science-and-technology': ['research'],
  'emerging-innovative-research-in-science-and-technology-second-edition-2024': ['research'],
  'fintech-shaping-the-future-of-digital-india': ['other'],
  'foundations-of-writing-a-therapeutic-tracing-guide': ['medical'],
  'human-resource-management-concepts-through-activity-based-learning': ['other'],
  'integrated-ergonomics-for-physiotherapists-healing-through-design': ['medical', 'engineering'],
  'international-conference-on-adaptive-technologies-for-sustainable': ['conference'],
  'international-conference-on-adaptive-technologies-for-sustainable-growth-icats-2023': ['conference'],
  'international-conference-on-integrating-recent-innovations-in-science-and-technology-shaping-the-future-icirist-2024':
    ['conference'],
  'international-conference-on-intelligent-computing-technologies-and-research-i-computer-2023':
    ['conference', 'cs', 'research'],
  'international-conference-on-intelligent-computing-and-technology-icict-22': ['conference', 'cs'],
  'international-conference-on-intelligent-computing-and-technology-icict-23': ['conference', 'cs'],
  'international-conference-on-recent-trends-in-research-methodology-rtrm-2k22': ['conference', 'research'],
  'international-conference-on-recent-trends-in-computer-science-and-data-analytics-icrtcsda':
    ['conference', 'cs', 'research'],
  'international-conference-on-recent-trends-in-computing-communication-and-information-technology-icrcci-2022':
    ['conference', 'cs'],
  'international-conference-on-recent-trends-in-it-technozer-2k23': ['conference', 'cs'],
  'international-conference-on-recent-trends-in-it-icrtcsit': ['conference', 'cs'],
  'international-conference-on-research-practices-of-cutting-edge-technologies-in-computing-icrpcetc':
    ['conference', 'cs', 'research'],
  'international-innovation-conference-on-science-technology-engineering-and-management-iicstem22':
    ['conference', 'engineering'],
  'java-programming': ['cs'],
  'msmes-and-covid-19-the-opportunities-challenges-and-recovery-measures': ['other'],
  'machine-learning-and-deep-learning-techniques': ['cs'],
  'mind-your-brain-mind-your-business': ['other'],
  'national-conference-on-innovation-in-engineering-and-technology-nciet24': ['conference', 'engineering'],
  'national-conference-on-innovation-in-engineering-and-technology-nciet-2023': ['conference', 'engineering'],
  'national-conference-on-machine-intelligence-and-smart-system-icmiss-2k23': ['conference', 'cs'],
  'national-conference-on-multidisciplinary-in-current-research-practices-ncmcrp-2022': ['conference', 'research'],
  'national-conference-on-recent-innovations-in-science-engineering-and-management-rise-2022':
    ['conference', 'engineering'],
  'one-day-international-conference-on-trends-innovations-in-computer-science-and-applied-mathematics-ticsam-2022':
    ['conference', 'cs'],
  'one-day-multi-disciplinary-international-conference-on-artificial-intelligence-in-e-commerce':
    ['conference', 'cs'],
  'problem-solving-and-python-programming': ['cs'],
  'problem-solving-and-python-programming-2': ['cs'],
  'python-unlocked-concepts-for-exams-code-for-interviews': ['cs'],
  'python-for-data-science': ['cs'],
  'rehabitate-regain-paradise': ['other'],
  'seasoning-of-souls': ['other'],
  'the-accelerated-organization-building-exponential-companies-using-12-ai-principles': ['other'],
  'two-day-national-conference-on-sustainable-infrastructure-with-responsible-consumption-and-production':
    ['conference', 'engineering'],
  // Tamil-titled works (Dept. of Tamil / Management Studies editors).
  '%e0%ae%85%e0%ae%b1%e0%af%81%e0%ae%aa%e0%ae%9f%e0%af%88%e0%ae%b5%e0%af%80%e0%ae%9f%e0%af%81%e0%ae%ae%e0%af%8d-%e0%ae%ae%e0%af%81%e0%ae%b0%e0%af%81%e0%ae%95%e0%ae%a9%e0%af%8d-%e0%ae%85%e0%ae%b0%e0%af%81':
    ['other'],
  '%e0%ae%9a%e0%af%86%e0%ae%af%e0%af%8d%e0%ae%af%e0%af%81%e0%ae%b3%e0%af%8d-%e0%ae%a4%e0%ae%bf%e0%ae%b0%e0%ae%9f%e0%af%8d%e0%ae%9f%e0%af%81':
    ['other'],
  '%e0%ae%a4%e0%ae%ae%e0%ae%bf%e0%ae%b4%e0%ae%bf%e0%ae%b2%e0%af%8d-%e0%ae%aa%e0%ae%be%e0%ae%9f%e0%ae%a4%e0%ae%bf%e0%ae%b0%e0%ae%9f%e0%af%8d%e0%ae%9f%e0%af%81':
    ['other'],
  '%e0%ae%aa%e0%af%8b%e0%ae%9f%e0%af%8d%e0%ae%9f%e0%ae%bf%e0%ae%a4%e0%af%8d%e0%ae%a4%e0%af%87%e0%ae%b0%e0%af%8d%e0%ae%b5%e0%af%81-%e0%ae%a8%e0%af%8b%e0%ae%95%e0%af%8d%e0%ae%95%e0%ae%bf%e0%ae%b2%e0%af%8d':
    ['other'],
  '%e0%ae%ae%e0%ae%a9%e0%ae%bf%e0%ae%a4-%e0%ae%b5%e0%ae%b3%e0%ae%ae%e0%af%8d-%e0%ae%8e%e0%ae%a9%e0%af%81%e0%ae%ae%e0%af%8d-%e0%ae%ae%e0%ae%b9%e0%ae%be%e0%ae%9a%e0%ae%95%e0%af%8d%e0%ae%a4%e0%ae%bf':
    ['other'],
  // "மருத்துவ சேவையும் தரமும்" — "Medical Service and Quality".
  '%e0%ae%ae%e0%ae%b0%e0%af%81%e0%ae%a4%e0%af%8d%e0%ae%a4%e0%af%81%e0%ae%b5-%e0%ae%9a%e0%af%87%e0%ae%b5%e0%af%88%e0%ae%af%e0%af%81%e0%ae%ae%e0%af%8d-%e0%ae%a4%e0%ae%b0%e0%ae%ae%e0%af%81%e0%ae%ae%e0%af%8d':
    ['medical'],
}

/** Categories for a book; titles not yet classified read as 'other' rather than vanishing. */
export function getBookCategories(slug: string): CategoryKey[] {
  return BOOK_CATEGORIES[slug] ?? ['other']
}

export function matchesCategory(slug: string, filter: 'all' | CategoryKey): boolean {
  return filter === 'all' || getBookCategories(slug).includes(filter)
}
